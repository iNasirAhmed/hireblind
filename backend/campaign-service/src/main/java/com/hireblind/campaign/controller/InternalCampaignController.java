package com.hireblind.campaign.controller;

import com.hireblind.campaign.dto.CampaignResponse;
import com.hireblind.campaign.service.CampaignService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Service-to-service API used by processing-service. Requires a SERVICE token and is not
 * routed by the API gateway, so it is unreachable from the internet.
 */
@RestController
@RequestMapping("/internal/campaigns")
public class InternalCampaignController {

    private final CampaignService campaignService;

    public InternalCampaignController(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @GetMapping("/{id}")
    public CampaignResponse getById(@PathVariable UUID id) {
        return campaignService.getInternal(id);
    }

    @GetMapping
    public List<CampaignResponse> listForTenant(@RequestParam UUID tenantId,
                                                @RequestParam(required = false) String status) {
        return campaignService.listInternal(tenantId, status);
    }
}
