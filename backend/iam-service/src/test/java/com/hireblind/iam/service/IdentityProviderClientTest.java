package com.hireblind.iam.service;

import com.hireblind.iam.config.SignInProperties;
import com.hireblind.iam.config.SignInProperties.Provider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.NoSuchElementException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class IdentityProviderClientTest {

    private static final String TOKEN_URI = "https://idp.example/token";
    private static final String USER_INFO_URI = "https://idp.example/userinfo";

    private MockRestServiceServer idp;
    private IdentityProviderClient client;

    @BeforeEach
    void setUp() {
        Map<String, Provider> providers = new LinkedHashMap<>();
        providers.put("linkedin", provider("LinkedIn", 2, "li-client", "li-secret"));
        providers.put("google", provider("Google", 1, "g-client", "g-secret"));
        providers.put("unset", provider("Unset", 3, "", ""));
        SignInProperties properties = new SignInProperties("/api", null, providers);

        RestClient.Builder builder = RestClient.builder();
        idp = MockRestServiceServer.bindTo(builder).build();
        client = new IdentityProviderClient(properties, "https://app.example/", builder.build());
    }

    private static Provider provider(String name, int order, String clientId, String clientSecret) {
        return new Provider(name, order, clientId, clientSecret, "https://idp.example/authorize",
                TOKEN_URI, USER_INFO_URI, "openid email profile", Map.of("prompt", "select_account"));
    }

    @Test
    void onlyProvidersWithCredentialsAreOfferedInTheirOrder() {
        assertThat(client.configuredProviders())
                .extracting(IdentityProviderClient.ProviderSummary::id)
                .containsExactly("google", "linkedin");
        assertThat(client.isConfigured("unset")).isFalse();
        assertThat(client.isConfigured("nobody")).isFalse();
    }

    @Test
    void theSignInAddressCarriesOurClientTheReturnAddressAndTheState() {
        URI url = URI.create(client.authorizationUrl("google", "state-123"));

        assertThat(url.getHost()).isEqualTo("idp.example");
        Map<String, String> query = new LinkedHashMap<>();
        for (String pair : url.getRawQuery().split("&")) {
            String[] parts = pair.split("=", 2);
            query.put(parts[0], URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
        }
        assertThat(query)
                .containsEntry("response_type", "code")
                .containsEntry("client_id", "g-client")
                .containsEntry("redirect_uri", "https://app.example/api/auth/oauth/google/callback")
                .containsEntry("scope", "openid email profile")
                .containsEntry("state", "state-123")
                .containsEntry("prompt", "select_account");
        // The secret stays on the server.
        assertThat(url.toString()).doesNotContain("g-secret");
    }

    @Test
    void aSwitchedOffProviderCannotBeUsed() {
        assertThrows(NoSuchElementException.class, () -> client.authorizationUrl("unset", "s"));
        assertThrows(NoSuchElementException.class, () -> client.exchange("nobody", "code"));
    }

    @Test
    void theCodeIsRedeemedWithOurSecretAndTheProfileBecomesAnIdentity() {
        idp.expect(requestTo(TOKEN_URI))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().formDataContains(Map.of(
                        "grant_type", "authorization_code",
                        "code", "one-time-code",
                        "redirect_uri", "https://app.example/api/auth/oauth/google/callback",
                        "client_id", "g-client",
                        "client_secret", "g-secret")))
                .andRespond(withSuccess("{\"access_token\":\"at-1\",\"token_type\":\"Bearer\"}", MediaType.APPLICATION_JSON));
        idp.expect(requestTo(USER_INFO_URI))
                .andExpect(header("Authorization", "Bearer at-1"))
                .andRespond(withSuccess("""
                        {"sub":"108","email":"Maya@Example.com","email_verified":true,
                         "name":"Maya Rao","picture":"https://img.example/m.png"}""", MediaType.APPLICATION_JSON));

        ExternalIdentity identity = client.exchange("google", "one-time-code");

        idp.verify();
        assertThat(identity).isEqualTo(new ExternalIdentity(
                "google", "Google", "108", "Maya@Example.com", "Maya Rao", "https://img.example/m.png"));
    }

    @Test
    void aVerifiedFlagSentAsTextIsAccepted() {
        respondWithProfile("{\"sub\":\"7\",\"email\":\"a@example.com\",\"email_verified\":\"true\",\"given_name\":\"Ada\",\"family_name\":\"Lee\"}");

        ExternalIdentity identity = client.exchange("linkedin", "code");

        assertThat(identity.name()).isEqualTo("Ada Lee");
        assertThat(identity.providerName()).isEqualTo("LinkedIn");
    }

    @Test
    void anUnverifiedEmailIsRefused() {
        respondWithProfile("{\"sub\":\"7\",\"email\":\"a@example.com\",\"email_verified\":false}");
        assertThrows(UnverifiedEmailException.class, () -> client.exchange("google", "code"));
    }

    @Test
    void aProfileThatDoesNotSayTheEmailIsVerifiedIsRefused() {
        respondWithProfile("{\"sub\":\"7\",\"email\":\"a@example.com\"}");
        assertThrows(UnverifiedEmailException.class, () -> client.exchange("google", "code"));
    }

    @Test
    void aProfileWithoutAnEmailIsRefused() {
        respondWithProfile("{\"sub\":\"7\",\"email_verified\":true}");
        InvalidCredentialsException refused =
                assertThrows(InvalidCredentialsException.class, () -> client.exchange("google", "code"));
        assertThat(refused).isNotInstanceOf(UnverifiedEmailException.class);
    }

    @Test
    void aCodeTheProviderRejectsIsAFailedSignIn() {
        idp.expect(requestTo(TOKEN_URI))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"invalid_grant\"}"));

        assertThrows(InvalidCredentialsException.class, () -> client.exchange("google", "used-code"));
        idp.verify();
    }

    @Test
    void aProviderThatIsDownIsReportedAsUnavailable() {
        idp.expect(requestTo(TOKEN_URI)).andRespond(request -> {
            throw new java.io.IOException("connection refused");
        });

        assertThrows(IdentityProviderException.class, () -> client.exchange("google", "code"));
    }

    private void respondWithProfile(String json) {
        idp.expect(requestTo(TOKEN_URI))
                .andRespond(withSuccess("{\"access_token\":\"at-1\"}", MediaType.APPLICATION_JSON));
        idp.expect(requestTo(USER_INFO_URI)).andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
    }
}
