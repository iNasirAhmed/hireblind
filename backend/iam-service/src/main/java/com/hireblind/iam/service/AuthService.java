package com.hireblind.iam.service;

import com.hireblind.iam.dto.LoginRequest;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.dto.RegistrationRequest;
import com.hireblind.iam.dto.RegistrationResponse;
import com.hireblind.iam.dto.PublicTenantResponse;
import com.hireblind.iam.dto.TenantResponse;
import com.hireblind.iam.dto.UpdateTenantRequest;
import com.hireblind.iam.dto.UserResponse;
import com.hireblind.iam.entity.Tenant;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.TenantRepository;
import com.hireblind.iam.repository.UserRepository;
import io.jsonwebtoken.Claims;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * Password authentication, token refresh, registration and self-service profile updates.
 *
 * <p>All entity-to-DTO mapping happens inside the transaction so lazy associations
 * (the user's tenant) are always initialised.
 */
@Service
@Transactional
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String INVALID_CREDENTIALS = "Invalid email or password";

    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AccountProvisioningService provisioningService;
    /** Hash compared against when the email is unknown, so response time does not reveal account existence. */
    private final String dummyPasswordHash;

    public AuthService(UserRepository userRepository,
                       TenantRepository tenantRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       AccountProvisioningService provisioningService) {
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.provisioningService = provisioningService;
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public LoginResponse login(LoginRequest request) {
        String email = AccountProvisioningService.normalizeEmail(request.email());
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);

        if (user == null) {
            passwordEncoder.matches(request.password(), dummyPasswordHash);
            log.info("Login failed: unknown account");
            throw new InvalidCredentialsException(INVALID_CREDENTIALS);
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            log.info("Login failed: bad password for user {}", user.getId());
            throw new InvalidCredentialsException(INVALID_CREDENTIALS);
        }
        if (!user.canSignIn()) {
            log.info("Login refused for user {} in status {}", user.getId(), user.getStatus());
            throw new InvalidCredentialsException("Account is not active");
        }

        log.info("Login successful for user {} (role: {})", user.getId(), user.getRole());
        return issueTokens(user);
    }

    public LoginResponse refresh(String refreshToken) {
        Claims claims = jwtService.validateToken(refreshToken, JwtService.TYPE_REFRESH);

        User user = userRepository.findById(UUID.fromString(claims.getSubject()))
                .orElseThrow(() -> new InvalidCredentialsException("Invalid refresh token"));
        if (!user.canSignIn()) {
            throw new InvalidCredentialsException("Account is not active");
        }
        log.debug("Token refreshed for user {}", user.getId());
        return issueTokens(user);
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        return UserResponse.from(findUser(userId));
    }

    public RegistrationResponse register(RegistrationRequest request) {
        User owner = provisioningService.createTenantWithOwner(
                request.companyName(),
                request.fullName(),
                request.email(),
                passwordEncoder.encode(request.password()),
                // Email verification is not wired up yet; the account can sign in meanwhile.
                UserStatus.UNVERIFIED,
                null);

        log.info("Registered tenant {} with owner {}", owner.getTenant().getId(), owner.getId());
        return new RegistrationResponse(
                "Registration successful.",
                owner.getId(),
                owner.getTenant().getId());
    }

    public void verifyEmail(String token) {
        Claims claims = jwtService.validateToken(token, JwtService.TYPE_VERIFICATION);
        User user = findUser(UUID.fromString(claims.getSubject()));
        if (user.getStatus() == UserStatus.UNVERIFIED) {
            user.setStatus(UserStatus.ACTIVE);
            log.info("User {} verified their email", user.getId());
        }
    }

    public UserResponse updateProfile(UUID userId, String fullName) {
        User user = findUser(userId);
        user.setFullName(fullName.trim());
        return UserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public TenantResponse getTenant(UUID tenantId) {
        return TenantResponse.from(findTenant(tenantId));
    }

    /** A company's public name, looked up by slug or by id. Unknown companies are simply not found. */
    @Transactional(readOnly = true)
    public PublicTenantResponse getPublicTenant(String slugOrId) {
        java.util.Optional<Tenant> tenant;
        try {
            tenant = tenantRepository.findById(UUID.fromString(slugOrId));
        } catch (IllegalArgumentException notAnId) {
            tenant = tenantRepository.findBySlug(slugOrId.toLowerCase(java.util.Locale.ROOT));
        }
        return tenant.map(PublicTenantResponse::from)
                .orElseThrow(() -> new NoSuchElementException("Company not found"));
    }

    public TenantResponse updateTenant(UUID tenantId, UpdateTenantRequest request) {
        Tenant tenant = findTenant(tenantId);
        if (request.companyName() != null && !request.companyName().isBlank()) {
            tenant.setCompanyName(request.companyName().trim());
        }
        if (request.industry() != null) {
            tenant.setIndustry(blankToNull(request.industry()));
        }
        if (request.companySize() != null) {
            tenant.setCompanySize(blankToNull(request.companySize()));
        }
        if (request.website() != null) {
            tenant.setWebsite(blankToNull(request.website()));
        }
        log.info("Tenant {} profile updated", tenantId);
        return TenantResponse.from(tenant);
    }

    public LoginResponse issueTokens(User user) {
        UUID tenantId = user.getTenant() != null ? user.getTenant().getId() : null;
        String role = user.getRole().name();
        return new LoginResponse(
                jwtService.generateAccessToken(user.getId(), user.getEmail(), role, tenantId),
                jwtService.generateRefreshToken(user.getId(), user.getEmail(), role, tenantId),
                UserResponse.from(user));
    }

    private User findUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("User not found"));
    }

    private Tenant findTenant(UUID tenantId) {
        if (tenantId == null) {
            throw new IllegalStateException("User does not belong to a tenant");
        }
        return tenantRepository.findById(tenantId)
                .orElseThrow(() -> new NoSuchElementException("Tenant not found"));
    }

    private static String blankToNull(String value) {
        return value.isBlank() ? null : value.trim();
    }
}
