package com.hireblind.processing.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Data;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The subset of campaign-service's internal campaign representation this service relies on.
 */
@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class CampaignResponse {
    private UUID id;
    private UUID tenantId;
    private String title;
    private String description;
    private String status;
    private List<String> requiredSkills;
    private Map<String, Object> screeningRules;
    private int totalVacancies = 1;
    private int bufferMultiplier = 2;

    public boolean isActive() {
        return "ACTIVE".equals(status);
    }
}
