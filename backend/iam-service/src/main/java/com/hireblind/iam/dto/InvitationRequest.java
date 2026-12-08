package com.hireblind.iam.dto;

import com.hireblind.iam.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record InvitationRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Invalid email format")
        @Size(max = 255, message = "Email must be at most 255 characters")
        String email,

        @Size(max = 255, message = "Full name must be at most 255 characters")
        String fullName,

        @NotNull(message = "Role is required")
        Role role
) {}
