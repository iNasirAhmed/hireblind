package com.hireblind.iam.service;

import com.hireblind.iam.entity.Role;
import com.hireblind.iam.entity.Tenant;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.TenantRepository;
import com.hireblind.iam.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

/**
 * Creates a new tenant together with its owning user. Shared by password and Google sign-up.
 */
@Service
public class AccountProvisioningService {

    private static final int MAX_SLUG_LENGTH = 90;

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;

    public AccountProvisioningService(TenantRepository tenantRepository, UserRepository userRepository) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public User createTenantWithOwner(String companyName, String fullName, String email,
                                      String passwordHash, UserStatus status, String avatarUrl) {
        String normalizedEmail = normalizeEmail(email);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists");
        }

        Tenant tenant = new Tenant();
        tenant.setCompanyName(companyName.trim());
        tenant.setSlug(uniqueSlug(companyName));
        tenant = tenantRepository.save(tenant);

        User owner = new User();
        owner.setEmail(normalizedEmail);
        owner.setPasswordHash(passwordHash);
        owner.setFullName(fullName.trim());
        owner.setAvatarUrl(avatarUrl);
        owner.setRole(Role.OWNER);
        owner.setTenant(tenant);
        owner.setStatus(status);
        owner.setEnabled(true);
        return userRepository.save(owner);
    }

    public static String normalizeEmail(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    String uniqueSlug(String companyName) {
        String base = companyName.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        if (base.isEmpty()) {
            base = "company";
        }
        if (base.length() > MAX_SLUG_LENGTH) {
            base = base.substring(0, MAX_SLUG_LENGTH).replaceAll("-$", "");
        }
        String slug = base;
        int counter = 1;
        while (tenantRepository.findBySlug(slug).isPresent()) {
            slug = base + "-" + counter++;
        }
        return slug;
    }
}
