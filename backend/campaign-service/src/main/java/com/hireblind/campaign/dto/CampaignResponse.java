package com.hireblind.campaign.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Campaign response for members of the owning tenant and for internal services.
 * Not for anonymous callers: see {@link PublicCampaignResponse}.
 */
public record CampaignResponse(
        UUID id,
        UUID tenantId,
        String title,
        String description,
        List<String> requiredSkills,
        Map<String, Object> screeningRules,
        String status,
        UUID ownerUserId,
        Instant createdAt,
        Instant updatedAt,
        int totalVacancies,
        int bufferMultiplier,
        String publicSlug,
        String department,
        String employmentType,
        String locationType,
        List<PipelineStageDto> pipelineStages,
        List<ScreeningQuestionDto> screeningQuestions
) {
    public int getPrimarySlotsTotal() { return totalVacancies; }
    public int getBufferSlotsTotal() { return totalVacancies * bufferMultiplier; }
}
