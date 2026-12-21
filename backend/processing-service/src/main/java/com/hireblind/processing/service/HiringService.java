package com.hireblind.processing.service;

import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.dto.FeedbackListResponse;
import com.hireblind.processing.dto.FeedbackRequest;
import com.hireblind.processing.dto.InterviewFeedbackDto;
import com.hireblind.processing.entity.InterviewFeedback;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.entity.SubmissionStageHistory;
import com.hireblind.processing.repository.InterviewFeedbackRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * What happens after the shortlist: a candidate moves through the job's interview steps,
 * interviewers record what they found at each one, and the outcome is a hire.
 *
 * <p>Only a candidate on the shortlist can be interviewed. Interviewers do not see each
 * other's feedback for a step until they have given their own, so one opinion does not
 * anchor the next.
 */
@Service
@Transactional
public class HiringService {

    static final String STAGE_HIRED = "HIRED";
    private static final Logger log = LoggerFactory.getLogger(HiringService.class);

    private final SubmissionRepository submissionRepository;
    private final InterviewFeedbackRepository feedbackRepository;
    private final CampaignClient campaignClient;
    private final AuditClient auditClient;

    public HiringService(SubmissionRepository submissionRepository,
                         InterviewFeedbackRepository feedbackRepository,
                         CampaignClient campaignClient,
                         AuditClient auditClient) {
        this.submissionRepository = submissionRepository;
        this.feedbackRepository = feedbackRepository;
        this.campaignClient = campaignClient;
        this.auditClient = auditClient;
    }

