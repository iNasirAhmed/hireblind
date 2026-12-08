package com.hireblind.iam.service;

/**
 * An external identity provider is unavailable or not configured. Mapped to HTTP 503.
 */
public class IdentityProviderException extends RuntimeException {
    public IdentityProviderException(String message) {
        super(message);
    }
}
