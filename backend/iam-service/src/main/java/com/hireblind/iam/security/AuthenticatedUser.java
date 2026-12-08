package com.hireblind.iam.security;

import java.security.Principal;
import java.util.UUID;

/**
 * The authenticated caller, built from a validated access token.
 *
 * @param userId   subject of the token
 * @param email    email claim
 * @param role     role name without the {@code ROLE_} prefix
 * @param tenantId tenant the user belongs to, or {@code null} for legacy users without one
 */
public record AuthenticatedUser(UUID userId, String email, String role, UUID tenantId) implements Principal {

    @Override
    public String getName() {
        return userId.toString();
    }
}