    /** Moves a shortlisted candidate to one of the job's interview steps, or back to "not started". */
    public void moveToStage(UUID submissionId, UUID stageId, AuthenticatedUser user) {
        Submission submission = shortlisted(submissionId, user, "move through interviews");
        UUID previous = submission.getCurrentStageId();

        if (stageId == null) {
            submission.setCurrentStageId(null);
            submission.setCurrentStageName(null);
            submissionRepository.save(submission);
            return;
        }

        CampaignResponse.Stage stage = stageOf(submission, stageId, user);
        if (stageId.equals(previous)) {
            return;
        }
        submission.setCurrentStageId(stage.getId());
        submission.setCurrentStageName(stage.getName());

        SubmissionStageHistory entry = new SubmissionStageHistory();
        entry.setSubmission(submission);
        entry.setFromStageId(previous);
        entry.setToStageId(stage.getId());
        entry.setChangedByUserId(user.userId());
        submission.getStageHistory().add(entry);
        submissionRepository.save(submission);

        log.info("Submission {} moved to interview step {} by user {}", submissionId, stage.getId(), user.userId());
        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "INTERVIEW_STAGE_CHANGED", "SUBMISSION", submissionId)
                .withMetadata(Map.of("stage", stage.getName())));
    }

    /** Records that the candidate was hired. This is the end of the process for them. */
    public void hire(UUID submissionId, AuthenticatedUser user) {
        Submission submission = shortlisted(submissionId, user, "be hired");
        submission.setPipelineStage(STAGE_HIRED);
        submission.setHiredAt(Instant.now());
        submissionRepository.save(submission);

        log.info("Submission {} marked as hired by user {}", submissionId, user.userId());
        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "CANDIDATE_HIRED", "SUBMISSION", submissionId));
    }

    /** Saves the caller's feedback for one interview step; giving it again replaces the earlier one. */
    public InterviewFeedbackDto saveFeedback(UUID submissionId, FeedbackRequest request, AuthenticatedUser user) {
        Submission submission = findInTenant(submissionId, user);
        if (!ShortlistService.STAGE_SHORTLISTED.equals(submission.getPipelineStage()) && !STAGE_HIRED.equals(submission.getPipelineStage())) {
            throw new IllegalStateException("Feedback can only be given for a candidate who is on the shortlist");
        }
        CampaignResponse.Stage stage = stageOf(submission, request.stageId(), user);

        InterviewFeedback feedback = feedbackRepository
                .findBySubmissionIdAndStageIdAndAuthorId(submissionId, stage.getId(), user.userId())
                .orElseGet(InterviewFeedback::new);
        feedback.setTenantId(user.tenantId());
        feedback.setSubmissionId(submissionId);
        feedback.setStageId(stage.getId());
        feedback.setStageName(stage.getName());
        feedback.setAuthorId(user.userId());
        feedback.setAuthorEmail(user.actorLabel());
        feedback.setRecommendation(request.recommendation());
        feedback.setStrengths(trimToNull(request.strengths()));
        feedback.setConcerns(trimToNull(request.concerns()));
        feedback.setUpdatedAt(Instant.now());
        feedback = feedbackRepository.save(feedback);

        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "INTERVIEW_FEEDBACK_GIVEN", "SUBMISSION", submissionId)
                .withMetadata(Map.of("stage", stage.getName())));
        return toDto(feedback, user);
    }

    /**
     * Feedback for a candidate, as the caller is allowed to see it. Recruiters and above see
     * everything. An interviewer sees their own, and other people's only for the steps where
     * they have already given theirs.
     */
    @Transactional(readOnly = true)
    public FeedbackListResponse listFeedback(UUID submissionId, AuthenticatedUser user) {
        findInTenant(submissionId, user);
        List<InterviewFeedback> all = feedbackRepository.findBySubmissionIdOrderByCreatedAtAsc(submissionId);

        boolean seesEverything = !"INTERVIEWER".equals(user.role());
        Set<UUID> stagesAnswered = all.stream()
                .filter(f -> f.getAuthorId().equals(user.userId()))
                .map(InterviewFeedback::getStageId)
                .collect(Collectors.toSet());

        List<InterviewFeedbackDto> visible = all.stream()
                .filter(f -> seesEverything || stagesAnswered.contains(f.getStageId()))
                .map(f -> toDto(f, user))
                .toList();
        return new FeedbackListResponse(visible, all.size() - visible.size());
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private Submission findInTenant(UUID submissionId, AuthenticatedUser user) {
        if (user.tenantId() == null) {
            throw new NoSuchElementException("Submission not found: " + submissionId);
        }
        return submissionRepository.findByIdAndTenantId(submissionId, user.tenantId())
                .orElseThrow(() -> new NoSuchElementException("Submission not found: " + submissionId));
    }

    /** The candidate, provided they hold a place on the shortlist (not a backup, not rejected, not already hired). */
    private Submission shortlisted(UUID submissionId, AuthenticatedUser user, String action) {
        Submission submission = findInTenant(submissionId, user);
        boolean onShortlist = ShortlistService.STAGE_SHORTLISTED.equals(submission.getPipelineStage())
                && ShortlistService.TIER_PRIMARY.equals(submission.getShortlistTier());
        if (!onShortlist) {
            throw new IllegalStateException("Only a candidate on the shortlist can " + action);
        }
        return submission;
    }

    /** The interview step, which must be one of the steps of the job the candidate applied to. */
    private CampaignResponse.Stage stageOf(Submission submission, UUID stageId, AuthenticatedUser user) {
        if (submission.getCampaignId() == null) {
            throw new IllegalStateException("This candidate is not matched to a job");
        }
        return campaignClient.getForTenant(submission.getCampaignId(), user.tenantId()).getPipelineStages().stream()
                .filter(stage -> stage.getId().equals(stageId))
                .findFirst()
                .orElseThrow(() -> new NoSuchElementException("That interview step is not part of this job"));
    }

    private static InterviewFeedbackDto toDto(InterviewFeedback f, AuthenticatedUser viewer) {
        return new InterviewFeedbackDto(f.getId(), f.getStageId(), f.getStageName(), f.getAuthorEmail(),
                f.getRecommendation(), f.getStrengths(), f.getConcerns(), f.getUpdatedAt(),
                f.getAuthorId().equals(viewer.userId()));
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
