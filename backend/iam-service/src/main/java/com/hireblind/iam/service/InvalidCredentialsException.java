package com.hireblind.iam.service;

/**
 * Authentication failed (bad password, bad or wrong-type token, disabled account).
 * Mapped to HTTP 401. Messages are safe to return to clients.
 */
public class InvalidCredentialsException extends RuntimeException {
    public InvalidCredentialsException(String message) {
        super(message);
    }
}
