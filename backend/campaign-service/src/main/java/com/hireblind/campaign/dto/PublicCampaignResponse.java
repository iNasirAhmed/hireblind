package com.hireblind.campaign.dto;

import java.util.List;
import java.util.UUID;

/**
 * What an anonymous applicant may see about an active job. Deliberately omits internal
 * screening rules, owner, tenant and pipeline configuration.
 */
public record PublicCampaignResponse(
        UUID id,
        String title,
        String description,
        String department,
        String employmentType,
        String locationType,
        List<String> requiredSkills,
        List<ScreeningQuestionDto> screeningQuestions
) {}
