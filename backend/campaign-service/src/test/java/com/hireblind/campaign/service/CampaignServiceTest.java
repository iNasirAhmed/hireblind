package com.hireblind.campaign.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.campaign.dto.CampaignCreateRequest;
import com.hireblind.campaign.dto.CampaignResponse;
import com.hireblind.campaign.entity.Campaign;
import com.hireblind.campaign.entity.CampaignStatus;
import com.hireblind.campaign.repository.CampaignRepository;
import com.hireblind.campaign.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CampaignServiceTest {

    private static final UUID TENANT_A = UUID.randomUUID();
    private static final UUID TENANT_B = UUID.randomUUID();

    @Mock
    private CampaignRepository campaignRepository;

    private CampaignService campaignService;
    private AuthenticatedUser adminA;

    @BeforeEach
    void setUp() {
        campaignService = new CampaignService(campaignRepository, new ObjectMapper());
        adminA = new AuthenticatedUser(UUID.randomUUID(), "a@example.com", "ADMIN", TENANT_A);
    }

    @Test
    @DisplayName("Create stamps the caller's tenant and owner")
    void createCampaign() {
        when(campaignRepository.save(any(Campaign.class))).thenAnswer(inv -> {
            Campaign c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            return c;
        });

        CampaignResponse response = campaignService.create(request(List.of("Java")), adminA);

        assertNotNull(response.id());
        assertEquals(TENANT_A, response.tenantId());
        assertEquals(adminA.userId(), response.ownerUserId());
        assertEquals("DRAFT", response.status());
        assertEquals(12, response.publicSlug().length());
    }

    @Test
    @DisplayName("Create without skills stores an empty list that reads back correctly")
    void createWithoutSkills() {
        when(campaignRepository.save(any(Campaign.class))).thenAnswer(inv -> inv.getArgument(0));

        CampaignResponse response = campaignService.create(request(null), adminA);

        assertTrue(response.requiredSkills().isEmpty());
    }

    @Test
    @DisplayName("A user without a tenant cannot create campaigns")
    void createRequiresTenant() {
        AuthenticatedUser legacy = new AuthenticatedUser(UUID.randomUUID(), "x@example.com", "ADMIN", null);
        assertThrows(IllegalStateException.class, () -> campaignService.create(request(null), legacy));
        verify(campaignRepository, never()).save(any());
    }

    @Test
    @DisplayName("Another tenant's campaign is reported as not found")
    void crossTenantAccessIsNotFound() {
        UUID campaignOfB = UUID.randomUUID();
        when(campaignRepository.findByIdAndTenantId(campaignOfB, TENANT_A)).thenReturn(Optional.empty());

        assertThrows(NoSuchElementException.class, () -> campaignService.getById(campaignOfB, adminA));
        assertThrows(NoSuchElementException.class,
                () -> campaignService.transition(campaignOfB, CampaignStatus.ACTIVE, adminA));
        assertThrows(NoSuchElementException.class, () -> campaignService.delete(campaignOfB, adminA));
    }

    @Test
    @DisplayName("Listing only queries the caller's tenant")
    void listIsTenantScoped() {
        when(campaignRepository.findByTenantIdOrderByCreatedAtDesc(TENANT_A)).thenReturn(List.of(campaign(TENANT_A)));

        List<CampaignResponse> result = campaignService.list(adminA, null);

        assertEquals(1, result.size());
        verify(campaignRepository, never()).findByTenantIdOrderByCreatedAtDesc(TENANT_B);
        verify(campaignRepository, never()).findAll();
    }

    @Test
    @DisplayName("Valid transition DRAFT -> ACTIVE")
    void transitionDraftToActive() {
        Campaign campaign = campaign(TENANT_A);
        when(campaignRepository.findByIdAndTenantId(campaign.getId(), TENANT_A)).thenReturn(Optional.of(campaign));
        when(campaignRepository.save(any(Campaign.class))).thenAnswer(inv -> inv.getArgument(0));

        CampaignResponse response = campaignService.transition(campaign.getId(), CampaignStatus.ACTIVE, adminA);

        assertEquals("ACTIVE", response.status());
    }

    @Test
    @DisplayName("Invalid transition DRAFT -> CLOSED is a conflict")
    void invalidTransitionFails() {
        Campaign campaign = campaign(TENANT_A);
        when(campaignRepository.findByIdAndTenantId(campaign.getId(), TENANT_A)).thenReturn(Optional.of(campaign));

        assertThrows(IllegalStateException.class,
                () -> campaignService.transition(campaign.getId(), CampaignStatus.CLOSED, adminA));
    }

    @Test
    @DisplayName("Only active campaigns are publicly visible")
    void publicLookupRequiresActive() {
        when(campaignRepository.findByPublicSlugAndStatus("draft-slug", CampaignStatus.ACTIVE)).thenReturn(Optional.empty());
        assertThrows(NoSuchElementException.class, () -> campaignService.getPublicBySlug("draft-slug"));
    }

    private static CampaignCreateRequest request(List<String> skills) {
        return new CampaignCreateRequest("Backend Engineer", "Description", skills, null, 2, 2,
                "Engineering", "Full-time", "Remote", List.of(), List.of());
    }

    private static Campaign campaign(UUID tenantId) {
        Campaign c = new Campaign();
        c.setId(UUID.randomUUID());
        c.setTenantId(tenantId);
        c.setTitle("Test");
        c.setStatus(CampaignStatus.DRAFT);
        c.setOwnerUserId(UUID.randomUUID());
        c.setRequiredSkillsJson("[]");
        c.setScreeningRulesJson("{}");
        return c;
    }
}
