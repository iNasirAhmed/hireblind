package com.hireblind.iam.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Date;
import java.util.Map;
import java.util.UUID;

/**
 * Issues and validates HMAC-signed JWTs shared by all HireBlind services.
 *
 * <p>Every token carries a {@code type} claim. Consumers must check it, so that a refresh or
 * invitation token can never be used as an access credential.
 */
@Service
public class JwtService {

    public static final String TYPE_ACCESS = "access";
    public static final String TYPE_REFRESH = "refresh";
    public static final String TYPE_INVITATION = "invitation";
    public static final String TYPE_VERIFICATION = "verification";
    public static final String TYPE_PASSWORD_RESET = "password_reset";
    /** Claim tying a reset token to the password it was issued for. */
    public static final String CLAIM_PASSWORD_FINGERPRINT = "pwd";

    private final SecretKey signingKey;
    private final long accessTokenExpirationMs;
    private final long refreshTokenExpirationMs;
    private final Duration invitationTokenTtl;
    private Duration passwordResetTokenTtl = Duration.ofMinutes(30);

    public JwtService(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.access-token-expiration-ms}") long accessTokenExpirationMs,
            @Value("${jwt.refresh-token-expiration-ms}") long refreshTokenExpirationMs,
            @Value("${jwt.invitation-token-ttl:P7D}") Duration invitationTokenTtl) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.accessTokenExpirationMs = accessTokenExpirationMs;
        this.refreshTokenExpirationMs = refreshTokenExpirationMs;
        this.invitationTokenTtl = invitationTokenTtl;
    }

    public String generateAccessToken(UUID userId, String email, String role, UUID tenantId) {
        return buildToken(userId, email, role, tenantId, accessTokenExpirationMs, TYPE_ACCESS);
    }

    public String generateRefreshToken(UUID userId, String email, String role, UUID tenantId) {
        return buildToken(userId, email, role, tenantId, refreshTokenExpirationMs, TYPE_REFRESH);
    }

    public String generateInvitationToken(UUID userId, String email, String role, UUID tenantId) {
        return buildToken(userId, email, role, tenantId, invitationTokenTtl.toMillis(), TYPE_INVITATION);
    }

    public Duration getInvitationTokenTtl() {
        return invitationTokenTtl;
    }

    @org.springframework.beans.factory.annotation.Autowired
    void setPasswordResetTokenTtl(@Value("${jwt.password-reset-token-ttl:PT30M}") Duration ttl) {
        this.passwordResetTokenTtl = ttl;
    }

    public Duration getPasswordResetTokenTtl() {
        return passwordResetTokenTtl;
    }

    /**
     * A short-lived token that lets its holder choose a new password. It carries a fingerprint
     * of the current password hash, so it stops working as soon as the password changes.
     */
    public String generatePasswordResetToken(UUID userId, String passwordFingerprint) {
        Date now = new Date();
        return Jwts.builder()
                .subject(userId.toString())
                .claims(Map.of("type", TYPE_PASSWORD_RESET, CLAIM_PASSWORD_FINGERPRINT, passwordFingerprint))
                .issuedAt(now)
                .expiration(new Date(now.getTime() + passwordResetTokenTtl.toMillis()))
                .signWith(signingKey)
                .compact();
    }

    /**
     * Validates signature and expiry and returns the claims.
     *
     * @throws io.jsonwebtoken.JwtException if the token is invalid or expired
     */
    public Claims validateToken(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    /**
     * Validates the token and asserts its {@code type} claim.
     *
     * @throws io.jsonwebtoken.JwtException  if the token is invalid or expired
     * @throws InvalidCredentialsException   if the token is of another type
     */
    public Claims validateToken(String token, String expectedType) {
        Claims claims = validateToken(token);
        if (!expectedType.equals(claims.get("type", String.class))) {
            throw new InvalidCredentialsException("Invalid token type");
        }
        return claims;
    }

    private String buildToken(UUID userId, String email, String role, UUID tenantId, long expirationMs, String tokenType) {
        Date now = new Date();
        return Jwts.builder()
                .subject(userId.toString())
                .claims(Map.of(
                        "email", email,
                        "role", role,
                        "tenant_id", tenantId != null ? tenantId.toString() : "",
                        "type", tokenType
                ))
                .issuedAt(now)
                .expiration(new Date(now.getTime() + expirationMs))
                .signWith(signingKey)
                .compact();
    }
}
