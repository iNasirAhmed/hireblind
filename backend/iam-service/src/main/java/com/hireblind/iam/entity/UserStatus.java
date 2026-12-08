package com.hireblind.iam.entity;

/**
 * Lifecycle state of a user account.
 */
public enum UserStatus {
    /** Self-registered owner whose email address has not been verified yet. */
    UNVERIFIED,
    /** Invited by a tenant admin; becomes ACTIVE once the invitation is accepted. */
    INVITED,
    ACTIVE,
    DISABLED
}
