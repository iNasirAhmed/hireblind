package com.hireblind.iam.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Returned to the inviting admin. Until transactional email is wired up, the admin shares
 * the invitation token (as an accept-invite link) with the invitee out of band.
 */
public record InvitationResponse(
        UUID userId,
        String email,
        String role,
        String invitationToken,
        Instant expiresAt
) {}
