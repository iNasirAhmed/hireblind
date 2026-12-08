package com.hireblind.processing.service;

import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.security.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Reads campaigns from campaign-service's internal (service-to-service) API.
 */
@Component
public class CampaignClient {

    private final RestTemplate restTemplate;
    private final JwtUtil jwtUtil;
    private final String baseUrl;

    public CampaignClient(RestTemplate restTemplate,
                          JwtUtil jwtUtil,
                          @Value("${campaign.service.url}") String baseUrl) {
        this.restTemplate = restTemplate;
        this.jwtUtil = jwtUtil;
        this.baseUrl = baseUrl;
    }

    /** @return the campaign, or empty if it does not exist */
    public Optional<CampaignResponse> findById(UUID campaignId) {
        try {
            return Optional.ofNullable(restTemplate.exchange(
                    baseUrl + "/internal/campaigns/{id}", HttpMethod.GET, authorized(),
                    CampaignResponse.class, campaignId).getBody());
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.NOT_FOUND) {
                return Optional.empty();
            }
            throw e;
        }
    }

    /**
     * Loads a campaign and asserts that it belongs to the given tenant.
     *
     * @throws java.util.NoSuchElementException if it does not exist or belongs to another tenant
     */
    public CampaignResponse getForTenant(UUID campaignId, UUID tenantId) {
        return findById(campaignId)
                .filter(c -> tenantId != null && tenantId.equals(c.getTenantId()))
                .orElseThrow(() -> new java.util.NoSuchElementException("Campaign not found: " + campaignId));
    }

    public List<CampaignResponse> listActive(UUID tenantId) {
        String url = UriComponentsBuilder.fromHttpUrl(baseUrl + "/internal/campaigns")
                .queryParam("tenantId", tenantId)
                .queryParam("status", "ACTIVE")
                .toUriString();
        List<CampaignResponse> campaigns = restTemplate.exchange(url, HttpMethod.GET, authorized(),
                new ParameterizedTypeReference<List<CampaignResponse>>() {}).getBody();
        return campaigns != null ? campaigns : List.of();
    }

    private HttpEntity<Void> authorized() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwtUtil.generateServiceToken());
        return new HttpEntity<>(headers);
    }
}
