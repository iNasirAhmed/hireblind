package com.hireblind.iam.controller;

import com.hireblind.iam.dto.InvitationRequest;
import com.hireblind.iam.dto.InvitationResponse;
import com.hireblind.iam.dto.TeamMemberDto;
import com.hireblind.iam.dto.UpdateMemberRoleRequest;
import com.hireblind.iam.security.AuthenticatedUser;
import com.hireblind.iam.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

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

    /** Withdraws an invitation that has not been accepted. ADMIN and above. */
    @DeleteMapping("/invitations/{memberId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> cancelInvitation(@PathVariable UUID memberId,
                                                 @AuthenticationPrincipal AuthenticatedUser user) {
        teamService.cancelInvitation(user, memberId);
        return ResponseEntity.noContent().build();
    }

    /** Changes a member's role. ADMIN and above. */
    @PatchMapping("/team/{memberId}")
    @PreAuthorize("hasRole('ADMIN')")
    public TeamMemberDto changeRole(@PathVariable UUID memberId,
                                    @Valid @RequestBody UpdateMemberRoleRequest request,
                                    @AuthenticationPrincipal AuthenticatedUser user) {
        return teamService.changeRole(user, memberId, request.role());
    }

    /** Removes a member from the workspace. ADMIN and above. */
    @DeleteMapping("/team/{memberId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> removeMember(@PathVariable UUID memberId,
                                             @AuthenticationPrincipal AuthenticatedUser user) {
        teamService.removeMember(user, memberId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/team")
    public List<TeamMemberDto> getTeamMembers(@AuthenticationPrincipal AuthenticatedUser user) {
        return teamService.getTeamMembers(user.tenantId());
    }
}
