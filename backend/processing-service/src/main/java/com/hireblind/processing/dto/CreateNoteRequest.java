package com.hireblind.processing.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateNoteRequest(
        @NotBlank(message = "Content cannot be blank")
        @Size(max = 5000, message = "Notes must be at most 5000 characters")
        String content
) {}
