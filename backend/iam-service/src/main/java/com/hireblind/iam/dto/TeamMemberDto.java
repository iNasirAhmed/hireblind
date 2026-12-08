package com.hireblind.iam.dto;

import com.hireblind.iam.entity.User;

import java.time.Instant;
import java.util.UUID;

public record TeamMemberDto(
        UUID id,
        String email,
        String fullName,
        String role,
        String status,
        Instant createdAt
) {
    public static TeamMemberDto from(User user) {
        return new TeamMemberDto(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getRole().name(),
                user.getStatus().name(),
                user.getCreatedAt()
        );
    }
}
