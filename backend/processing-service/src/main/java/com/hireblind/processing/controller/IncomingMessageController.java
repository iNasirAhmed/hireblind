package com.hireblind.processing.controller;

import com.hireblind.processing.dto.IncomingMessageResponse;
import com.hireblind.processing.entity.IncomingMessage;
import com.hireblind.processing.repository.IncomingMessageRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.service.EmailIngestionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * The tenant's ingestion inbox. Raw sender addresses and bodies are only shown to OWNER/ADMIN.
 */
@RestController
@RequestMapping("/submissions/incoming-messages")
public class IncomingMessageController {

    private final IncomingMessageRepository incomingMessageRepository;
    private final EmailIngestionService emailIngestionService;

    public IncomingMessageController(IncomingMessageRepository incomingMessageRepository,
                                     EmailIngestionService emailIngestionService) {
        this.incomingMessageRepository = incomingMessageRepository;
        this.emailIngestionService = emailIngestionService;
    }

    @GetMapping
    @PreAuthorize("hasRole('RECRUITER')")
    public List<IncomingMessageResponse> listIncomingMessages(@AuthenticationPrincipal AuthenticatedUser user) {
        if (user.tenantId() == null) {
            return List.of();
        }
        boolean admin = user.hasAdminPrivileges();
        return incomingMessageRepository.findByTenantIdOrderByReceivedAtDesc(user.tenantId()).stream()
                .map(msg -> toResponse(msg, admin))
                .toList();
    }

    /** Triggers an immediate poll of the tenant's mailbox. */
    @PostMapping("/sync")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Map<String, String>> syncInbox(@AuthenticationPrincipal AuthenticatedUser user) {
        if (user.tenantId() == null || !Objects.equals(user.tenantId(), emailIngestionService.ingestionTenant())) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Email ingestion is not configured for your company"));
        }
        boolean ran = emailIngestionService.pollEmails();
        return ResponseEntity.ok(Map.of("message", ran
                ? "Inbox synchronised."
                : "A synchronisation is already in progress."));
    }

    private static IncomingMessageResponse toResponse(IncomingMessage msg, boolean admin) {
        return new IncomingMessageResponse(
                msg.getId(),
                msg.getSubject() != null ? msg.getSubject() : "No Subject",
                admin ? msg.getSenderEmail() : maskEmail(msg.getSenderEmail()),
                msg.getReceivedAt(),
                msg.getStatus(),
                sanitizeFilename(msg.getResumeOriginalFilename()),
                msg.getResumeFileSizeBytes(),
                admin ? msg.getRawBody() : null);
    }

    static String maskEmail(String email) {
        if (email == null || email.isBlank() || "[SCRUBBED]".equals(email)) return email;
        int at = email.indexOf('@');
        if (at < 0) return "[REDACTED]";
        String local = email.substring(0, at);
        return (local.isEmpty() ? "" : local.substring(0, 1)) + "***" + email.substring(at);
    }

    private static String sanitizeFilename(String filename) {
        return filename == null ? null : filename.replaceAll("[/\\\\\\x00-\\x1F\\x7F-\\x9F]", "_");
    }
}
