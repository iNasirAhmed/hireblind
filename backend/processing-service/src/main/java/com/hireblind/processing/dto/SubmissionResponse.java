package com.hireblind.processing.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Submission response. Direct PII fields are null unless the viewer is OWNER/ADMIN and the
 * identity has been explicitly revealed.
 */
public record SubmissionResponse(
        UUID id,
        UUID campaignId,
        String candidateLabel,
        Instant receivedAt,
        String processingStatus,
        int attachmentCount,
        UUID currentProfileId,
        UUID currentScoreId,
        java.math.BigDecimal matchScore,
        String candidateName,
        String candidateEmail,
        String pipelineStage,
        String shortlistTier,
        Integer shortlistPosition,
        String phone,
        String linkedinUrl,
        Integer yearsOfExperience,
        String currentJobRole,
        String currentCompany,
        String state,
        String extractedUrlsJson,
        boolean flaggedSuspicious,
        String flagReason,
        boolean sanitizedContentRemoved,
        List<String> experienceGaps,
        /** Applicant-supplied resume link; only populated after an identity reveal. */
        String resumeUrl,
        /** Whether an ingested resume file is available for (post-reveal) download. */
        boolean hasResumeFile,
        String rejectionReason,
        Instant rejectedAt,
        /** The interview step a shortlisted candidate is at, if any. */
        UUID currentStageId,
        String currentStageName,
        Instant hiredAt
) {}
