package com.hireblind.processing.controller;

import com.hireblind.processing.dto.FeedbackListResponse;
import com.hireblind.processing.dto.FeedbackRequest;
import com.hireblind.processing.dto.InterviewFeedbackDto;
import com.hireblind.processing.dto.MoveStageRequest;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.service.HiringService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Interviews and outcomes for candidates who are on the shortlist. */
@RestController
@RequestMapping("/submissions")
public class HiringController {

    private final HiringService hiringService;

    public HiringController(HiringService hiringService) {
        this.hiringService = hiringService;
    }

    @PutMapping("/{id}/interview-stage")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Void> moveToStage(@PathVariable UUID id,
                                            @RequestBody MoveStageRequest request,
                                            @AuthenticationPrincipal AuthenticatedUser user) {
        hiringService.moveToStage(id, request.stageId(), user);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/hire")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> hire(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        hiringService.hire(id, user);
        return ResponseEntity.noContent().build();
    }

    /** Every role may read feedback; what an interviewer sees is limited in the service. */
    @GetMapping("/{id}/feedback")
    public FeedbackListResponse listFeedback(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        return hiringService.listFeedback(id, user);
    }

    /** Every role may give feedback, interviewers included: it is what they are there for. */
    @PutMapping("/{id}/feedback")
    public InterviewFeedbackDto saveFeedback(@PathVariable UUID id,
                                             @Valid @RequestBody FeedbackRequest request,
                                             @AuthenticationPrincipal AuthenticatedUser user) {
        return hiringService.saveFeedback(id, request, user);
    }
}
