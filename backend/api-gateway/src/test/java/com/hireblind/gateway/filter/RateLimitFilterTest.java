package com.hireblind.gateway.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitFilterTest {

    private final GatewayFilterChain chain = exchange -> Mono.empty();

    @Test
    void blocksRequestsOverTheLimitWithinAWindow() {
        RateLimitFilter filter = new RateLimitFilter(2, 1, new GatewayErrorWriter(new ObjectMapper()),
                Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC));

        assertThat(statusOf(filter, "10.0.0.1")).isNull();
        assertThat(statusOf(filter, "10.0.0.1")).isNull();
        assertThat(statusOf(filter, "10.0.0.1")).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        // A different client is unaffected.
        assertThat(statusOf(filter, "10.0.0.2")).isNull();
    }

    @Test
    void ignoresAuthenticatedRoutes() {
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.GET, "/api/campaigns")).isFalse();
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.POST, "/api/auth/login")).isTrue();
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.POST, "/api/submissions/apply")).isTrue();
    }

    @Test
    void limitsEveryWayOfSigningInWithoutAPassword() {
        // Asking for a code sends email, and checking one is a guess at six digits.
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.POST, "/api/auth/email-code")).isTrue();
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.POST, "/api/auth/email-code/verify")).isTrue();
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.POST, "/api/auth/oauth/complete")).isTrue();
        // The redirects to and from a provider are ordinary page loads.
        assertThat(RateLimitFilter.isRateLimited(org.springframework.http.HttpMethod.GET, "/api/auth/oauth/google/start")).isFalse();
    }

    private HttpStatus statusOf(RateLimitFilter filter, String ip) {
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.post("/api/auth/login")
                .remoteAddress(new InetSocketAddress(ip, 40000)));
        filter.filter(exchange, chain).block();
        return (HttpStatus) exchange.getResponse().getStatusCode();
    }
}
