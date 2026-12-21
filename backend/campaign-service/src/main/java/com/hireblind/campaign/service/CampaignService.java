package com.hireblind.campaign.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.campaign.dto.CampaignCreateRequest;
import com.hireblind.campaign.dto.CampaignResponse;
import com.hireblind.campaign.dto.CampaignUpdateRequest;
import com.hireblind.campaign.dto.PipelineStageDto;
import com.hireblind.campaign.dto.PublicCampaignResponse;
import com.hireblind.campaign.dto.PublicCampaignSummary;
import com.hireblind.campaign.dto.ScreeningQuestionDto;
import com.hireblind.campaign.entity.Campaign;
import com.hireblind.campaign.entity.CampaignStatus;
import com.hireblind.campaign.entity.PipelineStage;
import com.hireblind.campaign.entity.ScreeningQuestion;
import com.hireblind.campaign.repository.CampaignRepository;
import com.hireblind.campaign.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;

/**
 * Campaign CRUD and lifecycle management.
 *
 * <p>Every user-facing operation is scoped to the caller's tenant. A campaign that belongs to
 * another tenant is indistinguishable from one that does not exist (404), so tenants cannot
 * probe each other's ids.
 */
@Service
@Transactional
public class CampaignService {

    private static final Logger log = LoggerFactory.getLogger(CampaignService.class);
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {};
    private static final TypeReference<Map<String, Object>> JSON_OBJECT = new TypeReference<>() {};
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final Map<CampaignStatus, Set<CampaignStatus>> VALID_TRANSITIONS = Map.of(
            CampaignStatus.DRAFT, Set.of(CampaignStatus.ACTIVE),
            CampaignStatus.ACTIVE, Set.of(CampaignStatus.CLOSED),
            CampaignStatus.CLOSED, Set.of(CampaignStatus.ARCHIVED),
            CampaignStatus.ARCHIVED, Set.of()
    );

    private final CampaignRepository campaignRepository;
    private final ObjectMapper objectMapper;

    public CampaignService(CampaignRepository campaignRepository, ObjectMapper objectMapper) {
        this.campaignRepository = campaignRepository;
        this.objectMapper = objectMapper;
    }

    // ── Tenant-scoped operations ─────────────────────────────────────────────

    public CampaignResponse create(CampaignCreateRequest request, AuthenticatedUser user) {
        UUID tenantId = requireTenant(user);

        Campaign campaign = new Campaign();
        campaign.setTenantId(tenantId);
        campaign.setOwnerUserId(user.userId());
        campaign.setTitle(request.title().trim());
        campaign.setDescription(request.description());
        campaign.setRequiredSkillsJson(toJson(request.requiredSkills() != null ? request.requiredSkills() : List.of()));
        campaign.setScreeningRulesJson(toJson(request.screeningRules() != null ? request.screeningRules() : Map.of()));
        if (request.totalVacancies() != null) campaign.setTotalVacancies(request.totalVacancies());
        if (request.bufferMultiplier() != null) campaign.setBufferMultiplier(request.bufferMultiplier());
        campaign.setStatus(CampaignStatus.DRAFT);
        campaign.setDepartment(request.department());
        campaign.setEmploymentType(request.employmentType());
        campaign.setLocationType(request.locationType());
        campaign.setPublicSlug(newPublicSlug());

        if (request.pipelineStages() != null) {
            for (PipelineStageDto dto : request.pipelineStages()) {
                PipelineStage stage = new PipelineStage();
                stage.setCampaign(campaign);
                stage.setName(dto.name());
                stage.setOrderIndex(dto.orderIndex());
                stage.setStageType(dto.stageType());
                campaign.getPipelineStages().add(stage);
            }
        }

        if (request.screeningQuestions() != null) {
            for (ScreeningQuestionDto dto : request.screeningQuestions()) {
                ScreeningQuestion q = new ScreeningQuestion();
                q.setCampaign(campaign);
                q.setQuestionText(dto.questionText());
                q.setQuestionType(dto.questionType());
                q.setIsRequired(dto.isRequired() != null ? dto.isRequired() : Boolean.TRUE);
                q.setOptionsJson(dto.options() != null ? toJson(dto.options()) : null);
                q.setOrderIndex(dto.orderIndex());
                campaign.getScreeningQuestions().add(q);
            }
        }

        campaign = campaignRepository.save(campaign);
        log.info("Campaign {} created in tenant {} by user {}", campaign.getId(), tenantId, user.userId());
        return toResponse(campaign);
    }

