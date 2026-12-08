package com.hireblind.iam.controller;

import com.hireblind.iam.dto.InvitationRequest;
import com.hireblind.iam.dto.InvitationResponse;
import com.hireblind.iam.dto.TeamMemberDto;
import com.hireblind.iam.security.AuthenticatedUser;
import com.hireblind.iam.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/iam")
public class TeamController {

    private final TeamService teamService;

    public TeamController(TeamService teamService) {
        this.teamService = teamService;
    }

    /** ADMIN and above (OWNER inherits ADMIN through the role hierarchy). */
    @PostMapping("/invitations")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<InvitationResponse> inviteMember(@Valid @RequestBody InvitationRequest request,
                                                           @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(teamService.inviteMember(user, request));
    }

    @GetMapping("/team")
    public List<TeamMemberDto> getTeamMembers(@AuthenticationPrincipal AuthenticatedUser user) {
        return teamService.getTeamMembers(user.tenantId());
    }
}
