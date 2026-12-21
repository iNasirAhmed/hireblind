package com.hireblind.iam.dto;

import jakarta.validation.constraints.Size;

/**
 * @param companyName only sent when a new person is creating their workspace
 */
public record CompleteSignInRequest(
        @Size(max = 255, message = "Company name must be at most 255 characters")
        String companyName
) {}
