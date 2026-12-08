package com.hireblind.iam.dto;

import com.hireblind.iam.entity.User;

import java.util.UUID;

/**
 * User profile response (no sensitive data).
 */
public record UserResponse(
        UUID id,
        String email,
        String fullName,
        String role,
        UUID tenantId,
        String companyName
) {
    /** Must be called while the user's tenant is loaded (inside a transaction or fetch-joined). */
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getRole().name(),
                user.getTenant() != null ? user.getTenant().getId() : null,
                user.getTenant() != null ? user.getTenant().getCompanyName() : null
        );
    }
}
