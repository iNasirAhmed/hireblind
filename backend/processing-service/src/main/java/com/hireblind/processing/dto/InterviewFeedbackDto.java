package com.hireblind.processing.dto;

import java.time.Instant;
import java.util.UUID;

public record InterviewFeedbackDto(
        UUID id,
        UUID stageId,
        String stageName,
        String authorEmail,
        String recommendation,
        String strengths,
        String concerns,
        Instant updatedAt,
        /** Whether the person asking wrote this one. */
        boolean mine
) {}
