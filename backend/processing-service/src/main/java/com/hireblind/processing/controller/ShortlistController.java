package com.hireblind.processing.controller;

import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.service.ShortlistService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Shortlist actions. RECRUITER and above, except promotion which is ADMIN and above.
 */
@RestController
@RequestMapping("/submissions")
public class ShortlistController {

    public record RejectRequest(@Size(max = 2000, message = "Reason must be at most 2000 characters") String reason,
                                /** Also email the candidate a short note that they were not selected. */
                                Boolean notifyCandidate) {}

    private final ShortlistService shortlistService;

    public ShortlistController(ShortlistService shortlistService) {
        this.shortlistService = shortlistService;
    }

    @PostMapping("/campaigns/{id}/shortlist/generate")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Void> generateShortlist(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        shortlistService.processCampaignShortlist(id, user);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/shortlist/approve-buffer")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Void> approveBufferCandidate(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        shortlistService.approveBufferCandidate(id, user);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/shortlist/reject")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Void> rejectCandidate(@PathVariable UUID id,
                                                @Valid @RequestBody RejectRequest request,
                                                @AuthenticationPrincipal AuthenticatedUser user) {
        shortlistService.rejectCandidate(id, request.reason(), Boolean.TRUE.equals(request.notifyCandidate()), user);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/promote")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> promoteToPrimary(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        shortlistService.promoteToPrimary(id, user);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/shortlist")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Void> shortlistSingleCandidate(@PathVariable UUID id,
                                                         @RequestParam UUID campaignId,
                                                         @AuthenticationPrincipal AuthenticatedUser user) {
        shortlistService.shortlistSingleCandidate(id, campaignId, user);
        return ResponseEntity.noContent().build();
    }
}
