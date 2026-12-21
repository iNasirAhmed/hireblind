package com.hireblind.iam.service;

/**
 * An outside provider signed the person in but has not verified their email address, so the
 * address cannot be used to find their HireBlind account. Mapped to HTTP 401 like any other
 * failed sign-in; it has its own type so the sign-in page can say what went wrong.
 */
public class UnverifiedEmailException extends InvalidCredentialsException {
    public UnverifiedEmailException(String message) {
        super(message);
    }
}
