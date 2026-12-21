package com.hireblind.iam.service;

import com.hireblind.iam.dto.RegistrationPrompt;
import com.hireblind.iam.dto.SignInResult;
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
 * Sign-in and sign-up for someone an outside provider (Google, LinkedIn) has identified.
 *
 * <ol>
 *   <li>The email belongs to an account → issue HireBlind tokens.</li>
 *   <li>No account, and no company name given → ask the client for one.</li>
 *   <li>No account, company name given → create the workspace and its owner, issue tokens.</li>
 * </ol>
 */
@Service
@Transactional
public class SocialSignInService {

    private static final Logger log = LoggerFactory.getLogger(SocialSignInService.class);

    private final UserRepository userRepository;
    private final AccountProvisioningService provisioningService;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;

    public SocialSignInService(UserRepository userRepository,
                               AccountProvisioningService provisioningService,
                               AuthService authService,
                               PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.provisioningService = provisioningService;
        this.authService = authService;
        this.passwordEncoder = passwordEncoder;
    }

    /**
     * @param companyName the new workspace's name, or null when the person may already have an account
     */
    public SignInResult signIn(ExternalIdentity identity, String companyName) {
        String email = AccountProvisioningService.normalizeEmail(identity.email());

        Optional<User> existing = userRepository.findByEmailIgnoreCase(email);
        if (existing.isPresent()) {
            return signInExisting(existing.get(), identity);
        }

        if (companyName == null || companyName.isBlank()) {
            log.info("New {} user must complete registration", identity.providerName());
            return new RegistrationPrompt(true, email, identity.name() != null ? identity.name() : "", identity.providerName());
        }

        User owner = provisioningService.createTenantWithOwner(
                companyName,
                identity.name() != null && !identity.name().isBlank() ? identity.name() : email,
                email,
                // Never used to sign in: the provider is the credential. A random hash keeps the
                // column non-null, and the owner can still choose a password with "forgot password".
                passwordEncoder.encode(UUID.randomUUID().toString()),
                UserStatus.ACTIVE,
                identity.picture());
        log.info("Registered tenant {} via {} for owner {}", owner.getTenant().getId(), identity.providerName(), owner.getId());
        return authService.issueTokens(owner);
    }

    private SignInResult signInExisting(User user, ExternalIdentity identity) {
        if (!user.isEnabled() || user.getStatus() == UserStatus.DISABLED) {
            throw new InvalidCredentialsException("Account is not active");
        }
        // The provider has verified ownership of the mailbox, which is what accepting an
        // invitation and verifying an email address would otherwise prove.
        if (user.getStatus() == UserStatus.INVITED || user.getStatus() == UserStatus.UNVERIFIED) {
            user.setStatus(UserStatus.ACTIVE);
        }
        if (identity.picture() != null && !identity.picture().equals(user.getAvatarUrl())) {
            user.setAvatarUrl(identity.picture());
        }
        log.info("User {} signed in with {}", user.getId(), identity.providerName());
        return authService.issueTokens(user);
    }
}
