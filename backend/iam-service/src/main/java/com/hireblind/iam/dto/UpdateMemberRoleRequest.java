package com.hireblind.iam.dto;

import com.hireblind.iam.entity.Role;
import jakarta.validation.constraints.NotNull;

public record UpdateMemberRoleRequest(
        @NotNull(message = "Role is required")
        Role role
) {}
