package com.hireblind.iam.service;

import com.hireblind.iam.dto.AcceptInvitationRequest;
import com.hireblind.iam.dto.InvitationRequest;
import com.hireblind.iam.dto.InvitationResponse;
import com.hireblind.iam.dto.TeamMemberDto;
import com.hireblind.iam.entity.Role;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.UserRepository;
import com.hireblind.iam.security.AuthenticatedUser;
import io.jsonwebtoken.Claims;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * Team membership within a tenant: invitations and the member directory.
 */
@Service
@Transactional
public class TeamService {

    private static final Logger log = LoggerFactory.getLogger(TeamService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final Mailer mailer;
    private final String publicUrl;

    public TeamService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService,
                       Mailer mailer, @Value("${app.public-url}") String publicUrl) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.mailer = mailer;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    /**
     * Invites a member into the inviter's tenant and returns a single-use invitation token.
     * Re-inviting a pending member of the same tenant re-issues the token, and inviting a
     * removed member brings them back. The invitation is also emailed when email is configured.
     */
    public InvitationResponse inviteMember(AuthenticatedUser inviterPrincipal, InvitationRequest request) {
        User inviter = userRepository.findById(inviterPrincipal.userId())
                .orElseThrow(() -> new NoSuchElementException("User not found"));
        if (inviter.getTenant() == null) {
            throw new IllegalStateException("Only members of a company can invite others");
        }
        assertMayGrant(inviter.getRole(), request.role());

        String email = AccountProvisioningService.normalizeEmail(request.email());
        User invitee = userRepository.findByEmailIgnoreCase(email)
                .map(existing -> reinvitable(existing, inviter))
                .orElseGet(User::new);

        invitee.setEmail(email);
        invitee.setFullName(request.fullName() != null && !request.fullName().isBlank() ? request.fullName().trim() : email);
        invitee.setRole(request.role());
        // Unusable until the invitation is accepted and a real password is chosen.
        invitee.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        invitee.setTenant(inviter.getTenant());
        invitee.setInvitedBy(inviter);
        invitee.setStatus(UserStatus.INVITED);
        invitee = userRepository.save(invitee);

        String token = jwtService.generateInvitationToken(
                invitee.getId(), invitee.getEmail(), invitee.getRole().name(), inviter.getTenant().getId());
        log.info("User {} invited user {} as {} into tenant {}",
                inviter.getId(), invitee.getId(), invitee.getRole(), inviter.getTenant().getId());

        String company = inviter.getTenant().getCompanyName();
        String link = publicUrl + "/accept-invite?token=" + java.net.URLEncoder.encode(token, java.nio.charset.StandardCharsets.UTF_8);
        mailer.send(invitee.getEmail(), "You are invited to join " + company + " on HireBlind",
                "Hello,\n\n"
                        + inviter.getFullName() + " has invited you to join " + company + " on HireBlind as "
                        + roleName(invitee.getRole()) + ".\n\n"
                        + "To accept and choose your password, open this link:\n\n"
                        + link + "\n\n"
                        + "The link works once and expires in " + jwtService.getInvitationTokenTtl().toDays() + " days.\n\n"
                        + "HireBlind");

        return new InvitationResponse(
                invitee.getId(),
                invitee.getEmail(),
                invitee.getRole().name(),
                token,
                Instant.now().plus(jwtService.getInvitationTokenTtl()));
    }

    public void acceptInvitation(AcceptInvitationRequest request) {
        Claims claims = jwtService.validateToken(request.token(), JwtService.TYPE_INVITATION);

        User user = userRepository.findById(UUID.fromString(claims.getSubject()))
                .orElseThrow(() -> new InvalidCredentialsException("Invitation is no longer valid"));

        // Single use, and invalidated if the invitation was re-issued to another address.
        if (user.getStatus() != UserStatus.INVITED
                || !user.getEmail().equalsIgnoreCase(claims.get("email", String.class))) {
            throw new InvalidCredentialsException("Invitation is no longer valid");
        }

        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(UserStatus.ACTIVE);
        log.info("User {} accepted their invitation", user.getId());
    }

