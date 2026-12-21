package com.hireblind.iam.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.hireblind.iam.config.SignInProperties;
import com.hireblind.iam.config.SignInProperties.Provider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

/**
 * Talks to outside sign-in providers (Google, LinkedIn) using the OpenID Connect
 * authorization-code flow:
 *
 * <ol>
 *   <li>the visitor is sent to the provider's own sign-in page ({@link #authorizationUrl});</li>
 *   <li>the provider sends them back with a one-time code;</li>
 *   <li>this service swaps the code for an access token, using a secret only it holds, and
 *       asks the provider who the token belongs to ({@link #exchange}).</li>
 * </ol>
 *
 * <p>The code can only be redeemed with our client secret and the exact return address we
 * registered, so what comes back was issued to this application and to nobody else. An
 * identity is accepted only if the provider says the email address is verified, because the
 * address is what links the person to their HireBlind account.
 */
@Component
public class IdentityProviderClient {

    private static final Logger log = LoggerFactory.getLogger(IdentityProviderClient.class);

    private final SignInProperties properties;
    private final String callbackBase;
    private final RestClient restClient;

    @Autowired
    public IdentityProviderClient(SignInProperties properties, @Value("${app.public-url}") String publicUrl) {
        this(properties, publicUrl, RestClient.builder().requestFactory(requestFactory()).build());
    }

    IdentityProviderClient(SignInProperties properties, String publicUrl, RestClient restClient) {
        this.properties = properties;
        this.callbackBase = publicUrl.replaceAll("/+$", "") + properties.apiPath() + "/auth/oauth/";
        this.restClient = restClient;
    }

