package com.hireblind.campaign.controller;

import com.hireblind.campaign.dto.CampaignCreateRequest;
import com.hireblind.campaign.dto.CampaignResponse;
import com.hireblind.campaign.dto.CampaignUpdateRequest;
import com.hireblind.campaign.dto.PublicCampaignResponse;
import com.hireblind.campaign.dto.PublicCampaignSummary;
import com.hireblind.campaign.entity.CampaignStatus;
import com.hireblind.campaign.security.AuthenticatedUser;
import com.hireblind.campaign.service.CampaignService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Tenant-scoped campaign API. Role requirements are declared centrally in {@code SecurityConfig}.
 */
@RestController
@RequestMapping("/campaigns")
public class CampaignController {

    private final CampaignService campaignService;

    public CampaignController(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @PostMapping
    public ResponseEntity<CampaignResponse> create(@Valid @RequestBody CampaignCreateRequest request,
                                                   @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(campaignService.create(request, user));
    }

    @GetMapping
    public List<CampaignResponse> list(@RequestParam(required = false) String status,
                                       @AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.list(user, status);
    }

    @GetMapping("/stats")
    public Map<String, Long> stats(@AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.getStats(user);
    }

    @GetMapping("/{id}")
    public CampaignResponse getById(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.getById(id, user);
    }

    /** Public: every open role at one company. */
    @GetMapping("/public/company/{tenantId}")
    public List<PublicCampaignSummary> listPublicForCompany(@PathVariable UUID tenantId) {
        return campaignService.listPublicForTenant(tenantId);
    }

    /** Public: the other open roles at the same company as this job. */
    @GetMapping("/public/{slug}/more")
    public List<PublicCampaignSummary> listPublicSiblings(@PathVariable String slug) {
        return campaignService.listPublicSiblings(slug);
    }

    @GetMapping("/public/{slug}")
    public PublicCampaignResponse getPublicBySlug(@PathVariable String slug) {
        return campaignService.getPublicBySlug(slug);
    }

    @PatchMapping("/{id}")
    public CampaignResponse update(@PathVariable UUID id,
                                   @Valid @RequestBody CampaignUpdateRequest request,
                                   @AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.update(id, request, user);
    }

    @PostMapping("/{id}/activate")
    public CampaignResponse activate(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.transition(id, CampaignStatus.ACTIVE, user);
    }

    @PostMapping("/{id}/close")
    public CampaignResponse close(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.transition(id, CampaignStatus.CLOSED, user);
    }

    @PostMapping("/{id}/archive")
    public CampaignResponse archive(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return campaignService.transition(id, CampaignStatus.ARCHIVED, user);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        campaignService.delete(id, user);
        return ResponseEntity.noContent().build();
    }
}
