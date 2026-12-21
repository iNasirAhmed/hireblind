package com.hireblind.iam.service;

import com.hireblind.iam.dto.AcceptInvitationRequest;
import com.hireblind.iam.dto.InvitationRequest;
import com.hireblind.iam.dto.InvitationResponse;
import com.hireblind.iam.entity.Role;
import com.hireblind.iam.entity.Tenant;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.UserRepository;
import com.hireblind.iam.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TeamServiceTest {

    private static final String SECRET = "test-only-hmac-secret-key-that-is-at-least-256-bits-long";

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private Mailer mailer;

    private JwtService jwtService;
    private TeamService teamService;
    private User admin;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET, 60_000, 60_000, Duration.ofDays(7));
        teamService = new TeamService(userRepository, passwordEncoder, jwtService, mailer, "https://app.example");

        Tenant tenant = new Tenant();
        tenant.setId(UUID.randomUUID());
        admin = new User();
        admin.setId(UUID.randomUUID());
        admin.setRole(Role.ADMIN);
        admin.setFullName("Ada Admin");
        tenant.setCompanyName("Acme");
        admin.setTenant(tenant);
        lenient().when(passwordEncoder.encode(anyString())).thenReturn("hash");
    }

    @Test
    void inviteIssuesAnInvitationTokenScopedToTheInvitersTenant() {
        when(userRepository.findById(admin.getId())).thenReturn(Optional.of(admin));
        when(userRepository.findByEmailIgnoreCase("new@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });

        InvitationResponse response = teamService.inviteMember(principal(admin),
                new InvitationRequest("New@Example.com", "New Person", Role.RECRUITER));

        var claims = jwtService.validateToken(response.invitationToken(), JwtService.TYPE_INVITATION);
        assertThat(claims.get("tenant_id", String.class)).isEqualTo(admin.getTenant().getId().toString());
        assertThat(response.email()).isEqualTo("new@example.com");

        // The same link is emailed, pointing at the web app rather than at this service.
        org.mockito.ArgumentCaptor<String> body = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(mailer).send(org.mockito.ArgumentMatchers.eq("new@example.com"), anyString(), body.capture());
        assertThat(body.getValue()).contains("https://app.example/accept-invite?token=").contains("Acme").contains("a recruiter");
    }

    @Test
    void cannotInviteOwnerOrHigherRoleThanOwn() {
        assertThrows(AccessDeniedException.class, () -> TeamService.assertMayGrant(Role.ADMIN, Role.OWNER));
        assertThrows(AccessDeniedException.class, () -> TeamService.assertMayGrant(Role.RECRUITER, Role.ADMIN));
        TeamService.assertMayGrant(Role.OWNER, Role.ADMIN);
        TeamService.assertMayGrant(Role.ADMIN, Role.INTERVIEWER);
    }

    @Test
    void cannotHijackAnExistingAccountFromAnotherTenant() {
        User other = new User();
        other.setStatus(UserStatus.ACTIVE);
        when(userRepository.findById(admin.getId())).thenReturn(Optional.of(admin));
        when(userRepository.findByEmailIgnoreCase("taken@example.com")).thenReturn(Optional.of(other));

        assertThrows(ConflictException.class, () -> teamService.inviteMember(principal(admin),
                new InvitationRequest("taken@example.com", null, Role.RECRUITER)));
    }

    @Test
    void cancellingAPendingInvitationDeletesTheAccountSoItsTokenStopsWorking() {
        User invitee = member(admin.getTenant(), UserStatus.INVITED);
        String token = jwtService.generateInvitationToken(invitee.getId(), invitee.getEmail(), "RECRUITER", admin.getTenant().getId());
        when(userRepository.findById(invitee.getId())).thenReturn(Optional.of(invitee));

        teamService.cancelInvitation(principal(admin), invitee.getId());
        verify(userRepository).delete(invitee);

        // Once the row is gone, the link that was sent no longer lets anyone in.
        when(userRepository.findById(invitee.getId())).thenReturn(Optional.empty());
        assertThrows(InvalidCredentialsException.class,
                () -> teamService.acceptInvitation(new AcceptInvitationRequest(token, "a-strong-password")));
    }

    @Test
    void cannotCancelSomeoneWhoHasAlreadyJoined() {
        User active = member(admin.getTenant(), UserStatus.ACTIVE);
        when(userRepository.findById(active.getId())).thenReturn(Optional.of(active));

        assertThrows(ConflictException.class, () -> teamService.cancelInvitation(principal(admin), active.getId()));
        verify(userRepository, never()).delete(any(User.class));
    }

    @Test
    void anInvitationInAnotherTenantIsReportedAsNotFound() {
        Tenant otherTenant = new Tenant();
        otherTenant.setId(UUID.randomUUID());
        User elsewhere = member(otherTenant, UserStatus.INVITED);
        when(userRepository.findById(elsewhere.getId())).thenReturn(Optional.of(elsewhere));

        assertThrows(NoSuchElementException.class, () -> teamService.cancelInvitation(principal(admin), elsewhere.getId()));
        verify(userRepository, never()).delete(any(User.class));
    }

    @Test
    void anAdminCanChangeARecruitersRoleButNotGrantOwner() {
        User recruiter = member(admin.getTenant(), UserStatus.ACTIVE);
        recruiter.setRole(Role.RECRUITER);
        when(userRepository.findById(recruiter.getId())).thenReturn(Optional.of(recruiter));

        teamService.changeRole(principal(admin), recruiter.getId(), Role.INTERVIEWER);
        assertThat(recruiter.getRole()).isEqualTo(Role.INTERVIEWER);

        assertThrows(AccessDeniedException.class, () -> teamService.changeRole(principal(admin), recruiter.getId(), Role.OWNER));
        assertThat(recruiter.getRole()).isEqualTo(Role.INTERVIEWER);
    }

    @Test
    void nobodyCanChangeTheOwnerOrThemselves() {
        User owner = member(admin.getTenant(), UserStatus.ACTIVE);
        owner.setRole(Role.OWNER);
        when(userRepository.findById(owner.getId())).thenReturn(Optional.of(owner));
        admin.setStatus(UserStatus.ACTIVE);
        when(userRepository.findById(admin.getId())).thenReturn(Optional.of(admin));

        assertThrows(AccessDeniedException.class, () -> teamService.changeRole(principal(admin), owner.getId(), Role.RECRUITER));
        assertThrows(AccessDeniedException.class, () -> teamService.removeMember(principal(admin), owner.getId()));
        assertThrows(AccessDeniedException.class, () -> teamService.removeMember(principal(admin), admin.getId()));
        assertThrows(AccessDeniedException.class, () -> teamService.changeRole(principal(admin), admin.getId(), Role.RECRUITER));
    }

    @Test
    void removingAMemberDisablesTheirAccountAndHidesThemFromTheTeam() {
        User recruiter = member(admin.getTenant(), UserStatus.ACTIVE);
        recruiter.setRole(Role.RECRUITER);
        when(userRepository.findById(recruiter.getId())).thenReturn(Optional.of(recruiter));

        teamService.removeMember(principal(admin), recruiter.getId());

        assertThat(recruiter.getStatus()).isEqualTo(UserStatus.DISABLED);
        assertThat(recruiter.canSignIn()).isFalse();
        when(userRepository.findByTenantIdOrderByCreatedAtAsc(admin.getTenant().getId())).thenReturn(java.util.List.of(recruiter));
        assertThat(teamService.getTeamMembers(admin.getTenant().getId())).isEmpty();
    }

    @Test
    void aMemberOfAnotherTenantCannotBeManaged() {
        Tenant otherTenant = new Tenant();
        otherTenant.setId(UUID.randomUUID());
        User elsewhere = member(otherTenant, UserStatus.ACTIVE);
        elsewhere.setRole(Role.RECRUITER);
        when(userRepository.findById(elsewhere.getId())).thenReturn(Optional.of(elsewhere));

        assertThrows(NoSuchElementException.class, () -> teamService.removeMember(principal(admin), elsewhere.getId()));
        assertThrows(NoSuchElementException.class, () -> teamService.changeRole(principal(admin), elsewhere.getId(), Role.ADMIN));
        assertThat(elsewhere.getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    private static User member(Tenant tenant, UserStatus status) {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("member@example.com");
        user.setTenant(tenant);
        user.setStatus(status);
        return user;
    }

    @Test
    void acceptingAnInvitationIsSingleUse() {
        User invitee = new User();
        invitee.setId(UUID.randomUUID());
        invitee.setEmail("new@example.com");
        invitee.setStatus(UserStatus.INVITED);
        String token = jwtService.generateInvitationToken(invitee.getId(), invitee.getEmail(), "RECRUITER", null);
        when(userRepository.findById(invitee.getId())).thenReturn(Optional.of(invitee));

        teamService.acceptInvitation(new AcceptInvitationRequest(token, "a-strong-password"));
        assertThat(invitee.getStatus()).isEqualTo(UserStatus.ACTIVE);

        assertThrows(InvalidCredentialsException.class,
                () -> teamService.acceptInvitation(new AcceptInvitationRequest(token, "another-password")));
    }

    @Test
    void accessTokenCannotBeUsedToAcceptAnInvitation() {
        String access = jwtService.generateAccessToken(UUID.randomUUID(), "x@example.com", "RECRUITER", null);
        assertThrows(InvalidCredentialsException.class,
                () -> teamService.acceptInvitation(new AcceptInvitationRequest(access, "a-strong-password")));
    }

    private static AuthenticatedUser principal(User user) {
        return new AuthenticatedUser(user.getId(), "admin@example.com", user.getRole().name(), user.getTenant().getId());
    }
}
