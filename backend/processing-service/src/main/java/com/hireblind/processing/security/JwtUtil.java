package com.hireblind.processing.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

/**
 * Validates user tokens and mints short-lived SERVICE tokens for calls to other services'
 * {@code /internal} APIs.
 */
@Component
public class JwtUtil {

    static final String SERVICE_NAME = "processing-service";
    private static final long SERVICE_TOKEN_TTL_MS = 60_000;

    private final SecretKey signingKey;

    public JwtUtil(@Value("${jwt.secret}") String secret) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public Claims validateToken(String token) throws JwtException {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    /**
     * A SERVICE token is only honoured on other services' {@code /internal/**} routes and is
     * rejected by the gateway, so it can never act as an end user.
     */
    public String generateServiceToken() {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .subject(SERVICE_NAME)
                .claim("role", "INTERNAL")
                .claim("type", "SERVICE")
                .issuedAt(new Date(now))
                .expiration(new Date(now + SERVICE_TOKEN_TTL_MS))
                .signWith(signingKey)
                .compact();
    }
}
