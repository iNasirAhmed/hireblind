package com.hireblind.processing.service;

import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.dto.LlmResponse;
import com.hireblind.processing.entity.IncomingMessage;
import com.hireblind.processing.entity.ProcessingStatus;
import com.hireblind.processing.entity.ScoringResult;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.IncomingMessageRepository;
import com.hireblind.processing.repository.ScoringResultRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.security.LlmResponseValidator;
import com.hireblind.processing.security.ResumeTextSanitizer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * Scores applications made through the public job page, and re-scores candidates when a job's
 * requirements change.
 *
 * <p>An application is saved straight away with the text of the uploaded resume; this service
 * picks it up moments later, so the applicant is never kept waiting on the model. The slow
 * model call happens outside any database transaction. A failure is retried on a later pass,
 * up to {@link #MAX_ATTEMPTS} times, before the application is marked as failed.
 */
@Service
public class ApplicationScoringService {

    static final int MAX_ATTEMPTS = 3;
    private static final int BATCH = 5;
    private static final Logger log = LoggerFactory.getLogger(ApplicationScoringService.class);

    private final SubmissionRepository submissionRepository;
    private final ScoringResultRepository scoringRepository;
    private final IncomingMessageRepository incomingMessageRepository;
    private final SubmissionProcessingService pipeline;
    private final LlmClientService llmClientService;
    private final ResumeTextSanitizer sanitizer;
    private final LlmResponseValidator validator;
    private final CampaignClient campaignClient;
    private final AuditClient auditClient;
    private final TransactionTemplate transactionTemplate;

    public ApplicationScoringService(SubmissionRepository submissionRepository,
                                     ScoringResultRepository scoringRepository,
                                     IncomingMessageRepository incomingMessageRepository,
                                     SubmissionProcessingService pipeline,
                                     LlmClientService llmClientService,
                                     ResumeTextSanitizer sanitizer,
                                     LlmResponseValidator validator,
                                     CampaignClient campaignClient,
                                     AuditClient auditClient,
                                     TransactionTemplate transactionTemplate) {
        this.submissionRepository = submissionRepository;
        this.scoringRepository = scoringRepository;
        this.incomingMessageRepository = incomingMessageRepository;
        this.pipeline = pipeline;
        this.llmClientService = llmClientService;
        this.sanitizer = sanitizer;
        this.validator = validator;
        this.campaignClient = campaignClient;
        this.auditClient = auditClient;
        this.transactionTemplate = transactionTemplate;
    }

    @Scheduled(fixedDelayString = "${processing.application-scoring-interval-ms:5000}")
    public void run() {
        for (Submission submission : submissionRepository.findAwaitingScoring(MAX_ATTEMPTS, PageRequest.of(0, BATCH))) {
            scoreApplication(submission.getId());
        }
        for (Submission submission : submissionRepository.findByRescoreRequestedTrueOrderByReceivedAtAsc(PageRequest.of(0, BATCH))) {
            rescore(submission.getId());
        }
    }

    // ── First scoring of a public application ────────────────────────────────

    void scoreApplication(UUID submissionId) {
        Submission submission = transactionTemplate.execute(tx -> {
            Submission current = submissionRepository.findById(submissionId).orElse(null);
            if (current == null || current.getProcessingStatus() != ProcessingStatus.RECEIVED || current.getExtractedText() == null) {
                return null;
            }
            current.setScoringAttempts(current.getScoringAttempts() + 1);
            current.setProcessingStatus(ProcessingStatus.PROCESSING);
            return submissionRepository.save(current);
        });
        if (submission == null) {
            return;
        }

        try {
            CampaignResponse campaign = campaignClient.findById(submission.getCampaignId())
                    .orElseThrow(() -> new NoSuchElementException("The job for this application no longer exists"));
            ResumeTextSanitizer.SanitizationResult sanitization = sanitizer.sanitize(submission.getExtractedText());
            LlmResponse result = llmClientService.parseResume(sanitization.sanitizedText(), campaign);
            LlmResponseValidator.ValidationResult validation = validator.validate(result, campaign.getRequiredSkills());

            transactionTemplate.executeWithoutResult(tx -> pipeline.saveProfileAndScore(submission, result, sanitization, validation, true));
            log.info("Application {} scored", submissionId);

            if (sanitization.contentRemoved() || validation.suspicious()) {
                List<String> triggers = new ArrayList<>(sanitization.triggeredRules());
                triggers.addAll(validation.anomalies());
                auditClient.record(AuditClient.Event
                        .bySystem(submission.getTenantId(), "SUBMISSION_FLAGGED_SUSPICIOUS", "SUBMISSION", submissionId)
                        .withMetadata(Map.of("anomalies", triggers, "sanitizerRemovedContent", sanitization.contentRemoved())));
            }
        } catch (Exception e) {
            boolean giveUp = submission.getScoringAttempts() >= MAX_ATTEMPTS;
            log.error("Scoring application {} failed (attempt {} of {}): {}",
                    submissionId, submission.getScoringAttempts(), MAX_ATTEMPTS, e.getMessage());
            transactionTemplate.executeWithoutResult(tx -> submissionRepository.findById(submissionId).ifPresent(current -> {
                current.setProcessingStatus(giveUp ? ProcessingStatus.FAILED : ProcessingStatus.RECEIVED);
                submissionRepository.save(current);
            }));
        }
    }

    // ── Re-scoring after a job changes ───────────────────────────────────────

    /**
     * Asks for every scored candidate of a job to be scored again against the job as it is
     * now. The work happens in the background; the number of candidates queued is returned.
     */
    public int requestRescore(UUID campaignId, AuthenticatedUser user) {
        campaignClient.getForTenant(campaignId, user.tenantId());
        Integer queued = transactionTemplate.execute(tx -> {
            List<Submission> scored = submissionRepository.findByCampaignIdOrderByMatchScoreDesc(campaignId).stream()
                    .filter(s -> user.tenantId().equals(s.getTenantId()))
                    .filter(s -> s.getCurrentScoreId() != null)
                    .toList();
            scored.forEach(s -> s.setRescoreRequested(true));
            submissionRepository.saveAll(scored);
            return scored.size();
        });
        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "CANDIDATES_RESCORED", "CAMPAIGN", campaignId)
                .withMetadata(Map.of("candidates", queued)));
        return queued;
    }

    /** Scores one candidate again. Only the score changes; the profile, stage and identity are untouched. */
    void rescore(UUID submissionId) {
        Submission submission = submissionRepository.findById(submissionId).orElse(null);
        if (submission == null) {
            return;
        }
        try {
            String text = resumeText(submission);
            ScoringResult score = scoringRepository.findBySubmissionId(submissionId).orElse(null);
            if (text != null && score != null && submission.getCampaignId() != null) {
                CampaignResponse campaign = campaignClient.findById(submission.getCampaignId())
                        .orElseThrow(() -> new NoSuchElementException("The job for this candidate no longer exists"));
                LlmResponse result = llmClientService.parseResume(sanitizer.sanitize(text).sanitizedText(), campaign);
                transactionTemplate.executeWithoutResult(tx -> {
                    pipeline.applyScore(score, result);
                    scoringRepository.save(score);
                    submissionRepository.findById(submissionId).ifPresent(current -> {
                        current.setMatchScore(score.getScoreValue());
                        current.setRescoreRequested(false);
                        submissionRepository.save(current);
                    });
                });
                log.info("Candidate {} re-scored", submissionId);
                return;
            }
            log.info("Candidate {} has no resume text to score again; left as it is", submissionId);
        } catch (Exception e) {
            log.error("Re-scoring candidate {} failed; the existing score is kept: {}", submissionId, e.getMessage());
        }
        // Whatever happened, do not try this candidate again on every pass.
        transactionTemplate.executeWithoutResult(tx -> submissionRepository.findById(submissionId).ifPresent(current -> {
            current.setRescoreRequested(false);
            submissionRepository.save(current);
        }));
    }

    /** The resume text for a candidate: stored with a public application, or with the email it arrived in. */
    private String resumeText(Submission submission) {
        if (submission.getExtractedText() != null && !submission.getExtractedText().isBlank()) {
            return submission.getExtractedText();
        }
        if (submission.getSourceMessageId() == null) {
            return null;
        }
        return incomingMessageRepository.findBySourceMessageId(submission.getSourceMessageId())
                .map(IncomingMessage::getExtractedText)
                .filter(text -> text != null && !text.isBlank())
                .orElse(null);
    }
}
