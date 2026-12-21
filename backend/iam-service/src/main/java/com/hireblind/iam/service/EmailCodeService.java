package com.hireblind.iam.service;

import com.hireblind.iam.config.SignInProperties;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.entity.SignInCode;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.SignInCodeRepository;
import com.hireblind.iam.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Signing in with a 6-digit code sent to the account's email address, instead of a password.
 *
 * <p>A code is short, so what protects it is how little can be done with it:
 * <ul>
 *   <li>it expires after a few minutes and works once;</li>
 *   <li>only the newest code for an account counts, and a handful of wrong guesses kill it;</li>
 *   <li>an account can only be sent so many codes an hour, which bounds both guessing and
 *       how much mail a stranger can cause;</li>
 *   <li>only a keyed hash is stored, so reading the table does not reveal a usable code.</li>
 * </ul>
 * Asking for a code never says whether the address has an account, and a wrong code gets the
 * same answer as no code at all.
 */
@Service
public class EmailCodeService {

    private static final Logger log = LoggerFactory.getLogger(EmailCodeService.class);
    private static final String REFUSED = "That code is not right, or it has expired. Check it or ask for a new one.";
    private static final Duration KEEP_FOR = Duration.ofDays(1);

    private final UserRepository userRepository;
    private final SignInCodeRepository codeRepository;
    private final AuthService authService;
    private final Mailer mailer;
    private final SignInProperties.Code settings;
    private final byte[] hashKey;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    @Autowired
    public EmailCodeService(UserRepository userRepository,
                            SignInCodeRepository codeRepository,
                            AuthService authService,
                            Mailer mailer,
                            SignInProperties properties,
                            @Value("${jwt.secret}") String secret) {
        this(userRepository, codeRepository, authService, mailer, properties, secret, Clock.systemUTC());
    }

    EmailCodeService(UserRepository userRepository,
                     SignInCodeRepository codeRepository,
                     AuthService authService,
                     Mailer mailer,
                     SignInProperties properties,
                     String secret,
                     Clock clock) {
        this.userRepository = userRepository;
        this.codeRepository = codeRepository;
        this.authService = authService;
        this.mailer = mailer;
        this.settings = properties.code();
        this.hashKey = secret.getBytes(StandardCharsets.UTF_8);
        this.clock = clock;
    }

    /** Codes can only be offered where email can actually be sent. */
    public boolean isAvailable() {
        return mailer.isEnabled();
    }

    /** Emails a new code if the address belongs to an account that may sign in. Otherwise does nothing. */
    @Transactional
    public void requestCode(String email) {
        if (!isAvailable()) {
            log.info("Sign-in code requested, but outgoing email is not configured");
            return;
        }
        User user = userRepository.findByEmailIgnoreCase(AccountProvisioningService.normalizeEmail(email)).orElse(null);
        if (user == null || !user.canSignIn()) {
            // Same outcome as for a real account, so the response cannot be used to find accounts.
            log.info("Sign-in code requested for an address with no active account");
            return;
        }

        Instant now = clock.instant();
        SignInCode latest = codeRepository.findFirstByUserIdOrderByCreatedAtDesc(user.getId()).orElse(null);
        if (latest != null && latest.getCreatedAt().isAfter(now.minus(settings.resendAfter()))) {
            log.info("Sign-in code for user {} not re-sent: the last one is only seconds old", user.getId());
            return;
        }
        if (codeRepository.countByUserIdAndCreatedAtAfter(user.getId(), now.minus(Duration.ofHours(1))) >= settings.maxPerHour()) {
            log.warn("Sign-in code for user {} not sent: hourly limit reached", user.getId());
            return;
        }
        codeRepository.deleteCreatedBefore(now.minus(KEEP_FOR));

        String code = String.format("%06d", random.nextInt(1_000_000));
        codeRepository.save(new SignInCode(UUID.randomUUID(), user.getId(), hash(user.getId(), code), now, now.plus(settings.ttl())));

        // The code goes in the body only: subjects are written to the service log.
        mailer.send(user.getEmail(), "Your HireBlind sign-in code",
                "Hello,\n\n"
                        + "Your HireBlind sign-in code is:\n\n"
                        + "    " + code + "\n\n"
                        + "Enter it on the sign-in page. It works once and expires in "
                        + settings.ttl().toMinutes() + " minutes.\n\n"
                        + "If you did not ask for this, you can ignore this email: nobody can sign in "
                        + "without the code, and your password has not changed.\n\n"
                        + "HireBlind");
        log.info("Sign-in code issued for user {}", user.getId());
    }

    /**
     * Signs the user in if the code is the newest one sent to them and is still good.
     *
     * <p>A refusal must not undo the transaction: the guess it counted has to stay counted.
     *
     * @throws InvalidCredentialsException for every kind of refusal, with one message
     */
    @Transactional(noRollbackFor = InvalidCredentialsException.class)
    public LoginResponse verify(String email, String code) {
        User user = userRepository.findByEmailIgnoreCase(AccountProvisioningService.normalizeEmail(email)).orElse(null);
        if (user == null || !user.canSignIn()) {
            throw new InvalidCredentialsException(REFUSED);
        }
        SignInCode issued = codeRepository.findFirstByUserIdOrderByCreatedAtDesc(user.getId()).orElse(null);
        Instant now = clock.instant();
        // Count the guess before looking at it. Nothing is counted once the code is used, expired or out of guesses.
        if (issued == null || codeRepository.recordAttempt(issued.getId(), settings.maxAttempts(), now) == 0) {
            log.info("Sign-in code refused for user {}: no usable code", user.getId());
            throw new InvalidCredentialsException(REFUSED);
        }
        boolean matches = MessageDigest.isEqual(
                issued.getCodeHash().getBytes(StandardCharsets.UTF_8),
                hash(user.getId(), code).getBytes(StandardCharsets.UTF_8));
        if (!matches || codeRepository.consume(issued.getId(), now) == 0) {
            log.info("Sign-in code refused for user {}: wrong code", user.getId());
            throw new InvalidCredentialsException(REFUSED);
        }

        // Entering the code proves the person reads this mailbox, which is what verification asks.
        if (user.getStatus() == UserStatus.UNVERIFIED) {
            user.setStatus(UserStatus.ACTIVE);
        }
        log.info("User {} signed in with an emailed code", user.getId());
        return authService.issueTokens(user);
    }

    /** HMAC of the code, bound to the account it was sent to. */
    private String hash(UUID userId, String code) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hashKey, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(("sign-in-code:" + userId + ":" + code).getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
