package com.hireblind.iam.service;

import com.hireblind.iam.dto.GoogleAuthRequest;
import com.hireblind.iam.dto.GoogleAuthResult;
import com.hireblind.iam.dto.GoogleRegistrationPrompt;
import com.hireblind.iam.dto.GoogleUserInfo;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

/**
 * Google sign-in and sign-up.
 *
 * <ol>
 *   <li>Existing user → issue HireBlind tokens (HTTP 200).</li>
 *   <li>New user without company name → ask the client to complete registration (HTTP 428).</li>
 *   <li>New user with company name → create tenant + owner, issue tokens (HTTP 200).</li>
 * </ol>
 */
@Service
@Transactional
public class GoogleAuthService {

    private static final Logger log = LoggerFactory.getLogger(GoogleAuthService.class);

    private final UserRepository userRepository;
    private final GoogleIdentityClient googleIdentityClient;
    private final AccountProvisioningService provisioningService;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;

    public GoogleAuthService(UserRepository userRepository,
                             GoogleIdentityClient googleIdentityClient,
                             AccountProvisioningService provisioningService,
                             AuthService authService,
                             PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.googleIdentityClient = googleIdentityClient;
        this.provisioningService = provisioningService;
        this.authService = authService;
        this.passwordEncoder = passwordEncoder;
    }

    public GoogleAuthResult authenticateWithGoogle(GoogleAuthRequest request) {
        GoogleUserInfo googleUser = googleIdentityClient.resolve(request.credential());
        String email = AccountProvisioningService.normalizeEmail(googleUser.email());

        Optional<User> existing = userRepository.findByEmailIgnoreCase(email);
        if (existing.isPresent()) {
            return signInExisting(existing.get(), googleUser);
        }

        if (request.companyName() == null || request.companyName().isBlank()) {
            log.info("New Google user must complete registration");
            return new GoogleRegistrationPrompt(true, email, googleUser.name() != null ? googleUser.name() : "");
        }

        User owner = provisioningService.createTenantWithOwner(
                request.companyName(),
                googleUser.name() != null && !googleUser.name().isBlank() ? googleUser.name() : email,
                email,
                // Never used for login: Google is the credential. A random hash keeps the column non-null.
                passwordEncoder.encode(UUID.randomUUID().toString()),
                UserStatus.ACTIVE,
                googleUser.picture());
        log.info("Registered tenant {} via Google for owner {}", owner.getTenant().getId(), owner.getId());
        return authService.issueTokens(owner);
    }

    private GoogleAuthResult signInExisting(User user, GoogleUserInfo googleUser) {
        if (!user.isEnabled() || user.getStatus() == UserStatus.DISABLED) {
            throw new InvalidCredentialsException("Account is not active");
        }
        // Google has verified ownership of the mailbox, which is what invitation acceptance
        // and email verification would otherwise prove.
        if (user.getStatus() == UserStatus.INVITED || user.getStatus() == UserStatus.UNVERIFIED) {
            user.setStatus(UserStatus.ACTIVE);
        }
        if (googleUser.picture() != null && !googleUser.picture().equals(user.getAvatarUrl())) {
            user.setAvatarUrl(googleUser.picture());
        }
        log.info("User {} signed in with Google", user.getId());
        return authService.issueTokens(user);
    }
}
