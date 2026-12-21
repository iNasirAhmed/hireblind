package com.hireblind.processing.service;

import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.entity.ProcessingStatus;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * Shortlist management: PRIMARY slots equal the campaign's vacancies and BUFFER slots are
 * {@code vacancies * bufferMultiplier}. All operations are scoped to the caller's tenant.
 */
@Service
@Transactional
public class ShortlistService {

    static final String TIER_PRIMARY = "PRIMARY";
    static final String TIER_BUFFER = "BUFFER";
    static final String STAGE_SHORTLISTED = "SHORTLISTED";
    static final String STAGE_SCREENED = "SCREENED";
    static final String STAGE_REJECTED = "REJECTED";

    private static final Logger log = LoggerFactory.getLogger(ShortlistService.class);

    private final SubmissionRepository submissionRepository;
    private final CampaignClient campaignClient;
    private final AuditClient auditClient;
    private final Mailer mailer;

    public ShortlistService(SubmissionRepository submissionRepository,
                            CampaignClient campaignClient,
                            AuditClient auditClient,
                            Mailer mailer) {
        this.submissionRepository = submissionRepository;
        this.campaignClient = campaignClient;
        this.auditClient = auditClient;
        this.mailer = mailer;
    }

    /** Re-ranks every scored submission of the campaign into PRIMARY, BUFFER or SCREENED. */
    public void processCampaignShortlist(UUID campaignId, AuthenticatedUser user) {
        CampaignResponse campaign = campaignClient.getForTenant(campaignId, user.tenantId());
        int primarySlots = campaign.getTotalVacancies();
        int bufferSlots = campaign.getTotalVacancies() * campaign.getBufferMultiplier();

        List<Submission> ranked = submissionRepository.findByCampaignIdOrderByMatchScoreDesc(campaignId).stream()
                .filter(s -> user.tenantId().equals(s.getTenantId()))
                .filter(s -> s.getProcessingStatus() == ProcessingStatus.COMPLETED
                        || s.getProcessingStatus() == ProcessingStatus.REVEALED)
                .filter(s -> !STAGE_REJECTED.equals(s.getPipelineStage()))
                .toList();

        int primary = 0;
        int buffer = 0;
        for (Submission s : ranked) {
            if (primary < primarySlots) {
                markShortlisted(s, TIER_PRIMARY, ++primary, user);
                notifyIfRevealed(s, campaign);
            } else if (buffer < bufferSlots) {
                markShortlisted(s, TIER_BUFFER, ++buffer, user);
            } else {
                s.setPipelineStage(STAGE_SCREENED);
                s.setShortlistTier(null);
                s.setShortlistPosition(null);
            }
        }
        submissionRepository.saveAll(ranked);

        log.info("Shortlist generated for campaign {}: {} primary, {} buffer", campaignId, primary, buffer);
        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "SHORTLIST_GENERATED", "CAMPAIGN", campaignId)
                .withMetadata(Map.of("primary", primary, "buffer", buffer)));
    }

    public void approveBufferCandidate(UUID submissionId, AuthenticatedUser user) {
        Submission submission = findInTenant(submissionId, user);
        if (!TIER_BUFFER.equals(submission.getShortlistTier())) {
            throw new IllegalStateException("Candidate is not in the BUFFER tier");
        }

        submission.setShortlistTier(TIER_PRIMARY);
        submission.setShortlistedAt(Instant.now());
        submission.setShortlistedByActorEmail(user.actorLabel());
        submissionRepository.save(submission);

        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "CANDIDATE_APPROVED_TO_PRIMARY", "SUBMISSION", submissionId));
        if (submission.getCampaignId() != null) {
            notifyIfRevealed(submission, campaignClient.getForTenant(submission.getCampaignId(), user.tenantId()));
        }
    }

    public void rejectCandidate(UUID submissionId, String reason, AuthenticatedUser user) {
        rejectCandidate(submissionId, reason, false, user);
    }

    /**
     * Rejects a candidate. With {@code notifyCandidate} the system also emails them a short,
     * courteous note. The person rejecting never sees the address it goes to, so a candidate
     * can be told the outcome while still anonymous to the team.
     */
    public void rejectCandidate(UUID submissionId, String reason, boolean notifyCandidate, AuthenticatedUser user) {
        Submission submission = findInTenant(submissionId, user);
        if (HiringService.STAGE_HIRED.equals(submission.getPipelineStage())) {
            throw new IllegalStateException("This candidate has been hired and cannot be rejected");
        }
        boolean wasPrimary = TIER_PRIMARY.equals(submission.getShortlistTier());

        submission.setPipelineStage(STAGE_REJECTED);
        submission.setRejectionReason(reason);
        submission.setRejectedAt(Instant.now());
        submissionRepository.save(submission);

        if (wasPrimary && submission.getCampaignId() != null) {
            submissionRepository.findByCampaignIdOrderByMatchScoreDesc(submission.getCampaignId()).stream()
                    .filter(s -> user.tenantId().equals(s.getTenantId()))
                    .filter(s -> TIER_BUFFER.equals(s.getShortlistTier()) && !STAGE_REJECTED.equals(s.getPipelineStage()))
                    .findFirst()
                    .ifPresent(next -> {
                        next.setShortlistTier(TIER_PRIMARY);
                        next.setShortlistedAt(Instant.now());
                        submissionRepository.save(next);
                        auditClient.record(AuditClient.Event.bySystem(user.tenantId(), "BUFFER_PROMOTED_AUTO", "SUBMISSION", next.getId()));
                    });
        }

        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "CANDIDATE_REJECTED", "SUBMISSION", submissionId)
                .withMetadata(Map.of("candidateNotified", notifyCandidate && submission.getRawCandidateEmail() != null)));

        if (notifyCandidate && submission.getRawCandidateEmail() != null) {
            String role = submission.getCampaignId() == null ? "the role you applied for"
                    : campaignClient.getForTenant(submission.getCampaignId(), user.tenantId()).getTitle();
            mailer.send(submission.getRawCandidateEmail(), "An update on your application for " + role,
                    "Hello,\n\n"
                            + "Thank you for applying for " + role + " and for the time you put into your application.\n\n"
                            + "After careful review we will not be taking your application further for this role. "
                            + "Applications are reviewed on skills and experience alone, without names or contact details.\n\n"
                            + "We wish you well in your search.\n\n"
                            + "HireBlind");
        }
    }

    public void promoteToPrimary(UUID submissionId, AuthenticatedUser user) {
        Submission submission = findInTenant(submissionId, user);
        if (!TIER_BUFFER.equals(submission.getShortlistTier())) {
            throw new IllegalStateException("Only BUFFER candidates can be promoted to PRIMARY");
        }

        UUID campaignId = submission.getCampaignId();
        CampaignResponse campaign = campaignClient.getForTenant(campaignId, user.tenantId());
        long primaryCount = submissionRepository.countByCampaignIdAndShortlistTier(campaignId, TIER_PRIMARY);
        if (primaryCount >= campaign.getTotalVacancies()) {
            throw new IllegalStateException("Primary tier is full. Cannot promote.");
        }

        submission.setShortlistTier(TIER_PRIMARY);
        submission.setShortlistPosition((int) primaryCount + 1);
        submissionRepository.save(submission);
        resequenceTier(campaignId, TIER_BUFFER, user.tenantId());

        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "BUFFER_PROMOTED_TO_PRIMARY", "SUBMISSION", submissionId));
        notifyIfRevealed(submission, campaign);
    }

    /**
     * Shortlists one candidate for the campaign they applied to. Unassigned submissions are
     * assigned to the campaign; a submission for a different campaign is rejected.
     */
    public void shortlistSingleCandidate(UUID submissionId, UUID campaignId, AuthenticatedUser user) {
        Submission submission = findInTenant(submissionId, user);
        CampaignResponse campaign = campaignClient.getForTenant(campaignId, user.tenantId());

        if (submission.getCampaignId() == null) {
            submission.setCampaignId(campaignId);
        } else if (!submission.getCampaignId().equals(campaignId)) {
            throw new IllegalStateException("Submission belongs to a different campaign");
        }

        int primarySlots = campaign.getTotalVacancies();
        int bufferSlots = campaign.getTotalVacancies() * campaign.getBufferMultiplier();
        long primaryCount = submissionRepository.countByCampaignIdAndShortlistTier(campaignId, TIER_PRIMARY);

        if (primaryCount < primarySlots) {
            markShortlisted(submission, TIER_PRIMARY, (int) primaryCount + 1, user);
        } else {
            long bufferCount = submissionRepository.countByCampaignIdAndShortlistTier(campaignId, TIER_BUFFER);
            if (bufferCount >= bufferSlots) {
                throw new IllegalStateException("Both Primary and Buffer shortlist tiers are full.");
            }
            markShortlisted(submission, TIER_BUFFER, (int) bufferCount + 1, user);
        }
        submissionRepository.save(submission);

        auditClient.record(AuditClient.Event.byUser(user.tenantId(), user.actorLabel(), "CANDIDATE_SHORTLISTED_MANUAL", "SUBMISSION", submissionId));
        if (TIER_PRIMARY.equals(submission.getShortlistTier())) {
            notifyIfRevealed(submission, campaign);
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private Submission findInTenant(UUID submissionId, AuthenticatedUser user) {
        if (user.tenantId() == null) {
            throw new AccessDeniedException("Your account is not associated with a company");
        }
        return submissionRepository.findByIdAndTenantId(submissionId, user.tenantId())
                .orElseThrow(() -> new NoSuchElementException("Submission not found: " + submissionId));
    }

    private static void markShortlisted(Submission s, String tier, int position, AuthenticatedUser user) {
        s.setPipelineStage(STAGE_SHORTLISTED);
        s.setShortlistTier(tier);
        s.setShortlistPosition(position);
        s.setShortlistedAt(Instant.now());
        s.setShortlistedByActorEmail(user.actorLabel());
    }

    private void resequenceTier(UUID campaignId, String tier, UUID tenantId) {
        List<Submission> inTier = submissionRepository.findByCampaignIdOrderByMatchScoreDesc(campaignId).stream()
                .filter(s -> tenantId.equals(s.getTenantId()))
                .filter(s -> tier.equals(s.getShortlistTier()) && STAGE_SHORTLISTED.equals(s.getPipelineStage()))
                .toList();
        for (int i = 0; i < inTier.size(); i++) {
            inTier.get(i).setShortlistPosition(i + 1);
        }
        submissionRepository.saveAll(inTier);
    }

    /** Candidates are only ever contacted once their identity has been revealed. */
    private void notifyIfRevealed(Submission submission, CampaignResponse campaign) {
        if (submission.getProcessingStatus() != ProcessingStatus.REVEALED || submission.getRawCandidateEmail() == null) {
            return;
        }
        mailer.send(submission.getRawCandidateEmail(), "You have been shortlisted for " + campaign.getTitle(),
                "Hello,\n\n"
                        + "Good news: you have been shortlisted for " + campaign.getTitle() + ".\n"
                        + "The hiring team will be in touch with you shortly about the next steps.\n\n"
                        + "HireBlind");
    }
}
