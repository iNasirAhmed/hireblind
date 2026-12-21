package com.hireblind.processing.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.dto.LlmResponse;
import com.hireblind.processing.entity.*;
import com.hireblind.processing.repository.*;
import com.hireblind.processing.security.ResumeTextSanitizer;
import com.hireblind.processing.security.LlmResponseValidator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Turns ingested email messages into scored, anonymised submissions.
 *
 * <p>Each persistence step runs in its own explicit transaction (via {@link TransactionTemplate}),
 * while slow external calls (campaign-service, the LLM) happen outside any transaction.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class SubmissionProcessingService {

    public record SubmissionAndAttempt(Submission submission, ProcessingAttempt attempt) {}

    private final IncomingMessageRepository incomingMessageRepository;
    private final ProcessingAttemptRepository processingAttemptRepository;
    private final SubmissionRepository submissionRepository;
    private final AnonymizedProfileRepository profileRepository;
    private final ScoringResultRepository scoringRepository;
    private final LlmClientService llmClientService;
    private final ObjectMapper objectMapper;
    private final ResumeTextSanitizer resumeTextSanitizer;
    private final LlmResponseValidator llmResponseValidator;
    private final AuditClient auditClient;
    private final CampaignClient campaignClient;
    private final TransactionTemplate transactionTemplate;

    @Scheduled(fixedDelayString = "${processing.pending-poll-interval-ms:60000}")
    public void processPendingMessages() {
        List<IncomingMessage> pending = incomingMessageRepository.findByStatus("PENDING");

        if (pending.isEmpty()) return;

        log.info("Processing {} pending messages", pending.size());
        for (IncomingMessage message : pending) {
            try {
                processSingleMessage(message);
            } catch (Exception e) {
                log.error("Failed to process message {}: {}", message.getId(), e.getMessage());
            }
        }
    }

    public void processSingleMessage(IncomingMessage message) {
        log.info("Starting processing for message: {}", message.getId());

        // 1. Match against the owning tenant's active campaigns only
        CampaignResponse matchedCampaign = matchCampaign(message);
        UUID matchedCampaignId = matchedCampaign != null ? matchedCampaign.getId() : null;

        // 2. Pre-process text sanitization
        ResumeTextSanitizer.SanitizationResult sanitization = resumeTextSanitizer.sanitize(message.getExtractedText());

        // 3. Initialize Submission and Attempt in their own transaction
        SubmissionAndAttempt init = transactionTemplate.execute(
                tx -> initiateSubmission(message, matchedCampaignId, sanitization));
        Submission submission = init.submission();
        ProcessingAttempt attempt = init.attempt();

        try {
            if (matchedCampaign != null) {
                CampaignResponse campaign = matchedCampaign;

                // 5. Call LLM with Sanitized text
                LlmResponse llmResult = llmClientService.parseResume(
                        sanitization.sanitizedText(),
                        campaign
                );

                // 6. Validate LLM Response
                LlmResponseValidator.ValidationResult validation = llmResponseValidator.validate(llmResult, campaign.getRequiredSkills());

                // 7. Persist Successful Result in its own transaction
                transactionTemplate.executeWithoutResult(
                        tx -> persistSuccessfulResult(message, submission, attempt, llmResult, sanitization, validation));

                // 8. Secure Audit Flagging Event
                boolean isSuspicious = sanitization.contentRemoved() || validation.suspicious();
                if (isSuspicious) {
                    List<String> allTriggers = new ArrayList<>();
                    allTriggers.addAll(sanitization.triggeredRules());
                    allTriggers.addAll(validation.anomalies());

                    Map<String, Object> auditMetadata = Map.of(
                            "anomalies", allTriggers,
                            "sanitizerRemovedContent", sanitization.contentRemoved(),
                            "originalHash", sanitization.originalHash(),
                            "sanitizedHash", sanitization.sanitizedHash()
                    );
                    auditClient.record(AuditClient.Event
                            .bySystem(submission.getTenantId(), "SUBMISSION_FLAGGED_SUSPICIOUS", "SUBMISSION", submission.getId())
                            .withMetadata(auditMetadata));
                }
            } else {
                // 3. Save as unassigned, mark processing completed with no profile/score
                transactionTemplate.executeWithoutResult(
                        tx -> persistUnassignedResult(message, submission, attempt, sanitization));
            }

        } catch (Exception e) {
            log.error("Error during processing for message: {}, submission {}: {}", 
                    message.getId(), submission.getId(), e.getMessage(), e);
            // 5. Persist Failed Result in its own transaction
            transactionTemplate.executeWithoutResult(tx -> persistFailedResult(message, submission, attempt, e));
        }
    }

    /**
     * Returns the campaign the LLM matched with sufficient confidence, provided it is one of
     * the message tenant's own active campaigns; otherwise {@code null} (unassigned).
     */
    private CampaignResponse matchCampaign(IncomingMessage message) {
        if (message.getTenantId() == null) {
            log.warn("Message {} has no tenant; saving as unassigned", message.getId());
            return null;
        }
        try {
            List<CampaignResponse> activeCampaigns = campaignClient.listActive(message.getTenantId());
            if (activeCampaigns.isEmpty()) {
                log.info("No active campaigns for tenant {}; message {} saved as unassigned", message.getTenantId(), message.getId());
                return null;
            }
            String matchResponse = llmClientService.matchCampaign(message.getExtractedText(), activeCampaigns);
            LlmClientService.CampaignMatchResult result = llmClientService.parseCampaignMatchResponse(matchResponse);
            boolean confident = "HIGH".equals(result.confidence()) || "MEDIUM".equals(result.confidence());
            if (result.matched_campaign_id() == null || !confident) {
                log.info("No confident campaign match for message {}; saved as unassigned", message.getId());
                return null;
            }
            // Never trust an id from model output: it must be one of the campaigns we offered.
            CampaignResponse matched = activeCampaigns.stream()
                    .filter(c -> c.getId().toString().equalsIgnoreCase(result.matched_campaign_id().trim()))
                    .findFirst()
                    .orElse(null);
            if (matched == null) {
                log.warn("LLM returned an unknown campaign id for message {}; saved as unassigned", message.getId());
                return null;
            }
            log.info("Message {} matched campaign {} (confidence: {})", message.getId(), matched.getId(), result.confidence());
            return matched;
        } catch (Exception e) {
            log.error("Campaign matching failed for message {}; saved as unassigned: {}", message.getId(), e.getMessage());
            return null;
        }
    }

    SubmissionAndAttempt initiateSubmission(IncomingMessage message, UUID campaignId, ResumeTextSanitizer.SanitizationResult sanitization) {
        // Set hashes on Ingestion Message
        message.setRawExtractedTextHash(sanitization.originalHash());
        message.setSanitizedTextHash(sanitization.sanitizedHash());
        incomingMessageRepository.save(message);

        // 1. Create Submission
        Submission submission = new Submission();
        submission.setTenantId(message.getTenantId());
        submission.setCampaignId(campaignId);
        submission.setCandidateLabel(CandidateReference.newLabel());

        submission.setSourceMessageId(message.getSourceMessageId());
        submission.setReceivedAt(message.getReceivedAt().toInstant());
        submission.setProcessingStatus(ProcessingStatus.PROCESSING);
        submission.setRawCandidateEmail(message.getSenderEmail());
        submission.setRawCandidateName("Unknown Candidate");

        // Copy resume metadata parsed during ingestion
        submission.setResumeFilePath(message.getResumeFilePath());
        submission.setResumeOriginalFilename(message.getResumeOriginalFilename());
        submission.setResumeFileSizeBytes(message.getResumeFileSizeBytes());
        submission.setResumeContentType(message.getResumeContentType());

        submission = submissionRepository.save(submission);

        // 2. Manage Attempt
        ProcessingAttempt attempt = ProcessingAttempt.builder()
                .id(UUID.randomUUID())
                .submissionId(submission.getId())
                .attemptNumber(1)
                .status("RUNNING")
                .createdAt(OffsetDateTime.now())
                .build();
        attempt = processingAttemptRepository.save(attempt);

        return new SubmissionAndAttempt(submission, attempt);
    }

    void persistSuccessfulResult(
            IncomingMessage message,
            Submission submission,
            ProcessingAttempt attempt,
            LlmResponse llmResult,
            ResumeTextSanitizer.SanitizationResult sanitization,
            LlmResponseValidator.ValidationResult validation
    ) {
        saveProfileAndScore(submission, llmResult, sanitization, validation, false);

        attempt.setStatus("SUCCESS");
        processingAttemptRepository.save(attempt);

        message.setStatus("PROCESSED");
        incomingMessageRepository.save(message);

        log.info("Successfully processed and saved submission: {}", submission.getId());
    }

    /**
     * Stores the anonymised profile and the score for a submission and marks it completed.
     * Used for resumes that arrive by email and for public applications alike.
     *
     * @param identityFromApplicant true when the candidate typed their own name and contact
     *                              details into the application form; those are then kept, and
     *                              what the model read from the resume does not replace them
     */
    void saveProfileAndScore(
            Submission submission,
            LlmResponse llmResult,
            ResumeTextSanitizer.SanitizationResult sanitization,
            LlmResponseValidator.ValidationResult validation,
            boolean identityFromApplicant
    ) {
        // 1. Anonymised profile
        AnonymizedProfile profile = new AnonymizedProfile();
        profile.setSubmissionId(submission.getId());
        profile.setNormalizedResumeText(llmResult.getExperienceSummary());
        profile.setExtractedSkillsJson(toJson(llmResult.getExtractedSkills()));
        profile.setExperienceSummary(llmResult.getExperienceSummary());
        profile.setEducationSummaryRedacted(llmResult.getEducationSummary());
        profile.setPiiRedactionSummaryJson(toJson(Map.of("summary", llmResult.getPiiRedactionSummary())));
        profile.setConfidenceScore(java.math.BigDecimal.valueOf(llmResult.getConfidenceScore()));
        profile = profileRepository.save(profile);

        // 2. Score
        ScoringResult score = new ScoringResult();
        score.setSubmissionId(submission.getId());
        score.setCampaignId(submission.getCampaignId());
        applyScore(score, llmResult);
        score = scoringRepository.save(score);

        // 3. Submission
        if (!identityFromApplicant && llmResult.getCandidateName() != null && !llmResult.getCandidateName().isBlank()) {
            submission.setRawCandidateName(llmResult.getCandidateName());
        }
        boolean keepPhone = identityFromApplicant && submission.getPhone() != null && !submission.getPhone().isBlank();
        if (!keepPhone && llmResult.getPhone() != null && !llmResult.getPhone().isBlank()) {
            submission.setPhone(llmResult.getPhone());
        }
        if (llmResult.getLinkedinUrl() != null && !llmResult.getLinkedinUrl().isBlank()) {
            submission.setLinkedinUrl(llmResult.getLinkedinUrl());
        }
        if (llmResult.getYearsOfExperience() != null) {
            submission.setYearsOfExperience(llmResult.getYearsOfExperience());
        }
        if (llmResult.getCurrentJobRole() != null && !llmResult.getCurrentJobRole().isBlank()) {
            submission.setCurrentJobRole(llmResult.getCurrentJobRole());
        }
        if (llmResult.getCurrentCompany() != null && !llmResult.getCurrentCompany().isBlank()) {
            submission.setCurrentCompany(llmResult.getCurrentCompany());
        }
        if (llmResult.getExtractedUrls() != null && !llmResult.getExtractedUrls().isEmpty()) {
            submission.setExtractedUrlsJson(toJson(llmResult.getExtractedUrls()));
        }

        boolean isSuspicious = sanitization.contentRemoved() || validation.suspicious();
        submission.setFlaggedSuspicious(isSuspicious);
        if (isSuspicious) {
            List<String> allTriggers = new ArrayList<>();
            allTriggers.addAll(sanitization.triggeredRules());
            allTriggers.addAll(validation.anomalies());
            submission.setFlagReason(String.join(",", allTriggers));
            submission.setFlaggedAt(Instant.now());
        }
        submission.setSanitizedContentRemoved(sanitization.contentRemoved());
        submission.setSanitizationLog(String.join(",", sanitization.triggeredRules()));
        submission.setExperienceGapsJson(toJson(llmResult.getExperienceGaps()));

        submission.setCurrentProfileId(profile.getId());
        submission.setCurrentScoreId(score.getId());
        submission.setMatchScore(score.getScoreValue());
        submission.setProcessingStatus(ProcessingStatus.COMPLETED);
        submissionRepository.save(submission);
    }

    /** Copies what the model said about the match onto a score record, new or existing. */
    void applyScore(ScoringResult score, LlmResponse llmResult) {
        score.setScoreValue(java.math.BigDecimal.valueOf(llmResult.getScoreValue()));
        score.setExplainabilityTagsJson(toJson(llmResult.getExplainabilityTags()));
        score.setMatchedSkillsJson(toJson(llmResult.getMatchedSkills()));
        score.setMissingSkillsJson(toJson(llmResult.getMissingSkills()));
        score.setSummaryReason(llmResult.getSummaryReason());
        score.setConfidenceScore(java.math.BigDecimal.valueOf(llmResult.getConfidenceScore()));
        score.setLlmModelName(llmClientService.getModelName());
        score.setLlmResponseVersion("v1");
    }

    void persistFailedResult(IncomingMessage message, Submission submission, ProcessingAttempt attempt, Exception exception) {
        attempt.setStatus("FAILED");
        attempt.setErrorMessage(exception.getMessage());
        processingAttemptRepository.save(attempt);

        submission.setProcessingStatus(ProcessingStatus.FAILED);
        submissionRepository.save(submission);

        message.setStatus("FAILED");
        incomingMessageRepository.save(message);

        log.info("Recorded processing failure in database for submission: {}", submission.getId());
    }

    void persistUnassignedResult(
            IncomingMessage message,
            Submission submission,
            ProcessingAttempt attempt,
            ResumeTextSanitizer.SanitizationResult sanitization
    ) {
        // Set sanitization fields on unassigned submission
        submission.setSanitizedContentRemoved(sanitization.contentRemoved());
        submission.setSanitizationLog(String.join(",", sanitization.triggeredRules()));
        submission.setProcessingStatus(ProcessingStatus.COMPLETED);
        submissionRepository.save(submission);

        // Update Attempt
        attempt.setStatus("SUCCESS");
        processingAttemptRepository.save(attempt);

        // Update Ingestion Message Status
        message.setStatus("PROCESSED");
        incomingMessageRepository.save(message);

        log.info("Successfully saved unassigned submission: {}", submission.getId());
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (JsonProcessingException e) {
            return "[]";
        }
    }
}
