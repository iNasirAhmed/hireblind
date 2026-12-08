package com.hireblind.iam.service;

/**
 * The request conflicts with existing state (e.g. duplicate email). Mapped to HTTP 409.
 */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
