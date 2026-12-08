package com.hireblind.iam.controller;

import com.hireblind.iam.dto.UpdateProfileRequest;
import com.hireblind.iam.dto.UserResponse;
import com.hireblind.iam.security.AuthenticatedUser;
import com.hireblind.iam.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/users")
public class UserController {

    private final AuthService authService;

    public UserController(AuthService authService) {
        this.authService = authService;
    }

    @PutMapping("/me")
    public UserResponse updateProfile(@AuthenticationPrincipal AuthenticatedUser user,
                                      @Valid @RequestBody UpdateProfileRequest request) {
        return authService.updateProfile(user.userId(), request.fullName());
    }
}