    private static SimpleClientHttpRequestFactory requestFactory() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3_000);
        factory.setReadTimeout(5_000);
        return factory;
    }

    /** A provider as the sign-in page needs it: an id for the link, and a name for the button. */
    public record ProviderSummary(String id, String name) {}

    /** The providers that are switched on, in the order their buttons are shown. */
    public List<ProviderSummary> configuredProviders() {
        return properties.providers().entrySet().stream()
                .filter(entry -> entry.getValue().isConfigured())
                .sorted(Comparator.comparing((Map.Entry<String, Provider> entry) -> entry.getValue().order())
                        .thenComparing(Map.Entry::getKey))
                .map(entry -> new ProviderSummary(entry.getKey(), displayName(entry.getKey(), entry.getValue())))
                .toList();
    }

    public boolean isConfigured(String providerId) {
        Provider provider = properties.providers().get(providerId);
        return provider != null && provider.isConfigured();
    }

    /** Where the provider sends the visitor back to. It must be registered with the provider, exactly. */
    public String redirectUri(String providerId) {
        return callbackBase + providerId + "/callback";
    }

    /**
     * The address of the provider's sign-in page for this attempt.
     *
     * @param state a value only this browser holds; the provider returns it unchanged
     */
    public String authorizationUrl(String providerId, String state) {
        Provider provider = require(providerId);
        Map<String, String> parameters = new LinkedHashMap<>();
        parameters.put("response_type", "code");
        parameters.put("client_id", provider.clientId());
        parameters.put("redirect_uri", redirectUri(providerId));
        parameters.put("scope", provider.scope());
        parameters.put("state", state);
        parameters.putAll(provider.authorizationParams());

        String query = parameters.entrySet().stream()
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
        return provider.authorizationUri() + (provider.authorizationUri().contains("?") ? "&" : "?") + query;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    /**
     * Redeems the provider's one-time code.
     *
     * @return the person the provider signed in
     * @throws InvalidCredentialsException if the code is refused, or the email is missing or unverified
     * @throws IdentityProviderException   if the provider cannot be reached
     */
    public ExternalIdentity exchange(String providerId, String code) {
        Provider provider = require(providerId);
        String name = displayName(providerId, provider);
        String accessToken = fetchAccessToken(providerId, provider, code);
        JsonNode profile = fetchProfile(providerId, provider, accessToken);

        String subject = text(profile, "sub");
        String email = text(profile, "email");
        // Some providers send the flag as a string.
        boolean emailVerified = profile.path("email_verified").asBoolean(false);
        if (subject == null || email == null) {
            log.warn("{} returned a profile without an id or an email address", name);
            throw new InvalidCredentialsException(name + " did not share an email address");
        }
        if (!emailVerified) {
            log.info("Refused a {} sign-in whose email address is not verified", name);
            throw new UnverifiedEmailException(name + " has not verified that email address");
        }
        return new ExternalIdentity(providerId, name, subject, email, fullName(profile), text(profile, "picture"));
    }

    private String fetchAccessToken(String providerId, Provider provider, String code) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "authorization_code");
        form.add("code", code);
        form.add("redirect_uri", redirectUri(providerId));
        form.add("client_id", provider.clientId());
        form.add("client_secret", provider.clientSecret());
        try {
            JsonNode response = restClient.post()
                    .uri(provider.tokenUri())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);
            String accessToken = response == null ? null : text(response, "access_token");
            if (accessToken == null) {
                throw new InvalidCredentialsException("Sign-in could not be completed");
            }
            return accessToken;
        } catch (RestClientResponseException e) {
            // The provider names the reason (a reused code, a return address that is not registered,
            // a wrong secret). It is logged for whoever sets the provider up, never shown to the visitor.
            log.warn("{} refused the sign-in code: HTTP {} {}", providerId, e.getStatusCode().value(), reason(e));
            throw new InvalidCredentialsException("Sign-in could not be completed");
        } catch (RestClientException e) {
            log.error("{} token request failed: {}", providerId, e.getMessage());
            throw new IdentityProviderException("Sign-in with " + displayName(providerId, provider) + " is temporarily unavailable");
        }
    }

    private JsonNode fetchProfile(String providerId, Provider provider, String accessToken) {
        try {
            JsonNode profile = restClient.get()
                    .uri(provider.userInfoUri())
                    .headers(headers -> headers.setBearerAuth(accessToken))
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(JsonNode.class);
            if (profile == null) {
                throw new InvalidCredentialsException("Sign-in could not be completed");
            }
            return profile;
        } catch (RestClientResponseException e) {
            log.warn("{} refused the profile request: HTTP {}", providerId, e.getStatusCode().value());
            throw new InvalidCredentialsException("Sign-in could not be completed");
        } catch (RestClientException e) {
            log.error("{} profile request failed: {}", providerId, e.getMessage());
            throw new IdentityProviderException("Sign-in with " + displayName(providerId, provider) + " is temporarily unavailable");
        }
    }

    private Provider require(String providerId) {
        Provider provider = properties.providers().get(providerId);
        if (provider == null || !provider.isConfigured()) {
            throw new NoSuchElementException("That way of signing in is not available");
        }
        return provider;
    }

    private static String displayName(String providerId, Provider provider) {
        return provider.name() == null || provider.name().isBlank() ? providerId : provider.name();
    }

    private static String fullName(JsonNode profile) {
        String name = text(profile, "name");
        if (name != null) {
            return name;
        }
        String given = text(profile, "given_name");
        String family = text(profile, "family_name");
        String joined = ((given == null ? "" : given) + " " + (family == null ? "" : family)).trim();
        return joined.isEmpty() ? null : joined;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isTextual() && !value.asText().isBlank() ? value.asText().trim() : null;
    }

    /** The provider's short error code, e.g. {@code invalid_grant}. Never the whole response. */
    private static String reason(RestClientResponseException e) {
        try {
            JsonNode body = e.getResponseBodyAs(JsonNode.class);
            String error = body == null ? null : text(body, "error");
            return error == null ? "" : "(" + error + ")";
        } catch (RuntimeException unreadable) {
            return "";
        }
    }
}
