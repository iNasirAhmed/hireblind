package com.hireblind.iam.controller;

import com.hireblind.iam.config.SignInProperties;
import com.hireblind.iam.dto.CompleteSignInRequest;
import com.hireblind.iam.dto.EmailCodeRequest;
import com.hireblind.iam.dto.EmailCodeVerifyRequest;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.dto.RegistrationPrompt;
import com.hireblind.iam.dto.SignInOptionsResponse;
import com.hireblind.iam.dto.SignInResult;
import com.hireblind.iam.service.EmailCodeService;
import com.hireblind.iam.service.ExternalIdentity;
import com.hireblind.iam.service.IdentityProviderClient;
import com.hireblind.iam.service.IdentityProviderException;
import com.hireblind.iam.service.InvalidCredentialsException;
import com.hireblind.iam.service.JwtService;
import com.hireblind.iam.service.SocialSignInService;
import com.hireblind.iam.service.UnverifiedEmailException;
import io.jsonwebtoken.JwtException;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.NoSuchElementException;

/**
 * Signing in without a password: with a code sent by email, or with an account at an outside
 * provider (Google, LinkedIn).
 *
 * <p>The provider flow is three browser steps and one call from the web app:
 * <pre>
 *   GET  /auth/oauth/{provider}/start     → redirect to the provider's sign-in page
 *   GET  /auth/oauth/{provider}/callback  ← the provider sends the visitor back with a code
 *                                         → redirect to the web app at /auth/callback
 *   POST /auth/oauth/complete             the web app collects its session (or is told that a
 *                                         company name is needed to create a workspace)
 * </pre>
 * Two short-lived cookies carry the flow, both unreadable by scripts. The first ties the
 * provider's reply to the browser that asked for it, so a link made by someone else cannot
 * sign a visitor into the wrong account. The second holds who the provider signed in, until
 * the web app collects the session; nothing sensitive is ever put in an address.
 */
@RestController
@RequestMapping("/auth")
public class SignInController {

    private static final Logger log = LoggerFactory.getLogger(SignInController.class);

    static final String STATE_COOKIE = "hb_oauth_state";
    static final String IDENTITY_COOKIE = "hb_oauth_identity";
    private static final Duration STATE_TTL = Duration.ofMinutes(10);
    private static final String EXPIRED = "This sign-in has expired. Please start again.";

    private final IdentityProviderClient providers;
    private final SocialSignInService socialSignInService;
    private final EmailCodeService emailCodeService;
    private final JwtService jwtService;
    private final String appUrl;
    private final String cookiePath;
    private final boolean secureCookies;
    private final SecureRandom random = new SecureRandom();

    public SignInController(IdentityProviderClient providers,
                            SocialSignInService socialSignInService,
                            EmailCodeService emailCodeService,
                            JwtService jwtService,
                            SignInProperties properties,
                            @Value("${app.public-url}") String publicUrl) {
        this.providers = providers;
        this.socialSignInService = socialSignInService;
        this.emailCodeService = emailCodeService;
        this.jwtService = jwtService;
        this.appUrl = publicUrl.replaceAll("/+$", "");
        this.cookiePath = properties.apiPath() + "/auth/oauth";
        this.secureCookies = this.appUrl.startsWith("https://");
    }

    /** What the sign-in page should offer besides a password. */
    @GetMapping("/providers")
    public SignInOptionsResponse options() {
        return new SignInOptionsResponse(emailCodeService.isAvailable(), providers.configuredProviders());
    }

    // ── Emailed code ─────────────────────────────────────────────────────────

