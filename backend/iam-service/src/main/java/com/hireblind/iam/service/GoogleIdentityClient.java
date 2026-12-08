package com.hireblind.iam.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.hireblind.iam.dto.GoogleUserInfo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Resolves a Google OAuth2 access token to a verified identity.
 *
 * <p>An access token proves nothing about <em>which</em> application it was issued to, so the
 * token's audience is checked against our OAuth client id first. Otherwise a token minted for
 * any third-party app the user has signed into could be replayed here to take over the account.
 */
@Component
public class GoogleIdentityClient {

    private static final Logger log = LoggerFactory.getLogger(GoogleIdentityClient.class);
    private static final String TOKEN_INFO_URL = "https://oauth2.googleapis.com/tokeninfo";
    private static final String USER_INFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";

    private final String clientId;
    private final RestClient restClient;

    public GoogleIdentityClient(@Value("${google.client-id:}") String clientId) {
        this.clientId = clientId;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(3_000);
        requestFactory.setReadTimeout(5_000);
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /**
     * @return the verified Google profile
     * @throws IdentityProviderException   if Google sign-in is not configured or Google is unreachable
     * @throws InvalidCredentialsException if the token is invalid, issued to another client, or the email is unverified
     */
    public GoogleUserInfo resolve(String accessToken) {
        if (clientId == null || clientId.isBlank()) {
            throw new IdentityProviderException("Google sign-in is not configured");
        }

        TokenInfo tokenInfo = fetchTokenInfo(accessToken);
        if (!clientId.equals(tokenInfo.audience()) && !clientId.equals(tokenInfo.authorizedParty())) {
            log.warn("Rejected Google token issued to a different OAuth client");
            throw new InvalidCredentialsException("Google token was not issued for this application");
        }

        GoogleUserInfo userInfo = fetchUserInfo(accessToken);
        if (userInfo == null || userInfo.email() == null || !Boolean.TRUE.equals(userInfo.emailVerified())) {
            throw new InvalidCredentialsException("Google account email is missing or not verified");
        }
        return userInfo;
    }

    private TokenInfo fetchTokenInfo(String accessToken) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("access_token", accessToken);
        try {
            TokenInfo info = restClient.post()
                    .uri(TOKEN_INFO_URL)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(TokenInfo.class);
            if (info == null) {
                throw new InvalidCredentialsException("Invalid Google token");
            }
            return info;
        } catch (RestClientResponseException e) {
            throw new InvalidCredentialsException("Invalid or expired Google token");
        } catch (RestClientException e) {
            log.error("Google tokeninfo call failed: {}", e.getMessage());
            throw new IdentityProviderException("Google sign-in is temporarily unavailable");
        }
    }

    private GoogleUserInfo fetchUserInfo(String accessToken) {
        try {
            return restClient.get()
                    .uri(USER_INFO_URL)
                    .headers(h -> h.setBearerAuth(accessToken))
                    .retrieve()
                    .body(GoogleUserInfo.class);
        } catch (RestClientResponseException e) {
            throw new InvalidCredentialsException("Invalid or expired Google token");
        } catch (RestClientException e) {
            log.error("Google userinfo call failed: {}", e.getMessage());
            throw new IdentityProviderException("Google sign-in is temporarily unavailable");
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record TokenInfo(@JsonProperty("aud") String audience, @JsonProperty("azp") String authorizedParty) {}
}
