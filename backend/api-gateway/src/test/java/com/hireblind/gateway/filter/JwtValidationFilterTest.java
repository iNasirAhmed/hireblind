package com.hireblind.gateway.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;

class JwtValidationFilterTest {

    private static final String SECRET = "test-secret-key-that-is-at-least-256-bits-long-for-hmac";

    private JwtValidationFilter filter;
    private AtomicBoolean chainCalled;
    private GatewayFilterChain chain;

    @BeforeEach
    void setUp() {
        filter = new JwtValidationFilter(SECRET, new GatewayErrorWriter(new ObjectMapper()));
        chainCalled = new AtomicBoolean(false);
        chain = exchange -> {
            chainCalled.set(true);
            return Mono.empty();
        };
    }

    @Test
    void acceptsAccessToken() {
        MockServerWebExchange exchange = exchangeWithToken("/api/campaigns", token("access"));
        filter.filter(exchange, chain).block();
        assertThat(chainCalled).isTrue();
    }

    @Test
    void rejectsServiceTokenFromOutside() {
        MockServerWebExchange exchange = exchangeWithToken("/api/audit/events", token("SERVICE"));
        filter.filter(exchange, chain).block();
        assertThat(chainCalled).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsRefreshTokenAsBearer() {
        MockServerWebExchange exchange = exchangeWithToken("/api/campaigns", token("refresh"));
        filter.filter(exchange, chain).block();
        assertThat(chainCalled).isFalse();
    }

    @Test
    void rejectsMissingToken() {
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/submissions"));
        filter.filter(exchange, chain).block();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void allowsPublicEndpointsWithoutToken() {
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.post("/api/auth/login"));
        filter.filter(exchange, chain).block();
        assertThat(chainCalled).isTrue();
    }

    @Test
    void signInWithoutAPasswordNeedsNoToken() {
        for (MockServerHttpRequest request : java.util.List.of(
                MockServerHttpRequest.get("/api/auth/providers").build(),
                MockServerHttpRequest.post("/api/auth/email-code").build(),
                MockServerHttpRequest.post("/api/auth/email-code/verify").build(),
                MockServerHttpRequest.get("/api/auth/oauth/google/start").build(),
                MockServerHttpRequest.get("/api/auth/oauth/linkedin/callback?code=c&state=s").build(),
                MockServerHttpRequest.post("/api/auth/oauth/complete").build())) {
            MockServerWebExchange exchange = MockServerWebExchange.from(request);
            filter.filter(exchange, chain).block();
            assertThat(exchange.getResponse().getStatusCode()).as(request.getPath().value()).isNull();
        }
    }

    @Test
    void doesNotTreatAuthMeAsPublic() {
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/auth/me"));
        filter.filter(exchange, chain).block();
        assertThat(chainCalled).isFalse();
    }

    @Test
    void onlyHealthActuatorIsPublic() {
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/actuator/gateway/routes"));
        filter.filter(exchange, chain).block();
        assertThat(chainCalled).isFalse();
    }

    private MockServerWebExchange exchangeWithToken(String path, String token) {
        return MockServerWebExchange.from(MockServerHttpRequest.get(path).header("Authorization", "Bearer " + token));
    }

    private String token(String type) {
        return Jwts.builder()
                .subject("user-1")
                .claim("type", type)
                .claim("role", "ADMIN")
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();
    }
}
