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
import java.util.HashMap;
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
    /** Carries who an outside provider signed in, between the provider's reply and our own sign-in. */
    public static final String TYPE_EXTERNAL_IDENTITY = "external_identity";
    /** Long enough to type a company name on the way to a new workspace; no longer. */
    public static final Duration EXTERNAL_IDENTITY_TTL = Duration.ofMinutes(15);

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
     * A short-lived record that an outside provider has signed this person in. It is not a
     * session: it can only be traded for one, or for a new workspace, by the sign-in endpoint.
     */
    public String generateIdentityToken(ExternalIdentity identity) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("type", TYPE_EXTERNAL_IDENTITY);
        claims.put("provider", identity.provider());
        claims.put("provider_name", identity.providerName());
        claims.put("email", identity.email());
        if (identity.name() != null) {
            claims.put("name", identity.name());
        }
        if (identity.picture() != null) {
            claims.put("picture", identity.picture());
        }
        Date now = new Date();
        return Jwts.builder()
                .subject(identity.subject())
                .claims(claims)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + EXTERNAL_IDENTITY_TTL.toMillis()))
                .signWith(signingKey)
                .compact();
    }

    /**
     * @throws io.jsonwebtoken.JwtException if the token is invalid or expired
     * @throws InvalidCredentialsException  if the token is of another type
     */
    public ExternalIdentity parseIdentityToken(String token) {
        Claims claims = validateToken(token, TYPE_EXTERNAL_IDENTITY);
        return new ExternalIdentity(
                claims.get("provider", String.class),
                claims.get("provider_name", String.class),
                claims.getSubject(),
                claims.get("email", String.class),
                claims.get("name", String.class),
                claims.get("picture", String.class));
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
