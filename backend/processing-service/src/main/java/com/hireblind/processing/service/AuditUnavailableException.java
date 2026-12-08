package com.hireblind.processing.service;

/**
 * An audited action was refused because its audit event could not be recorded. Mapped to 503.
 */
public class AuditUnavailableException extends RuntimeException {
    public AuditUnavailableException(String message) {
        super(message);
    }
}
