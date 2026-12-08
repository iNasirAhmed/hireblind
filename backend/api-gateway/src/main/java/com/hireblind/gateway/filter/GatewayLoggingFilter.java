package com.hireblind.gateway.filter;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Assigns a correlation id to every request (or propagates a well-formed one supplied by the
 * client) and writes a single access-log line per request.
 */
@Component
public class GatewayLoggingFilter implements GlobalFilter, Ordered {

    static final String CORRELATION_ID_HEADER = "X-Correlation-ID";

    private static final Logger log = LoggerFactory.getLogger(GatewayLoggingFilter.class);
    /** Accept only short, log-safe ids from clients; anything else is replaced. */
    private static final Pattern SAFE_CORRELATION_ID = Pattern.compile("^[A-Za-z0-9-]{8,64}$");

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        long startTime = System.currentTimeMillis();
        ServerHttpRequest request = exchange.getRequest();

        String incoming = request.getHeaders().getFirst(CORRELATION_ID_HEADER);
        String correlationId = incoming != null && SAFE_CORRELATION_ID.matcher(incoming).matches()
                ? incoming
                : UUID.randomUUID().toString();

        ServerHttpRequest mutated = request.mutate()
                .headers(h -> h.set(CORRELATION_ID_HEADER, correlationId))
                .build();
        ServerWebExchange mutatedExchange = exchange.mutate().request(mutated).build();
        mutatedExchange.getResponse().getHeaders().set(CORRELATION_ID_HEADER, correlationId);

        return chain.filter(mutatedExchange).doFinally(signal -> {
            var status = mutatedExchange.getResponse().getStatusCode();
            log.info("GatewayAccessLog: method={}, path={}, status={}, correlationId={}, duration={}ms",
                    mutated.getMethod(),
                    mutated.getPath().value(),
                    status != null ? status.value() : null,
                    correlationId,
                    System.currentTimeMillis() - startTime);
        });
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
