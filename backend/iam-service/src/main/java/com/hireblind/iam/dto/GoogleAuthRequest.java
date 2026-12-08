package com.hireblind.iam.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Sent by the frontend for Google OAuth login and Google OAuth registration.
 *
 * @param credential  the opaque OAuth2 access token obtained via Google Identity Services
 * @param companyName only provided when a new Google user is completing registration
 */
public record GoogleAuthRequest(
        @NotBlank(message = "Google credential is required")
        String credential,

        @Size(max = 255, message = "Company name must be at most 255 characters")
        String companyName
) {}
