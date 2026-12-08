package com.hireblind.campaign.security;

import java.security.Principal;

/**
 * Another HireBlind service, authenticated by a SERVICE token. Granted only {@code ROLE_INTERNAL},
 * which is accepted exclusively on {@code /internal/**} routes.
 */
public record ServicePrincipal(String serviceName) implements Principal {

    @Override
    public String getName() {
        return serviceName;
    }
}
