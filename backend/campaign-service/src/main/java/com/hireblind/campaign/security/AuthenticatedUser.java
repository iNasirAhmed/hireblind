package com.hireblind.campaign.security;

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
}
