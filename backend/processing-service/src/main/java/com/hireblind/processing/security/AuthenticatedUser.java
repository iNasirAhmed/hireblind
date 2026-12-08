package com.hireblind.processing.security;

import java.security.Principal;
import java.util.UUID;

/**
 * An end user authenticated by an access token.
 *
 * @param tenantId the user's tenant; {@code null} only for legacy accounts, which see no data
 */
public record AuthenticatedUser(UUID userId, String email, String role, UUID tenantId) implements Principal {

    @Override
    public String getName() {
        return userId.toString();
    }

    /** OWNER and ADMIN may reveal identities, download resumes and see raw inbox content. */
    public boolean hasAdminPrivileges() {
        return "ADMIN".equals(role) || "OWNER".equals(role);
    }

    /** Stable, human-readable actor reference for audit trails and notes. */
    public String actorLabel() {
        return email != null && !email.isBlank() ? email : userId.toString();
    }
}
