package com.hireblind.iam.service;

/**
 * Who an outside provider says the visitor is. An instance only exists once the provider has
 * confirmed that the person controls the email address.
 *
 * @param provider     our id for the provider, e.g. {@code google}
 * @param providerName the provider's name as shown to people, e.g. {@code Google}
 * @param subject      the provider's own id for the account
 */
public record ExternalIdentity(String provider, String providerName, String subject,
                               String email, String name, String picture) {
}
