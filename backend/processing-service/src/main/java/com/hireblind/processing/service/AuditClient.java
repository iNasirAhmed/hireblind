package com.hireblind.processing.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.processing.security.JwtUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Writes events to audit-service's internal API.
 *
 * <p>Two modes: {@link #record} is best-effort and never fails the caller, while
 * {@link #recordOrFail} is for privacy-sensitive actions (identity reveal, resume download)
 * that must not happen without an audit trail.
 */
@Component
public class AuditClient {

    public static final String ACTOR_USER = "USER";
    public static final String ACTOR_SYSTEM = "SYSTEM";

    private static final Logger log = LoggerFactory.getLogger(AuditClient.class);

    private final RestTemplate restTemplate;
    private final JwtUtil jwtUtil;
    private final ObjectMapper objectMapper;
    private final String auditServiceUrl;

    public AuditClient(RestTemplate restTemplate,
                       JwtUtil jwtUtil,
                       ObjectMapper objectMapper,
                       @Value("${audit.service.url}") String auditServiceUrl) {
        this.restTemplate = restTemplate;
        this.jwtUtil = jwtUtil;
        this.objectMapper = objectMapper;
        this.auditServiceUrl = auditServiceUrl;
    }

    public record Event(UUID tenantId, String actorType, String actorId, String actionType,
                        String entityType, String entityId, Map<String, Object> metadata) {

        public static Event byUser(UUID tenantId, String actorId, String actionType, String entityType, UUID entityId) {
            return new Event(tenantId, ACTOR_USER, actorId, actionType, entityType, entityId.toString(), Map.of());
        }

        public static Event bySystem(UUID tenantId, String actionType, String entityType, UUID entityId) {
            return new Event(tenantId, ACTOR_SYSTEM, "processing-service", actionType, entityType, entityId.toString(), Map.of());
        }

        public Event withMetadata(Map<String, Object> value) {
            return new Event(tenantId, actorType, actorId, actionType, entityType, entityId, value);
        }
    }

    /** Best effort: failures are logged and swallowed. */
    public void record(Event event) {
        try {
            send(event);
        } catch (RuntimeException e) {
            log.error("Failed to record audit event {} for {}/{}: {}",
                    event.actionType(), event.entityType(), event.entityId(), e.getMessage());
        }
    }

    /**
     * @throws AuditUnavailableException if the event could not be recorded; the caller must
     *                                   then abort the audited action
     */
    public void recordOrFail(Event event) {
        try {
            send(event);
        } catch (RuntimeException e) {
            log.error("Refusing audited action {}: audit-service unavailable: {}", event.actionType(), e.getMessage());
            throw new AuditUnavailableException("The action could not be audited and was not performed. Please retry.");
        }
    }

    private void send(Event event) {
        Map<String, Object> body = new HashMap<>();
        body.put("tenantId", event.tenantId());
        body.put("actorType", event.actorType());
        body.put("actorId", event.actorId());
        body.put("actionType", event.actionType());
        body.put("entityType", event.entityType());
        body.put("entityId", event.entityId());
        body.put("metadataJson", toJson(event.metadata()));
        String correlationId = MDC.get("correlationId");
        if (correlationId != null) {
            body.put("correlationId", correlationId);
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(jwtUtil.generateServiceToken());

        try {
            restTemplate.postForEntity(auditServiceUrl + "/internal/audit/events", new HttpEntity<>(body, headers), Void.class);
        } catch (RestClientException e) {
            throw new IllegalStateException("audit-service call failed: " + e.getMessage(), e);
        }
        log.debug("Audit event {} recorded for {}/{}", event.actionType(), event.entityType(), event.entityId());
    }

    private String toJson(Map<String, Object> metadata) {
        if (metadata == null || metadata.isEmpty()) {
            return "{}";
        }
        try {
            return objectMapper.writeValueAsString(metadata);
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }
}
