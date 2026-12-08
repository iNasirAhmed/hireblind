package com.hireblind.iam.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Partial update of the caller's tenant. Null fields are left unchanged.
 */
public record UpdateTenantRequest(
        @Size(min = 1, max = 255, message = "Company name must be between 1 and 255 characters")
        String companyName,

        @Size(max = 100, message = "Industry must be at most 100 characters")
        String industry,

        @Size(max = 50, message = "Company size must be at most 50 characters")
        String companySize,

        @Size(max = 255, message = "Website must be at most 255 characters")
        @Pattern(regexp = "^$|^https?://\\S+$", message = "Website must be an http(s) URL")
        String website
) {}
