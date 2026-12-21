package com.hireblind.iam.service;

import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    private static final String SECRET = "test-only-hmac-secret-key-that-is-at-least-256-bits-long";

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private Mailer mailer;

    private JwtService jwtService;
    private PasswordResetService service;
    private User user;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET, 60_000, 60_000, Duration.ofDays(7));
        service = new PasswordResetService(userRepository, passwordEncoder, jwtService, mailer, "https://app.example/");
        user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("maya@example.com");
        user.setPasswordHash("old-hash");
        user.setStatus(UserStatus.ACTIVE);
    }

    /** Requests a reset and returns the token from the emailed link. */
    private String requestAndReadToken() {
        when(userRepository.findByEmailIgnoreCase("maya@example.com")).thenReturn(Optional.of(user));
        service.requestReset("Maya@Example.com");
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mailer).send(eq("maya@example.com"), anyString(), body.capture());
        String marker = "https://app.example/reset-password?token=";
        assertThat(body.getValue()).contains(marker);
        String rest = body.getValue().substring(body.getValue().indexOf(marker) + marker.length());
        return URLDecoder.decode(rest.substring(0, rest.indexOf('\n')), StandardCharsets.UTF_8);
    }

    @Test
    void theEmailedLinkSetsANewPasswordOnce() {
        String token = requestAndReadToken();
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("a-new-password")).thenReturn("new-hash");

        service.resetPassword(token, "a-new-password");
        assertThat(user.getPasswordHash()).isEqualTo("new-hash");

        // The password has changed, so the same link no longer matches it.
        assertThrows(InvalidCredentialsException.class, () -> service.resetPassword(token, "another-password"));
        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
    }

    @Test
    void anUnknownAddressGetsNoEmailAndNoError() {
        when(userRepository.findByEmailIgnoreCase("nobody@example.com")).thenReturn(Optional.empty());
        service.requestReset("nobody@example.com");
        verify(mailer, never()).send(any(), any(), any());
    }

    @Test
    void aRemovedMemberCannotResetTheirPassword() {
        user.setStatus(UserStatus.DISABLED);
        when(userRepository.findByEmailIgnoreCase("maya@example.com")).thenReturn(Optional.of(user));
        service.requestReset("maya@example.com");
        verify(mailer, never()).send(any(), any(), any());
    }

    @Test
    void otherKindsOfTokenAreRefused() {
        String invitation = jwtService.generateInvitationToken(user.getId(), user.getEmail(), "RECRUITER", UUID.randomUUID());
        assertThrows(InvalidCredentialsException.class, () -> service.resetPassword(invitation, "a-new-password"));
        assertThrows(InvalidCredentialsException.class, () -> service.resetPassword("not-a-token", "a-new-password"));
        verify(passwordEncoder, never()).encode(anyString());
    }
}
