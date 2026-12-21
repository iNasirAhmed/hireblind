package com.hireblind.campaign.dto;

import java.time.Instant;
import java.util.UUID;

/** One open role as listed on a company's public careers page. */
public record PublicCampaignSummary(
        UUID id,
        String title,
        String department,
        String employmentType,
        String locationType,
        String publicSlug,
        Instant createdAt
) {}
