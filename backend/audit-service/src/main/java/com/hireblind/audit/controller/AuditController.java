package com.hireblind.audit.controller;

import com.hireblind.audit.dto.AuditEventResponse;
import com.hireblind.audit.security.AuthenticatedUser;
import com.hireblind.audit.service.AuditService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Read-only audit review for tenant administrators (ADMIN and above).
 */
@RestController
@RequestMapping("/audit")
public class AuditController {

    private final AuditService auditService;

    public AuditController(AuditService auditService) {
        this.auditService = auditService;
    }

    @GetMapping("/events")
    public List<AuditEventResponse> list(@AuthenticationPrincipal AuthenticatedUser user,
                                         @RequestParam(required = false) String entityType,
                                         @RequestParam(required = false) String entityId,
                                         @RequestParam(required = false) String actionType,
                                         @RequestParam(required = false) String actorId,
                                         @RequestParam(required = false) Integer limit) {
        return auditService.list(user.tenantId(), entityType, entityId, actionType, actorId, limit);
    }

    @GetMapping("/events/{id}")
    public AuditEventResponse getById(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return auditService.getById(id, user.tenantId());
    }
}
