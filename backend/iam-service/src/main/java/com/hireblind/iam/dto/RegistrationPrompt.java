package com.hireblind.iam.dto;

/**
 * Returned (HTTP 428) when the provider has confirmed who the person is but they have no
 * HireBlind account yet: the client asks for a company name and completes the sign-in again.
 *
 * @param provider the provider's name as shown to people, e.g. {@code Google}
 */
public record RegistrationPrompt(
        boolean requiresRegistration,
        String email,
        String name,
        String provider
) implements SignInResult {}
