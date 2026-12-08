package com.hireblind.audit.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.audit.dto.AuditEventRequest;
import com.hireblind.audit.dto.AuditEventResponse;
import com.hireblind.audit.entity.AuditEvent;
import com.hireblind.audit.repository.AuditEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * Append-only audit trail. Events are written by services and read by tenant administrators,
 * who only ever see their own tenant's events. Immutability is enforced by database triggers.
 */
@Service
@Transactional
public class AuditService {

    public static final int DEFAULT_LIMIT = 100;
    public static final int MAX_LIMIT = 500;

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);
    private static final TypeReference<Map<String, Object>> JSON_OBJECT = new TypeReference<>() {};

    private final AuditEventRepository repository;
    private final ObjectMapper objectMapper;

    public AuditService(AuditEventRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public AuditEventResponse create(AuditEventRequest request) {
        AuditEvent event = new AuditEvent();
        event.setTenantId(request.tenantId());
        event.setActorType(request.actorType());
        event.setActorId(request.actorId());
        event.setActionType(request.actionType());
        event.setEntityType(request.entityType());
        event.setEntityId(request.entityId());
        event.setMetadataJson(normaliseMetadata(request.metadataJson()));
        event.setCorrelationId(request.correlationId());

        event = repository.save(event);
        log.info("Recorded audit event {} {} on {}/{} for tenant {}",
                event.getId(), event.getActionType(), event.getEntityType(), event.getEntityId(), event.getTenantId());
        return toResponse(event);
    }

    @Transactional(readOnly = true)
    public List<AuditEventResponse> list(UUID tenantId, String entityType, String entityId,
                                         String actionType, String actorId, Integer limit) {
        if (tenantId == null) {
            return List.of();
        }
        int pageSize = limit == null ? DEFAULT_LIMIT : Math.max(1, Math.min(limit, MAX_LIMIT));
        return repository.search(tenantId, blankToNull(entityType), blankToNull(entityId),
                        blankToNull(actionType), blankToNull(actorId), PageRequest.of(0, pageSize))
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public AuditEventResponse getById(UUID id, UUID tenantId) {
        if (tenantId == null) {
            throw new NoSuchElementException("Audit event not found: " + id);
        }
        return repository.findByIdAndTenantId(id, tenantId)
                .map(this::toResponse)
                .orElseThrow(() -> new NoSuchElementException("Audit event not found: " + id));
    }

    /** Rejects invalid JSON up front instead of failing at the jsonb column. */
    private String normaliseMetadata(String metadataJson) {
        if (metadataJson == null || metadataJson.isBlank()) {
            return "{}";
        }
        try {
            JsonNode node = objectMapper.readTree(metadataJson);
            if (!node.isObject()) {
                throw new IllegalArgumentException("metadataJson must be a JSON object");
            }
            return objectMapper.writeValueAsString(node);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("metadataJson is not valid JSON");
        }
    }

    private AuditEventResponse toResponse(AuditEvent e) {
        Object metadata;
        try {
            metadata = objectMapper.readValue(e.getMetadataJson(), JSON_OBJECT);
        } catch (JsonProcessingException | IllegalArgumentException ex) {
            metadata = Map.of();
        }
        return new AuditEventResponse(
                e.getId(), e.getTenantId(), e.getActorType(), e.getActorId(), e.getActionType(),
                e.getEntityType(), e.getEntityId(), e.getTimestamp(),
                metadata, e.getCorrelationId());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
