package com.hireblind.processing.security;

import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class JwtUtilTest {

    private final JwtUtil jwtUtil = new JwtUtil("test-only-hmac-secret-key-that-is-at-least-256-bits-long");

    @Test
    void serviceTokenIsTypedAsServiceWithInternalRole() {
        Claims claims = jwtUtil.validateToken(jwtUtil.generateServiceToken());

        assertEquals("SERVICE", claims.get("type", String.class));
        assertEquals("INTERNAL", claims.get("role", String.class));
        assertEquals("processing-service", claims.getSubject());
    }
}
