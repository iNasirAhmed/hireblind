package com.hireblind.processing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/**
 * A public job application. Submitted anonymously, so every field is bounded.
 */
public record ApplicationRequest(
        @NotNull(message = "Campaign ID is required")
        UUID campaignId,

        @NotBlank(message = "Candidate email is required")
        @Email(message = "Invalid email format")
        @Size(max = 255)
        String candidateEmail,

        @NotBlank(message = "Candidate name is required")
        @Size(max = 255)
        String candidateName,

        @Size(max = 50)
        String candidatePhone,

        /** Optional when a resume file is uploaded with the application. */
        @Size(max = 2048)
        @Pattern(regexp = "^https?://\\S+$", message = "Resume URL must be an http(s) link")
        String resumeUrl,

        @Size(max = 50, message = "Too many answers")
        List<@Valid AnswerDto> answers
) {
    public record AnswerDto(
            @NotNull(message = "Question ID is required")
            UUID questionId,

            @Size(max = 5000, message = "Answers must be at most 5000 characters")
            String answerText
    ) {}
}
