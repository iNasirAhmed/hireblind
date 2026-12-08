package com.hireblind.iam.entity;

/**
 * Roles available in the HireBlind platform.
 *
 * <p>Declared from most to least privileged; the ordinal order is relied upon when checking
 * which roles a user may grant. Keep it in sync with the Spring Security role hierarchy.
 */
public enum Role {
    OWNER,
    ADMIN,
    RECRUITER,
    INTERVIEWER
}
