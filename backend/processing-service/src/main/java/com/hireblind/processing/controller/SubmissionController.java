package com.hireblind.processing.controller;

import com.hireblind.processing.dto.AnonymizedProfileResponse;
import com.hireblind.processing.dto.AnswerResponse;
import com.hireblind.processing.dto.PageResponse;
import com.hireblind.processing.dto.ApplicationRequest;
import com.hireblind.processing.dto.CandidateNoteDto;
import com.hireblind.processing.dto.CreateNoteRequest;
import com.hireblind.processing.dto.RevealResponse;
import com.hireblind.processing.dto.ScoringResultResponse;
import com.hireblind.processing.dto.SubmissionResponse;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.service.ApplicationScoringService;
import com.hireblind.processing.service.CandidateErasureService;
import com.hireblind.processing.service.SubmissionService;
import jakarta.validation.Valid;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/submissions")
public class SubmissionController {

    private final SubmissionService submissionService;
    private final CandidateErasureService erasureService;
    private final ApplicationScoringService scoringService;

    public SubmissionController(SubmissionService submissionService,
                                CandidateErasureService erasureService,
                                ApplicationScoringService scoringService) {
        this.submissionService = submissionService;
        this.erasureService = erasureService;
        this.scoringService = scoringService;
    }

    @GetMapping
    public List<SubmissionResponse> list(@RequestParam(required = false) UUID campaignId,
                                         @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.list(user, campaignId);
    }

    /** One page of candidates, filtered and sorted on the server. */
    @GetMapping("/search")
    public PageResponse<SubmissionResponse> search(@RequestParam(required = false) String q,
                                                   @RequestParam(required = false) UUID campaignId,
                                                   @RequestParam(defaultValue = "false") boolean unmatched,
                                                   @RequestParam(required = false) String stage,
                                                   @RequestParam(required = false) String sort,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "25") int size,
                                                   @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.search(user, q, campaignId, unmatched, stage, sort, page, size);
    }

    /** Public: an application with a link to the resume. Rate limited at the gateway. */
    @PostMapping(value = "/apply", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> apply(@Valid @RequestBody ApplicationRequest request) {
        submissionService.processApplication(request);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    /**
     * Public: an application with the resume uploaded as a file. The form fields travel as a
     * JSON part named "application" and the file as a part named "resume".
     */
    @PostMapping(value = "/apply", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Void> applyWithResume(@Valid @RequestPart("application") ApplicationRequest request,
                                                @RequestPart(value = "resume", required = false) MultipartFile resume) throws java.io.IOException {
        SubmissionService.ResumeUpload upload = resume == null || resume.isEmpty() ? null
                : new SubmissionService.ResumeUpload(resume.getBytes(), resume.getOriginalFilename(), resume.getContentType());
        submissionService.processApplication(request, upload);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    /** Queues every scored candidate of a job to be scored again against the job as it is now. */
    @PostMapping("/campaigns/{campaignId}/rescore")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Integer> rescore(@PathVariable UUID campaignId, @AuthenticationPrincipal AuthenticatedUser user) {
        return Map.of("queued", scoringService.requestRescore(campaignId, user));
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

    /** Permanently removes everything held about one candidate. */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> erase(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        erasureService.erase(id, user);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/answers")
    public List<AnswerResponse> getAnswers(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return submissionService.getAnswers(id, user);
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
