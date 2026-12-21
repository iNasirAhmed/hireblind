package com.hireblind.processing.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record FeedbackRequest(
        @NotNull(message = "Interview step is required")
        UUID stageId,

        @NotNull(message = "Recommendation is required")
        @Pattern(regexp = "STRONG_YES|YES|NO|STRONG_NO", message = "Recommendation must be STRONG_YES, YES, NO or STRONG_NO")
        String recommendation,

        @Size(max = 5000, message = "Strengths must be at most 5000 characters")
        String strengths,

        @Size(max = 5000, message = "Concerns must be at most 5000 characters")
        String concerns
) {}