    @Transactional(readOnly = true)
    public List<CampaignResponse> list(AuthenticatedUser user, String statusFilter) {
        if (user.tenantId() == null) {
            return List.of();
        }
        List<Campaign> campaigns = statusFilter == null || statusFilter.isBlank()
                ? campaignRepository.findByTenantIdOrderByCreatedAtDesc(user.tenantId())
                : campaignRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(user.tenantId(), parseStatus(statusFilter));
        return campaigns.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public CampaignResponse getById(UUID id, AuthenticatedUser user) {
        return toResponse(findInTenant(id, user.tenantId()));
    }

    public CampaignResponse update(UUID id, CampaignUpdateRequest request, AuthenticatedUser user) {
        Campaign campaign = findInTenant(id, user.tenantId());

        if (request.title() != null) campaign.setTitle(request.title().trim());
        if (request.description() != null) campaign.setDescription(request.description());
        if (request.requiredSkills() != null) campaign.setRequiredSkillsJson(toJson(request.requiredSkills()));
        if (request.screeningRules() != null) campaign.setScreeningRulesJson(toJson(request.screeningRules()));
        if (request.totalVacancies() != null) campaign.setTotalVacancies(request.totalVacancies());
        if (request.bufferMultiplier() != null) campaign.setBufferMultiplier(request.bufferMultiplier());
        if (request.department() != null) campaign.setDepartment(request.department());
        if (request.employmentType() != null) campaign.setEmploymentType(request.employmentType());
        if (request.locationType() != null) campaign.setLocationType(request.locationType());

        log.info("Campaign {} updated by user {}", id, user.userId());
        return toResponse(campaignRepository.save(campaign));
    }

    public CampaignResponse transition(UUID id, CampaignStatus targetStatus, AuthenticatedUser user) {
        Campaign campaign = findInTenant(id, user.tenantId());
        CampaignStatus current = campaign.getStatus();

        if (!VALID_TRANSITIONS.getOrDefault(current, Set.of()).contains(targetStatus)) {
            throw new IllegalStateException("Invalid transition from " + current + " to " + targetStatus);
        }

        campaign.setStatus(targetStatus);
        log.info("Campaign {} status {} -> {} by user {}", id, current, targetStatus, user.userId());
        return toResponse(campaignRepository.save(campaign));
    }

    @Transactional(readOnly = true)
    public Map<String, Long> getStats(AuthenticatedUser user) {
        Map<String, Long> stats = new LinkedHashMap<>();
        UUID tenantId = user.tenantId();
        for (CampaignStatus status : CampaignStatus.values()) {
            stats.put(status.name(), tenantId == null ? 0 : campaignRepository.countByTenantIdAndStatus(tenantId, status));
        }
        stats.put("TOTAL", tenantId == null ? 0 : campaignRepository.countByTenantId(tenantId));
        return stats;
    }

    public void delete(UUID id, AuthenticatedUser user) {
        Campaign campaign = findInTenant(id, user.tenantId());
        if (campaign.getStatus() != CampaignStatus.ARCHIVED) {
            throw new IllegalStateException("Campaign must be archived before it can be permanently deleted");
        }
        campaignRepository.delete(campaign);
        log.info("Campaign {} deleted by user {}", id, user.userId());
    }

    // ── Public (anonymous) ───────────────────────────────────────────────────

    /** Only ACTIVE campaigns are visible to applicants. */
    @Transactional(readOnly = true)
    public PublicCampaignResponse getPublicBySlug(String slug) {
        Campaign c = campaignRepository.findByPublicSlugAndStatus(slug, CampaignStatus.ACTIVE)
                .orElseThrow(() -> new NoSuchElementException("Job not found"));
        return new PublicCampaignResponse(
                c.getId(), c.getTitle(), c.getDescription(),
                c.getDepartment(), c.getEmploymentType(), c.getLocationType(),
                fromJson(c.getRequiredSkillsJson(), STRING_LIST, List.of()),
                toQuestionDtos(c));
    }

    /**
     * The other open roles at the company behind a public job. Keyed by the job's own link, so
     * the job page can list them without the company's internal id ever leaving the service.
     */
    @Transactional(readOnly = true)
    public List<PublicCampaignSummary> listPublicSiblings(String slug) {
        Campaign job = campaignRepository.findByPublicSlugAndStatus(slug, CampaignStatus.ACTIVE)
                .orElseThrow(() -> new NoSuchElementException("Job not found"));
        return listPublicForTenant(job.getTenantId()).stream()
                .filter(other -> !other.id().equals(job.getId()))
                .toList();
    }

    /** A company's open roles, newest first, for its public careers page. Only published jobs appear. */
    @Transactional(readOnly = true)
    public List<PublicCampaignSummary> listPublicForTenant(UUID tenantId) {
        return campaignRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, CampaignStatus.ACTIVE).stream()
                .filter(c -> c.getPublicSlug() != null)
                .map(c -> new PublicCampaignSummary(
                        c.getId(), c.getTitle(), c.getDepartment(), c.getEmploymentType(), c.getLocationType(),
                        c.getPublicSlug(), c.getCreatedAt()))
                .toList();
    }

