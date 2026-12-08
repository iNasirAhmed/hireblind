package com.hireblind.processing.controller;

import com.hireblind.processing.dto.AnonymizedProfileResponse;
import com.hireblind.processing.dto.ApplicationRequest;
import com.hireblind.processing.dto.CandidateNoteDto;
import com.hireblind.processing.dto.CreateNoteRequest;
import com.hireblind.processing.dto.RevealResponse;
import com.hireblind.processing.dto.ScoringResultResponse;
import com.hireblind.processing.dto.SubmissionResponse;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.service.SubmissionService;
import jakarta.validation.Valid;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/submissions")
public class SubmissionController {

    private final SubmissionService submissionService;

    public SubmissionController(SubmissionService submissionService) {
        this.submissionService = submissionService;
    }

    @GetMapping
    public List<SubmissionResponse> list(@RequestParam(required = false) UUID campaignId,
                                         @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.list(user, campaignId);
    }

    /** Public: applications from the job page. Rate limited at the gateway. */
    @PostMapping("/apply")
    public ResponseEntity<Void> apply(@Valid @RequestBody ApplicationRequest request) {
        submissionService.processApplication(request);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @GetMapping("/unassigned")
    @PreAuthorize("hasRole('ADMIN')")
    public List<SubmissionResponse> unassigned(@AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.listUnassigned(user);
    }

    @GetMapping("/stats")
    public Map<String, Object> stats(@AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getStats(user);
    }

    @GetMapping("/campaign/{campaignId}/stats")
    public Map<String, Object> campaignStats(@PathVariable UUID campaignId,
                                             @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getCampaignStats(campaignId, user);
    }

    @GetMapping("/{id}")
    public SubmissionResponse getById(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getById(id, user);
    }

    @GetMapping("/{id}/profile")
    public AnonymizedProfileResponse getProfile(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getProfile(id, user);
    }

    @GetMapping("/{id}/score")
    public ScoringResultResponse getScore(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getScore(id, user);
    }

    @PostMapping("/{id}/reveal")
    @PreAuthorize("hasRole('ADMIN')")
    public RevealResponse reveal(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.reveal(id, user);
    }

    @GetMapping("/{id}/resume")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Resource> downloadResume(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.downloadResume(id, user)
                .map(download -> ResponseEntity.ok()
                        .headers(download.headers())
                        .contentType(download.mediaType())
                        .body(download.resource()))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @GetMapping("/{id}/notes")
    @PreAuthorize("hasRole('RECRUITER')")
    public List<CandidateNoteDto> getNotes(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getNotes(id, user);
    }

    @PostMapping("/{id}/notes")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<CandidateNoteDto> addNote(@PathVariable UUID id,
                                                    @Valid @RequestBody CreateNoteRequest request,
                                                    @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(submissionService.addNote(id, request.content(), user));
    }
}
