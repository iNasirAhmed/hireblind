package com.hireblind.iam.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import io.jsonwebtoken.Claims;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private JwtService jwtService;
    private UUID testUserId;

    @BeforeEach
    void setUp() {
        String secret = "test-only-hmac-secret-key-that-is-at-least-256-bits-long";
        jwtService = new JwtService(secret, 3600000, 86400000, java.time.Duration.ofDays(7));
        testUserId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Generate access token returns valid JWT")
    void generateAccessToken() {
        String token = jwtService.generateAccessToken(testUserId, "test@hireblind.com", "ADMIN", UUID.randomUUID());
        assertNotNull(token);

        Claims claims = jwtService.validateToken(token);
        assertEquals(testUserId.toString(), claims.getSubject());
        assertEquals("test@hireblind.com", claims.get("email"));
        assertEquals("ADMIN", claims.get("role"));
        assertEquals("access", claims.get("type"));
    }

    @Test
    @DisplayName("Generate refresh token returns valid long-lived JWT")
    void generateRefreshToken() {
        String token = jwtService.generateRefreshToken(testUserId, "test@hireblind.com", "ADMIN", UUID.randomUUID());
        assertNotNull(token);

        Claims claims = jwtService.validateToken(token);
        assertEquals("refresh", claims.get("type"));
    }

    @Test
    @DisplayName("Invalid token throws exception")
    void invalidTokenThrows() {
        assertThrows(Exception.class, () ->
                jwtService.validateToken("invalid.token.here")
        );
    }

    @Test
    @DisplayName("Typed validation rejects a token of another type")
    void typedValidationRejectsWrongType() {
        String refresh = jwtService.generateRefreshToken(testUserId, "test@hireblind.com", "ADMIN", null);
        assertThrows(InvalidCredentialsException.class,
                () -> jwtService.validateToken(refresh, JwtService.TYPE_ACCESS));
        assertEquals(testUserId.toString(),
                jwtService.validateToken(refresh, JwtService.TYPE_REFRESH).getSubject());
    }

    @Test
    @DisplayName("An identity token carries the provider's answer and is only an identity token")
    void identityTokenRoundTrip() {
        ExternalIdentity identity = new ExternalIdentity("google", "Google", "108", "maya@example.com", "Maya Rao", null);
        String token = jwtService.generateIdentityToken(identity);

        assertEquals(identity, jwtService.parseIdentityToken(token));
        // It must never pass for a session, nor a session token for an identity.
        assertEquals("external_identity", jwtService.validateToken(token).get("type"));
        assertThrows(InvalidCredentialsException.class, () -> jwtService.validateToken(token, JwtService.TYPE_ACCESS));
        String access = jwtService.generateAccessToken(testUserId, "maya@example.com", "OWNER", UUID.randomUUID());
        assertThrows(InvalidCredentialsException.class, () -> jwtService.parseIdentityToken(access));
    }
}
