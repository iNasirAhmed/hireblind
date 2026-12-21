package com.hireblind.iam.controller;

import com.hireblind.iam.dto.AcceptInvitationRequest;
import com.hireblind.iam.dto.ForgotPasswordRequest;
import com.hireblind.iam.dto.ResetPasswordRequest;
import com.hireblind.iam.dto.GoogleAuthRequest;
import com.hireblind.iam.dto.GoogleAuthResult;
import com.hireblind.iam.dto.GoogleRegistrationPrompt;
import com.hireblind.iam.dto.LoginRequest;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.dto.RefreshRequest;
import com.hireblind.iam.dto.RegistrationRequest;
import com.hireblind.iam.dto.RegistrationResponse;
import com.hireblind.iam.dto.UserResponse;
import com.hireblind.iam.security.AuthenticatedUser;
import com.hireblind.iam.service.AuthService;
import com.hireblind.iam.service.GoogleAuthService;
import com.hireblind.iam.service.PasswordResetService;
import com.hireblind.iam.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Authentication endpoints: password and Google sign-in, token refresh, registration,
 * invitation acceptance and the current-user profile.
 */
@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;
    private final GoogleAuthService googleAuthService;
    private final TeamService teamService;
    private final PasswordResetService passwordResetService;

    public AuthController(AuthService authService, GoogleAuthService googleAuthService, TeamService teamService,
                          PasswordResetService passwordResetService) {
        this.authService = authService;
        this.googleAuthService = googleAuthService;
        this.teamService = teamService;
        this.passwordResetService = passwordResetService;
    }

    /** Always answers the same way, whether or not the address has an account. */
    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        passwordResetService.requestReset(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.resetPassword(request.token(), request.password());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/refresh")
    public LoginResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request.refreshToken());
    }

    @PostMapping("/google")
    public ResponseEntity<GoogleAuthResult> googleAuth(@Valid @RequestBody GoogleAuthRequest request) {
        GoogleAuthResult result = googleAuthService.authenticateWithGoogle(request);
        if (result instanceof GoogleRegistrationPrompt) {
            // New user: the client must collect a company name and call again.
            return ResponseEntity.status(HttpStatus.PRECONDITION_REQUIRED).body(result);
        }
        return ResponseEntity.ok(result);
    }

    @PostMapping("/register")
    public ResponseEntity<RegistrationResponse> register(@Valid @RequestBody RegistrationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/accept-invite")
    public ResponseEntity<Void> acceptInvite(@Valid @RequestBody AcceptInvitationRequest request) {
        teamService.acceptInvitation(request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verify")
    public ResponseEntity<Void> verify(@RequestParam("token") String token) {
        authService.verifyEmail(token);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal AuthenticatedUser user) {
        return authService.getCurrentUser(user.userId());
    }
}
