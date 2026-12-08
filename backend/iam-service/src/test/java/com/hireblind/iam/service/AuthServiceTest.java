package com.hireblind.iam.service;

import com.hireblind.iam.dto.LoginRequest;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.entity.Role;
import com.hireblind.iam.entity.Tenant;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.TenantRepository;
import com.hireblind.iam.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private TenantRepository tenantRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtService jwtService;
    @Mock private AccountProvisioningService provisioningService;

    private AuthService authService;
    private User testUser;
    private Tenant tenant;

    @BeforeEach
    void setUp() {
        when(passwordEncoder.encode(anyString())).thenReturn("dummy-hash");
        authService = new AuthService(userRepository, tenantRepository, passwordEncoder, jwtService, provisioningService);

        tenant = new Tenant();
        tenant.setId(UUID.randomUUID());
        tenant.setCompanyName("Acme");

        testUser = new User();
        testUser.setId(UUID.randomUUID());
        testUser.setEmail("admin@example.com");
        testUser.setPasswordHash("hashed-password");
        testUser.setFullName("Test Admin");
        testUser.setRole(Role.ADMIN);
        testUser.setTenant(tenant);
        testUser.setEnabled(true);
        testUser.setStatus(UserStatus.ACTIVE);
    }

    @Test
    @DisplayName("Login succeeds with valid credentials and embeds the tenant in tokens")
    void loginSuccess() {
        when(userRepository.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(testUser));
        when(passwordEncoder.matches("correct-horse", "hashed-password")).thenReturn(true);
        when(jwtService.generateAccessToken(eq(testUser.getId()), eq("admin@example.com"), eq("ADMIN"), eq(tenant.getId())))
                .thenReturn("access-token");
        when(jwtService.generateRefreshToken(eq(testUser.getId()), eq("admin@example.com"), eq("ADMIN"), eq(tenant.getId())))
                .thenReturn("refresh-token");

        LoginResponse response = authService.login(new LoginRequest(" Admin@Example.com ", "correct-horse"));

        assertEquals("access-token", response.accessToken());
        assertEquals("refresh-token", response.refreshToken());
        assertEquals(tenant.getId(), response.user().tenantId());
        assertEquals("Acme", response.user().companyName());
    }

    @Test
    @DisplayName("Login fails with wrong password")
    void loginFailsWrongPassword() {
        when(userRepository.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(testUser));
        when(passwordEncoder.matches(anyString(), eq("hashed-password"))).thenReturn(false);

        assertThrows(InvalidCredentialsException.class,
                () -> authService.login(new LoginRequest("admin@example.com", "wrong")));
    }

    @Test
    @DisplayName("Login for an unknown email still performs a hash comparison")
    void loginFailsUnknownEmail() {
        when(userRepository.findByEmailIgnoreCase("unknown@example.com")).thenReturn(Optional.empty());

        assertThrows(InvalidCredentialsException.class,
                () -> authService.login(new LoginRequest("unknown@example.com", "password")));
        verify(passwordEncoder).matches("password", "dummy-hash");
    }

    @Test
    @DisplayName("Login fails for disabled and invited accounts")
    void loginFailsInactiveAccounts() {
        when(userRepository.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(testUser));
        when(passwordEncoder.matches(anyString(), eq("hashed-password"))).thenReturn(true);

        testUser.setEnabled(false);
        assertThrows(InvalidCredentialsException.class,
                () -> authService.login(new LoginRequest("admin@example.com", "pw")));

        testUser.setEnabled(true);
        testUser.setStatus(UserStatus.INVITED);
        assertThrows(InvalidCredentialsException.class,
                () -> authService.login(new LoginRequest("admin@example.com", "pw")));
    }

    @Test
    @DisplayName("getCurrentUser returns user profile")
    void getCurrentUser() {
        when(userRepository.findById(testUser.getId())).thenReturn(Optional.of(testUser));

        var response = authService.getCurrentUser(testUser.getId());

        assertEquals("admin@example.com", response.email());
        assertEquals("Test Admin", response.fullName());
    }
}