    /**
     * Withdraws an invitation that has not been accepted yet. The pending account is deleted,
     * so the invitation token stops working and the address can be invited again later.
     *
     * A member of another tenant is reported as not found, the same as one that does not exist.
     * Someone who has already joined cannot be removed this way.
     */
    public void cancelInvitation(AuthenticatedUser admin, UUID memberId) {
        User invitee = userRepository.findById(memberId)
                .filter(user -> user.getTenant() != null && user.getTenant().getId().equals(admin.tenantId()))
                .orElseThrow(() -> new NoSuchElementException("Invitation not found"));
        if (invitee.getStatus() != UserStatus.INVITED) {
            throw new ConflictException("This person has already joined, so there is no invitation to cancel");
        }
        userRepository.delete(invitee);
        log.info("User {} cancelled the invitation of user {} in tenant {}", admin.userId(), memberId, admin.tenantId());
    }

    /**
     * Changes what a member is allowed to do. Nobody can change their own role, touch the owner,
     * manage someone above them, or grant a role above their own.
     */
    public TeamMemberDto changeRole(AuthenticatedUser admin, UUID memberId, Role newRole) {
        User member = manageable(admin, memberId, "change your own role");
        assertMayGrant(Role.valueOf(admin.role()), newRole);
        member.setRole(newRole);
        log.info("User {} changed the role of user {} to {} in tenant {}", admin.userId(), memberId, newRole, admin.tenantId());
        return TeamMemberDto.from(member);
    }

    /**
     * Removes a member from the workspace. The account is disabled rather than deleted, so what
     * they did (notes, feedback, audit entries) keeps its author. They can be invited again.
     */
    public void removeMember(AuthenticatedUser admin, UUID memberId) {
        User member = manageable(admin, memberId, "remove yourself");
        member.setStatus(UserStatus.DISABLED);
        log.info("User {} removed user {} from tenant {}", admin.userId(), memberId, admin.tenantId());
    }

    /** People who have left are not listed. */
    @Transactional(readOnly = true)
    public List<TeamMemberDto> getTeamMembers(UUID tenantId) {
        if (tenantId == null) {
            return List.of();
        }
        return userRepository.findByTenantIdOrderByCreatedAtAsc(tenantId).stream()
                .filter(user -> user.getStatus() != UserStatus.DISABLED)
                .map(TeamMemberDto::from)
                .toList();
    }

    /** The member, if the caller may manage them; someone in another tenant is "not found". */
    private User manageable(AuthenticatedUser admin, UUID memberId, String selfAction) {
        User member = userRepository.findById(memberId)
                .filter(user -> user.getTenant() != null && user.getTenant().getId().equals(admin.tenantId()))
                .filter(user -> user.getStatus() != UserStatus.DISABLED)
                .orElseThrow(() -> new NoSuchElementException("Member not found"));
        if (member.getId().equals(admin.userId())) {
            throw new AccessDeniedException("You cannot " + selfAction);
        }
        if (member.getRole() == Role.OWNER) {
            throw new AccessDeniedException("The owner of the workspace cannot be changed or removed");
        }
        if (member.getRole().ordinal() < Role.valueOf(admin.role()).ordinal()) {
            throw new AccessDeniedException("You cannot manage a member with a higher role than your own");
        }
        return member;
    }

    private static String roleName(Role role) {
        String name = role.name().toLowerCase(java.util.Locale.ROOT);
        return ("aeiou".indexOf(name.charAt(0)) >= 0 ? "an " : "a ") + name;
    }

    /** Nobody can create another OWNER, and nobody can grant a role above their own. */
    static void assertMayGrant(Role inviterRole, Role requestedRole) {
        if (requestedRole == Role.OWNER || requestedRole.ordinal() < inviterRole.ordinal()) {
            throw new AccessDeniedException("You cannot invite a member with role " + requestedRole);
        }
    }

    private static User reinvitable(User existing, User inviter) {
        // Someone still pending, or someone who was removed, can be invited (again) by their own company.
        boolean pendingInSameTenant = (existing.getStatus() == UserStatus.INVITED || existing.getStatus() == UserStatus.DISABLED)
                && existing.getTenant() != null
                && existing.getTenant().getId().equals(inviter.getTenant().getId());
        if (!pendingInSameTenant) {
            throw new ConflictException("A user with this email already exists");
        }
        return existing;
    }
}
