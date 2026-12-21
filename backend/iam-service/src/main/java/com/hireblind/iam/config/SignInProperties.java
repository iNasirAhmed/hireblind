package com.hireblind.iam.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.Map;

/**
 * Settings for the ways of signing in other than a password: emailed codes, and accounts at
 * outside providers such as Google and LinkedIn. See {@code app.sign-in} in application.yml.
 *
 * @param apiPath   the path the API is served under on the public URL (the gateway's prefix)
 * @param providers outside providers by id; one without a client id and secret is switched off
 */
@ConfigurationProperties(prefix = "app.sign-in")
public record SignInProperties(String apiPath, Code code, Map<String, Provider> providers) {

    public SignInProperties {
        apiPath = apiPath == null ? "/api" : apiPath.replaceAll("/+$", "");
        code = code == null ? new Code(null, null, null, null) : code;
        providers = providers == null ? Map.of() : providers;
    }

    /**
     * @param ttl         how long a code can be used
     * @param maxAttempts wrong guesses allowed before the code stops working
     * @param resendAfter the shortest gap between two codes for one account
     * @param maxPerHour  the most codes one account can be sent in an hour
     */
    public record Code(Duration ttl, Integer maxAttempts, Duration resendAfter, Integer maxPerHour) {
        public Code {
            ttl = ttl == null ? Duration.ofMinutes(10) : ttl;
            maxAttempts = maxAttempts == null ? 5 : maxAttempts;
            resendAfter = resendAfter == null ? Duration.ofSeconds(30) : resendAfter;
            maxPerHour = maxPerHour == null ? 10 : maxPerHour;
        }
    }

    /**
     * One OpenID Connect provider. The three addresses come from the provider's published
     * configuration ({@code /.well-known/openid-configuration}).
     *
     * @param order               position among the buttons on the sign-in page
     * @param authorizationParams extra parameters for the provider's sign-in page
     */
    public record Provider(String name,
                           Integer order,
                           String clientId,
                           String clientSecret,
                           String authorizationUri,
                           String tokenUri,
                           String userInfoUri,
                           String scope,
                           Map<String, String> authorizationParams) {

        public Provider {
            order = order == null ? 100 : order;
            scope = scope == null || scope.isBlank() ? "openid email profile" : scope;
            authorizationParams = authorizationParams == null ? Map.of() : authorizationParams;
        }

        /** A provider is offered only once both halves of its credentials are set. */
        public boolean isConfigured() {
            return hasText(clientId) && hasText(clientSecret)
                    && hasText(authorizationUri) && hasText(tokenUri) && hasText(userInfoUri);
        }

        private static boolean hasText(String value) {
            return value != null && !value.isBlank();
        }
    }
}
