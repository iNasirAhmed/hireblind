package com.hireblind.audit.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/**
 * An audit event written by another service.
 *
 * @param tenantId     tenant the event belongs to; {@code null} for platform-level events,
 *                     which are not visible to any tenant
 * @param metadataJson optional JSON object with event-specific details
 */
public record AuditEventRequest(
        UUID tenantId,
        @NotBlank @Size(max = 50) String actorType,
        @NotBlank @Size(max = 255) String actorId,
        @NotBlank @Size(max = 100) String actionType,
        @NotBlank @Size(max = 100) String entityType,
        @NotBlank @Size(max = 255) String entityId,
        @Size(max = 65536) String metadataJson,
        @Size(max = 255) String correlationId
) {}
