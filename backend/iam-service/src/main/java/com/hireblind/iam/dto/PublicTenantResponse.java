package com.hireblind.iam.dto;

import com.hireblind.iam.entity.Tenant;

import java.util.UUID;

/** What anyone may know about a company: enough to head its public careers page. */
public record PublicTenantResponse(UUID id, String companyName, String slug, String website) {
    public static PublicTenantResponse from(Tenant tenant) {
        return new PublicTenantResponse(tenant.getId(), tenant.getCompanyName(), tenant.getSlug(), tenant.getWebsite());
    }
}
