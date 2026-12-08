package com.hireblind.iam.dto;

import com.hireblind.iam.entity.Tenant;

import java.time.Instant;
import java.util.UUID;

/**
 * Tenant response DTO representing B2B SaaS tenants.
 */
public record TenantResponse(
        UUID id,
        String companyName,
        String slug,
        String companySize,
        String industry,
        String website,
        String logoUrl,
        Instant createdAt
) {
    public static TenantResponse from(Tenant tenant) {
        return new TenantResponse(
                tenant.getId(),
                tenant.getCompanyName(),
                tenant.getSlug(),
                tenant.getCompanySize(),
                tenant.getIndustry(),
                tenant.getWebsite(),
                tenant.getLogoUrl(),
                tenant.getCreatedAt()
        );
    }
}
