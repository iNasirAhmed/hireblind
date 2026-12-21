package com.hireblind.gateway.filter;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.cloud.gateway.support.ipresolver.XForwardedRemoteAddressResolver;
import org.springframework.core.Ordered;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Fixed-window, per-client rate limiting for unauthenticated, abuse-prone endpoints
 * (credential login, registration, public job applications).
 *
 * <p>State is held in memory, which is correct for a single gateway instance. When the
 * gateway is scaled horizontally this should move to the Redis-backed
 * {@code RequestRateLimiter} so limits are shared between replicas.
 */
@Component
public class RateLimitFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);
    private static final long WINDOW_MS = 60_000;

    private final int limitPerMinute;
    private final XForwardedRemoteAddressResolver remoteAddressResolver;
    private final GatewayErrorWriter errorWriter;
    private final Clock clock;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    @Autowired
    public RateLimitFilter(@Value("${hireblind.rate-limit.public-requests-per-minute:20}") int limitPerMinute,
                           @Value("${hireblind.rate-limit.trusted-proxies:1}") int trustedProxies,
                           GatewayErrorWriter errorWriter) {
        this(limitPerMinute, trustedProxies, errorWriter, Clock.systemUTC());
    }

    RateLimitFilter(int limitPerMinute, int trustedProxies, GatewayErrorWriter errorWriter, Clock clock) {
        this.limitPerMinute = limitPerMinute;
        // Only trust as many X-Forwarded-For hops as there are proxies in front of us,
        // so clients cannot spoof their address by injecting the header themselves.
        this.remoteAddressResolver = XForwardedRemoteAddressResolver.maxTrustedIndex(Math.max(trustedProxies, 1));
        this.errorWriter = errorWriter;
        this.clock = clock;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        if (!isRateLimited(request.getMethod(), request.getPath().value())) {
            return chain.filter(exchange);
        }

        String key = clientKey(exchange) + "|" + request.getPath().value();
        long now = clock.millis();
        Window window = windows.compute(key, (k, existing) ->
                existing == null || now - existing.startedAt >= WINDOW_MS ? new Window(now) : existing);

        if (window.count.incrementAndGet() > limitPerMinute) {
            log.warn("Rate limit exceeded for {} on {}", clientKey(exchange), request.getPath().value());
            exchange.getResponse().getHeaders().set("Retry-After",
                    String.valueOf(Math.max(1, (WINDOW_MS - (now - window.startedAt)) / 1000)));
            return errorWriter.write(exchange, HttpStatus.TOO_MANY_REQUESTS, "Too many requests, please retry later");
        }
        return chain.filter(exchange);
    }

    static boolean isRateLimited(HttpMethod method, String path) {
        if (!HttpMethod.POST.equals(method)) {
            return false;
        }
        return path.equals("/api/auth/login")
                || path.equals("/api/auth/register")
                || path.equals("/api/auth/email-code")
                || path.equals("/api/auth/email-code/verify")
                || path.equals("/api/auth/oauth/complete")
                || path.equals("/api/auth/accept-invite")
                || path.equals("/api/auth/forgot-password")
                || path.equals("/api/auth/reset-password")
                || path.equals("/api/submissions/apply");
    }

    private String clientKey(ServerWebExchange exchange) {
        InetSocketAddress address = remoteAddressResolver.resolve(exchange);
        if (address == null) {
            return "unknown";
        }
        return address.getAddress() != null ? address.getAddress().getHostAddress() : address.getHostString();
    }

    /** Drops expired windows so the map cannot grow without bound. */
    @Scheduled(fixedDelay = WINDOW_MS)
    void evictExpiredWindows() {
        long now = clock.millis();
        windows.entrySet().removeIf(e -> now - e.getValue().startedAt >= WINDOW_MS);
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 1;
    }

    private static final class Window {
        private final long startedAt;
        private final AtomicInteger count = new AtomicInteger();

        private Window(long startedAt) {
            this.startedAt = startedAt;
        }
    }
}
