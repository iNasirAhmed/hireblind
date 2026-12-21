package com.hireblind.iam.controller;

import com.hireblind.iam.config.SignInProperties;
import com.hireblind.iam.dto.CompleteSignInRequest;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.dto.RegistrationPrompt;
import com.hireblind.iam.service.EmailCodeService;
import com.hireblind.iam.service.ExternalIdentity;
import com.hireblind.iam.service.IdentityProviderClient;
import com.hireblind.iam.service.IdentityProviderException;
import com.hireblind.iam.service.InvalidCredentialsException;
import com.hireblind.iam.service.JwtService;
import com.hireblind.iam.service.SocialSignInService;
import com.hireblind.iam.service.UnverifiedEmailException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SignInControllerTest {

    private static final String SECRET = "test-only-hmac-secret-key-that-is-at-least-256-bits-long";
    private static final ExternalIdentity MAYA =
            new ExternalIdentity("google", "Google", "108", "maya@example.com", "Maya Rao", null);

    @Mock private IdentityProviderClient providers;
    @Mock private SocialSignInService socialSignInService;
    @Mock private EmailCodeService emailCodeService;

    private JwtService jwtService;
    private SignInController controller;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET, 60_000, 60_000, Duration.ofDays(7));
        controller = new SignInController(providers, socialSignInService, emailCodeService, jwtService,
                new SignInProperties("/api", null, null), "https://app.example/");
    }

    private static List<String> cookies(ResponseEntity<?> response) {
        List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        return cookies == null ? List.of() : cookies;
    }

    private static String location(ResponseEntity<?> response) {
        return String.valueOf(response.getHeaders().getLocation());
    }

    @Test
    void startingSendsTheVisitorToTheProviderAndRemembersTheStateInThisBrowserOnly() {
        when(providers.isConfigured("google")).thenReturn(true);
        when(providers.authorizationUrl(eq("google"), anyString()))
                .thenAnswer(call -> "https://idp.example/authorize?state=" + call.getArgument(1));

        ResponseEntity<Void> response = controller.start("google");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FOUND);
        String state = location(response).substring(location(response).indexOf("state=") + 6);
        assertThat(state).hasSizeGreaterThanOrEqualTo(40);
        assertThat(cookies(response)).singleElement().asString()
                .startsWith("hb_oauth_state=" + state)
                .contains("HttpOnly").contains("Secure").contains("SameSite=Lax")
                .contains("Path=/api/auth/oauth").contains("Max-Age=600");
    }

    @Test
    void aProviderThatIsSwitchedOffIsNeverContacted() {
        when(providers.isConfigured("github")).thenReturn(false);

        ResponseEntity<Void> response = controller.start("github");

        assertThat(location(response)).isEqualTo("https://app.example/auth/callback?error=unavailable");
        verify(providers, never()).authorizationUrl(any(), any());
    }

    @Test
    void aReplyThisBrowserDidNotStartIsRefusedBeforeTheCodeIsUsed() {
        assertThat(location(controller.callback("google", "code", "their-state", null, null, "our-state")))
                .isEqualTo("https://app.example/auth/callback?error=expired");
        assertThat(location(controller.callback("google", "code", "their-state", null, null, null)))
                .endsWith("error=expired");
        assertThat(location(controller.callback("google", "code", null, null, null, "our-state")))
                .endsWith("error=expired");

        verify(providers, never()).exchange(any(), any());
    }

    @Test
    void cancellingAtTheProviderComesBackAsCancelled() {
        assertThat(location(controller.callback("google", null, "s", "access_denied", null, "s"))).endsWith("error=cancelled");
        assertThat(location(controller.callback("linkedin", null, "s", "user_cancelled_login", null, "s"))).endsWith("error=cancelled");
        assertThat(location(controller.callback("google", null, "s", "server_error", null, "s"))).endsWith("error=failed");
        assertThat(location(controller.callback("google", null, "s", null, null, "s"))).endsWith("error=failed");
        verify(providers, never()).exchange(any(), any());
    }

    @Test
    void whatAnAddressSaysIsMadeSafeBeforeItIsLogged() {
        assertThat(SignInController.printable("unauthorized_scope_error")).isEqualTo("unauthorized_scope_error");
        assertThat(SignInController.printable("Scope &quot;openid&quot; is not authorized"))
                .isEqualTo("Scope &quot;openid&quot; is not authorized");
        // A line break would let a visitor write a log line of their own.
        assertThat(SignInController.printable("x\n2026-01-01 INFO forged")).doesNotContain("\n");
        assertThat(SignInController.printable("a".repeat(500))).hasSizeLessThan(210);
        assertThat(SignInController.printable(null)).isEqualTo("no reason given");
    }

    @Test
    void aGoodReplyHandsTheIdentityToTheWebAppInACookieNotInTheAddress() {
        when(providers.exchange("google", "code")).thenReturn(MAYA);

        ResponseEntity<Void> response = controller.callback("google", "code", "s", null, null, "s");

        assertThat(location(response)).isEqualTo("https://app.example/auth/callback");
        assertThat(cookies(response)).hasSize(2);
        assertThat(cookies(response).get(0)).startsWith("hb_oauth_state=;").contains("Max-Age=0");
        String identityCookie = cookies(response).get(1);
        assertThat(identityCookie).startsWith("hb_oauth_identity=").contains("HttpOnly").contains("Secure")
                .contains("SameSite=Lax").contains("Path=/api/auth/oauth").contains("Max-Age=900");
        String token = identityCookie.substring("hb_oauth_identity=".length(), identityCookie.indexOf(';'));
        assertThat(jwtService.parseIdentityToken(token)).isEqualTo(MAYA);
    }

    @Test
    void failuresAtTheProviderComeBackWithAReasonAndNoIdentity() {
        when(providers.exchange("google", "unverified")).thenThrow(new UnverifiedEmailException("x"));
        when(providers.exchange("google", "refused")).thenThrow(new InvalidCredentialsException("x"));
        when(providers.exchange("google", "down")).thenThrow(new IdentityProviderException("x"));

        assertThat(location(controller.callback("google", "unverified", "s", null, null, "s"))).endsWith("error=unverified");
        assertThat(location(controller.callback("google", "refused", "s", null, null, "s"))).endsWith("error=failed");
        ResponseEntity<Void> down = controller.callback("google", "down", "s", null, null, "s");
        assertThat(location(down)).endsWith("error=unavailable");
        assertThat(cookies(down)).noneMatch(cookie -> cookie.startsWith("hb_oauth_identity"));
    }

    @Test
    void completingTradesTheIdentityForASessionAndForgetsIt() {
        LoginResponse session = new LoginResponse("access", "refresh", null);
        when(socialSignInService.signIn(MAYA, null)).thenReturn(session);

        ResponseEntity<?> response = controller.complete(jwtService.generateIdentityToken(MAYA), null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isSameAs(session);
        assertThat(cookies(response)).singleElement().asString().startsWith("hb_oauth_identity=;").contains("Max-Age=0");
    }

    @Test
    void aNewPersonIsAskedForACompanyAndKeepsTheirIdentityForTheSecondCall() {
        RegistrationPrompt prompt = new RegistrationPrompt(true, "maya@example.com", "Maya Rao", "Google");
        String token = jwtService.generateIdentityToken(MAYA);
        when(socialSignInService.signIn(MAYA, null)).thenReturn(prompt);
        when(socialSignInService.signIn(MAYA, "Acme")).thenReturn(new LoginResponse("a", "r", null));

        ResponseEntity<?> first = controller.complete(token, null);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.PRECONDITION_REQUIRED);
        assertThat(first.getBody()).isSameAs(prompt);
        assertThat(cookies(first)).isEmpty();

        assertThat(controller.complete(token, new CompleteSignInRequest("Acme")).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void completingNeedsAnIdentityTokenAndNothingElseWillDo() {
        assertThrows(InvalidCredentialsException.class, () -> controller.complete(null, null));
        assertThrows(InvalidCredentialsException.class, () -> controller.complete("not-a-token", null));
        // A real session token is still not an identity token.
        String accessToken = jwtService.generateAccessToken(java.util.UUID.randomUUID(), "maya@example.com", "OWNER", null);
        assertThrows(InvalidCredentialsException.class, () -> controller.complete(accessToken, null));

        verify(socialSignInService, never()).signIn(any(), any());
    }
}
