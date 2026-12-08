package com.hireblind.campaign.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;

/**
 * Request body for creating a new campaign.
 */
public record CampaignCreateRequest(
        @NotBlank(message = "Title is required")
        @Size(max = 255, message = "Title must be at most 255 characters")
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
        @Size(max = 100) String locationType,

        @Size(max = 20, message = "At most 20 pipeline stages are allowed")
        List<@Valid PipelineStageDto> pipelineStages,

        @Size(max = 50, message = "At most 50 screening questions are allowed")
        List<@Valid ScreeningQuestionDto> screeningQuestions
) {}