    /** Always answers the same way, whether or not the address has an account. */
    @PostMapping("/email-code")
    public ResponseEntity<Void> requestCode(@Valid @RequestBody EmailCodeRequest request) {
        emailCodeService.requestCode(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/email-code/verify")
    public LoginResponse verifyCode(@Valid @RequestBody EmailCodeVerifyRequest request) {
        return emailCodeService.verify(request.email(), request.code());
    }

    // ── Outside providers ────────────────────────────────────────────────────

    @GetMapping("/oauth/{provider}/start")
    public ResponseEntity<Void> start(@PathVariable String provider) {
        if (!providers.isConfigured(provider)) {
            return backToApp("unavailable");
        }
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(providers.authorizationUrl(provider, state)))
                .header(HttpHeaders.SET_COOKIE, cookie(STATE_COOKIE, state, STATE_TTL))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .build();
    }

    @GetMapping("/oauth/{provider}/callback")
    public ResponseEntity<Void> callback(@PathVariable String provider,
                                         @RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state,
                                         @RequestParam(required = false) String error,
                                         @RequestParam(name = "error_description", required = false) String errorDescription,
                                         @CookieValue(name = STATE_COOKIE, required = false) String expectedState) {
        // The reply must belong to a sign-in this browser started. Checked before anything else.
        if (expectedState == null || state == null || !sameValue(expectedState, state)) {
            log.info("Refused a {} sign-in reply that this browser did not start", printable(provider));
            return backToApp("expired");
        }
        if (error != null || code == null || code.isBlank()) {
            // access_denied (Google) and user_cancelled_* (LinkedIn): the visitor pressed Cancel.
            boolean cancelled = error != null && (error.equals("access_denied") || error.startsWith("user_cancelled"));
            if (!cancelled) {
                // Usually a setting at the provider: a product not added, a scope not granted.
                // The visitor only sees "could not be completed"; whoever runs the site needs the reason.
                log.warn("{} sent the visitor back without a code: {} ({})",
                        printable(provider), printable(error), printable(errorDescription));
            }
            return backToApp(cancelled ? "cancelled" : "failed");
        }
        try {
            ExternalIdentity identity = providers.exchange(provider, code);
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(URI.create(appUrl + "/auth/callback"))
                    .header(HttpHeaders.SET_COOKIE, cookie(STATE_COOKIE, "", Duration.ZERO))
                    .header(HttpHeaders.SET_COOKIE,
                            cookie(IDENTITY_COOKIE, jwtService.generateIdentityToken(identity), JwtService.EXTERNAL_IDENTITY_TTL))
                    .header(HttpHeaders.CACHE_CONTROL, "no-store")
                    .build();
        } catch (UnverifiedEmailException e) {
            return backToApp("unverified");
        } catch (IdentityProviderException e) {
            return backToApp("unavailable");
        } catch (InvalidCredentialsException | NoSuchElementException e) {
            return backToApp("failed");
        }
    }

    /**
     * Trades the provider's identity for a session. A person with no account yet gets HTTP 428
     * and is asked for a company name; calling again with one creates their workspace.
     */
    @PostMapping("/oauth/complete")
    public ResponseEntity<SignInResult> complete(
            @CookieValue(name = IDENTITY_COOKIE, required = false) String identityToken,
            @Valid @RequestBody(required = false) CompleteSignInRequest request) {
        if (identityToken == null || identityToken.isBlank()) {
            throw new InvalidCredentialsException(EXPIRED);
        }
        ExternalIdentity identity;
        try {
            identity = jwtService.parseIdentityToken(identityToken);
        } catch (JwtException e) {
            throw new InvalidCredentialsException(EXPIRED);
        }

        SignInResult result = socialSignInService.signIn(identity, request == null ? null : request.companyName());
        if (result instanceof RegistrationPrompt) {
            // The identity is kept so that the same call can be made again with a company name.
            return ResponseEntity.status(HttpStatus.PRECONDITION_REQUIRED).body(result);
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie(IDENTITY_COOKIE, "", Duration.ZERO))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(result);
    }

    /** Sends the visitor to the web app's sign-in page with a reason it knows how to word. */
    private ResponseEntity<Void> backToApp(String reason) {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(appUrl + "/auth/callback?error=" + reason))
                .header(HttpHeaders.SET_COOKIE, cookie(STATE_COOKIE, "", Duration.ZERO))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .build();
    }

    private String cookie(String name, String value, Duration maxAge) {
        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(secureCookies)
                // Lax: sent when the provider navigates the browser back to us, but not on
                // requests made by other sites' pages.
                .sameSite("Lax")
                .path(cookiePath)
                .maxAge(maxAge)
                .build()
                .toString();
    }

    /** Text from an address, made safe to write to the log: no line breaks, nothing unusual, not too long. */
    static String printable(String value) {
        if (value == null || value.isBlank()) {
            return "no reason given";
        }
        String cleaned = value.replaceAll("[^A-Za-z0-9 _.,:;&\"'()/-]", "?");
        return cleaned.length() > 200 ? cleaned.substring(0, 200) + "…" : cleaned;
    }

    private static boolean sameValue(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
