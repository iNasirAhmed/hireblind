package com.hireblind.campaign.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;

/**
 * Partial update of a campaign. Null fields are left unchanged.
 */
public record CampaignUpdateRequest(
        @Size(min = 1, max = 255, message = "Title must be between 1 and 255 characters")
        String title,

        @Size(max = 20000, message = "Description must be at most 20000 characters")
        String description,

        @Size(max = 100, message = "At most 100 required skills are allowed")
        List<@NotBlank @Size(max = 100) String> requiredSkills,

        Map<String, Object> screeningRules,

        @Min(value = 1, message = "At least one vacancy is required")
        @Max(value = 1000, message = "At most 1000 vacancies are allowed")
        Integer totalVacancies,

        @Min(value = 0, message = "Buffer multiplier cannot be negative")
        @Max(value = 10, message = "Buffer multiplier must be at most 10")
        Integer bufferMultiplier,

        @Size(max = 255) String department,
        @Size(max = 100) String employmentType,
        @Size(max = 100) String locationType
) {}
