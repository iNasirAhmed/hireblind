package com.hireblind.campaign.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.security.Principal;
import java.util.List;
import java.util.UUID;

/**
 * Authenticates end-user access tokens and service-to-service tokens. Any other token type
 * (refresh, invitation) leaves the request unauthenticated.
 */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    public static final String ROLE_INTERNAL = "ROLE_INTERNAL";

    private static final Logger log = LoggerFactory.getLogger(JwtAuthFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtUtil jwtUtil;

    public JwtAuthFilter(JwtUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith(BEARER_PREFIX)) {
            authenticate(authHeader.substring(BEARER_PREFIX.length()), request);
        }
        filterChain.doFilter(request, response);
    }

    private void authenticate(String token, HttpServletRequest request) {
        try {
            Claims claims = jwtUtil.validateToken(token);
            String type = claims.get("type", String.class);

            Principal principal;
            String authority;
            if ("access".equals(type)) {
                String tenantClaim = claims.get("tenant_id", String.class);
                String role = claims.get("role", String.class);
                principal = new AuthenticatedUser(
                        UUID.fromString(claims.getSubject()),
                        claims.get("email", String.class),
                        role,
                        tenantClaim == null || tenantClaim.isBlank() ? null : UUID.fromString(tenantClaim));
                authority = "ROLE_" + role;
            } else if ("SERVICE".equals(type)) {
                principal = new ServicePrincipal(claims.getSubject());
                authority = ROLE_INTERNAL;
            } else {
                log.warn("Rejected token of type '{}' on {}", type, request.getRequestURI());
                return;
            }

            var authentication = new UsernamePasswordAuthenticationToken(
                    principal, null, List.of(new SimpleGrantedAuthority(authority)));
            SecurityContextHolder.getContext().setAuthentication(authentication);
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("JWT authentication failed: {}", e.getMessage());
        }
    }
}
