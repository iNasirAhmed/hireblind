package com.hireblind.iam.service;

import com.hireblind.iam.entity.User;
import com.hireblind.iam.repository.UserRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

/**
 * "Forgot password": emails a single-use link, and sets a new password from it.
 *
 * <p>Requesting a reset never says whether the address belongs to an account. The link is
 * single use without any stored state: it carries a fingerprint of the password hash it was
 * issued for, so once the password changes the same link no longer matches.
 */
@Service
@Transactional
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final String INVALID_LINK = "This reset link is no longer valid. Request a new one.";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final Mailer mailer;
    private final String publicUrl;

    public PasswordResetService(UserRepository userRepository,
                                PasswordEncoder passwordEncoder,
                                JwtService jwtService,
                                Mailer mailer,
                                @Value("${app.public-url}") String publicUrl) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.mailer = mailer;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    @Transactional(readOnly = true)
    public void requestReset(String email) {
        User user = userRepository.findByEmailIgnoreCase(AccountProvisioningService.normalizeEmail(email)).orElse(null);
        if (user == null || !user.canSignIn()) {
            // Same outcome as for a real account, so the response cannot be used to find accounts.
            log.info("Password reset requested for an address with no active account");
            return;
        }
        String token = jwtService.generatePasswordResetToken(user.getId(), fingerprint(user.getPasswordHash()));
        String link = publicUrl + "/reset-password?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
        long minutes = jwtService.getPasswordResetTokenTtl().toMinutes();
        mailer.send(user.getEmail(), "Reset your HireBlind password",
                "Hello,\n\n"
                        + "Someone asked to reset the password for this HireBlind account. "
                        + "To choose a new password, open this link:\n\n"
                        + link + "\n\n"
                        + "The link works once and expires in " + minutes + " minutes. "
                        + "If you did not ask for this, you can ignore this email and your password stays the same.\n\n"
                        + "HireBlind");
        log.info("Password reset link issued for user {}", user.getId());
    }

    public void resetPassword(String token, String newPassword) {
        User user;
        Claims claims;
        try {
            claims = jwtService.validateToken(token, JwtService.TYPE_PASSWORD_RESET);
            user = userRepository.findById(UUID.fromString(claims.getSubject())).orElse(null);
        } catch (JwtException | IllegalArgumentException e) {
            throw new InvalidCredentialsException(INVALID_LINK);
        }
        if (user == null || !user.canSignIn()
                || !fingerprint(user.getPasswordHash()).equals(claims.get(JwtService.CLAIM_PASSWORD_FINGERPRINT, String.class))) {
            throw new InvalidCredentialsException(INVALID_LINK);
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        log.info("Password reset completed for user {}", user.getId());
    }

    static String fingerprint(String passwordHash) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(passwordHash.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest, 0, 12);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
