package com.hireblind.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Set;

/**
 * Validates JWT access tokens at the gateway perimeter.
 *
 * <p>Only end-user {@code access} tokens are accepted from the outside world. Refresh,
 * invitation and service-to-service tokens are rejected here so they can never be replayed
 * against public routes. Downstream services re-validate every token (defence in depth).
 */
@Component
public class JwtValidationFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(JwtValidationFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";
    private static final String ACCESS_TOKEN_TYPE = "access";

    /** Auth endpoints that are reachable without a token. Anything else under /api/auth requires one. */
    private static final Set<String> PUBLIC_AUTH_PATHS = Set.of(
            "/api/auth/login",
            "/api/auth/refresh",
            "/api/auth/register",
            "/api/auth/accept-invite",
            "/api/auth/verify",
            "/api/auth/forgot-password",
            "/api/auth/reset-password",
            "/api/auth/providers",
            "/api/auth/email-code",
            "/api/auth/email-code/verify"
    );

    private final SecretKey signingKey;
    private final GatewayErrorWriter errorWriter;

    public JwtValidationFilter(@Value("${jwt.secret}") String secret, GatewayErrorWriter errorWriter) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.errorWriter = errorWriter;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getPath().value();

        if (HttpMethod.OPTIONS.equals(request.getMethod()) || isPublic(request.getMethod(), path)) {
            return chain.filter(exchange);
        }

        String authHeader = request.getHeaders().getFirst("Authorization");
        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            log.debug("Missing bearer token for path: {}", path);
            return errorWriter.write(exchange, HttpStatus.UNAUTHORIZED, "Missing or invalid authorization token");
        }

        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(authHeader.substring(BEARER_PREFIX.length()))
                    .getPayload();

            if (!ACCESS_TOKEN_TYPE.equals(claims.get("type", String.class))) {
                log.warn("Rejected non-access token at gateway for path: {}", path);
                return errorWriter.write(exchange, HttpStatus.UNAUTHORIZED, "Invalid token type");
            }
            return chain.filter(exchange);
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("JWT validation failed at gateway for path {}: {}", path, e.getMessage());
            return errorWriter.write(exchange, HttpStatus.UNAUTHORIZED, "Invalid or expired token");
        }
    }

    static boolean isPublic(HttpMethod method, String path) {
        if (PUBLIC_AUTH_PATHS.contains(path)) {
            return true;
        }
        // Signing in through an outside provider: the redirects to and from it, and the call
        // that collects the session. The visitor has no token yet at any of these steps.
        if (path.startsWith("/api/auth/oauth/")) {
            return true;
        }
        // Job pages, a company's list of open roles, and the company name that heads it.
        if (HttpMethod.GET.equals(method)
                && (path.startsWith("/api/campaigns/public/") || path.startsWith("/api/tenants/public/"))) {
            return true;
        }
        if (HttpMethod.POST.equals(method) && path.equals("/api/submissions/apply")) {
            return true;
        }
        return path.equals("/actuator/health") || path.startsWith("/actuator/health/");
    }

    @Override
    public int getOrder() {
        // After correlation-id logging and rate limiting.
        return Ordered.HIGHEST_PRECEDENCE + 2;
    }
}