    // ── Internal (service-to-service) ────────────────────────────────────────

    @Transactional(readOnly = true)
    public CampaignResponse getInternal(UUID id) {
        return toResponse(campaignRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Campaign not found: " + id)));
    }

    @Transactional(readOnly = true)
    public List<CampaignResponse> listInternal(UUID tenantId, String statusFilter) {
        List<Campaign> campaigns = statusFilter == null || statusFilter.isBlank()
                ? campaignRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)
                : campaignRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, parseStatus(statusFilter));
        return campaigns.stream().map(this::toResponse).toList();
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private Campaign findInTenant(UUID id, UUID tenantId) {
        if (tenantId == null) {
            throw new NoSuchElementException("Campaign not found: " + id);
        }
        return campaignRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new NoSuchElementException("Campaign not found: " + id));
    }

    private static UUID requireTenant(AuthenticatedUser user) {
        if (user.tenantId() == null) {
            throw new IllegalStateException("Your account is not associated with a company");
        }
        return user.tenantId();
    }

    private static CampaignStatus parseStatus(String value) {
        try {
            return CampaignStatus.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown campaign status: " + value);
        }
    }

    private String newPublicSlug() {
        String slug;
        do {
            byte[] bytes = new byte[6];
            RANDOM.nextBytes(bytes);
            slug = HexFormat.of().formatHex(bytes);
        } while (campaignRepository.existsByPublicSlug(slug));
        return slug;
    }

    private CampaignResponse toResponse(Campaign c) {
        return new CampaignResponse(
                c.getId(), c.getTenantId(), c.getTitle(), c.getDescription(),
                fromJson(c.getRequiredSkillsJson(), STRING_LIST, List.of()),
                fromJson(c.getScreeningRulesJson(), JSON_OBJECT, Map.of()),
                c.getStatus().name(),
                c.getOwnerUserId(), c.getCreatedAt(), c.getUpdatedAt(),
                c.getTotalVacancies(), c.getBufferMultiplier(),
                c.getPublicSlug(), c.getDepartment(), c.getEmploymentType(), c.getLocationType(),
                c.getPipelineStages().stream()
                        .map(s -> new PipelineStageDto(s.getId(), s.getName(), s.getOrderIndex(), s.getStageType()))
                        .toList(),
                toQuestionDtos(c)
        );
    }

    private List<ScreeningQuestionDto> toQuestionDtos(Campaign c) {
        return c.getScreeningQuestions().stream()
                .map(q -> new ScreeningQuestionDto(
                        q.getId(), q.getQuestionText(), q.getQuestionType(), q.getIsRequired(),
                        fromJson(q.getOptionsJson(), JSON_OBJECT, null), q.getOrderIndex()))
                .toList();
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Value cannot be serialised to JSON", e);
        }
    }

    /** Tolerates legacy rows with malformed JSON instead of failing the whole response. */
    private <T> T fromJson(String json, TypeReference<T> type, T fallback) {
        if (json == null || json.isBlank()) {
            return fallback;
        }
        try {
            return objectMapper.readValue(json, type);
        } catch (JsonProcessingException e) {
            log.warn("Ignoring malformed JSON column value: {}", e.getOriginalMessage());
            return fallback;
        }
    }
}
