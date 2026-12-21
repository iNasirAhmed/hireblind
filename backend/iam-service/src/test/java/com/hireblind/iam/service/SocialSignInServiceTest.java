package com.hireblind.iam.service;

import com.hireblind.iam.dto.RegistrationPrompt;
import com.hireblind.iam.entity.Role;
import com.hireblind.iam.entity.Tenant;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SocialSignInServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private AccountProvisioningService provisioningService;
    @Mock private AuthService authService;
    @Mock private PasswordEncoder passwordEncoder;

    private SocialSignInService service;

    @BeforeEach
    void setUp() {
        service = new SocialSignInService(userRepository, provisioningService, authService, passwordEncoder);
    }

    @Test
    void newPersonWithoutCompanyIsAskedToRegister() {
        when(userRepository.findByEmailIgnoreCase("new@example.com")).thenReturn(Optional.empty());

        var result = service.signIn(identity("New@Example.com"), null);

        assertThat(result).isInstanceOf(RegistrationPrompt.class);
        RegistrationPrompt prompt = (RegistrationPrompt) result;
        assertThat(prompt.email()).isEqualTo("new@example.com");
        assertThat(prompt.provider()).isEqualTo("LinkedIn");
        verify(provisioningService, never()).createTenantWithOwner(any(), any(), any(), any(), any(), any());
    }

    @Test
    void newPersonWithCompanyGetsAWorkspaceTheyOwn() {
        User owner = new User();
        owner.setId(UUID.randomUUID());
        owner.setTenant(new Tenant());
        when(userRepository.findByEmailIgnoreCase("new@example.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode(anyString())).thenReturn("unusable-hash");
        when(provisioningService.createTenantWithOwner(eq("Acme"), eq("Name"), eq("new@example.com"),
                eq("unusable-hash"), eq(UserStatus.ACTIVE), any())).thenReturn(owner);

        service.signIn(identity("new@example.com"), "Acme");

        verify(authService).issueTokens(owner);
    }

    @Test
    void existingAccountIsSignedInAndNeverRegisteredAgain() {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setStatus(UserStatus.ACTIVE);
        when(userRepository.findByEmailIgnoreCase("maya@example.com")).thenReturn(Optional.of(user));

        service.signIn(identity("maya@example.com"), "Some Other Company");

        verify(authService).issueTokens(user);
        verify(provisioningService, never()).createTenantWithOwner(any(), any(), any(), any(), any(), any());
    }

    @Test
    void signingInActivatesAPendingInvitation() {
        User invited = new User();
        invited.setId(UUID.randomUUID());
        invited.setRole(Role.RECRUITER);
        invited.setStatus(UserStatus.INVITED);
        when(userRepository.findByEmailIgnoreCase("invitee@example.com")).thenReturn(Optional.of(invited));

        service.signIn(identity("invitee@example.com"), null);

        assertThat(invited.getStatus()).isEqualTo(UserStatus.ACTIVE);
        verify(authService).issueTokens(invited);
    }

    @Test
    void disabledAccountsCannotSignIn() {
        User disabled = new User();
        disabled.setStatus(UserStatus.DISABLED);
        when(userRepository.findByEmailIgnoreCase("gone@example.com")).thenReturn(Optional.of(disabled));

        assertThrows(InvalidCredentialsException.class, () -> service.signIn(identity("gone@example.com"), null));
        verify(authService, never()).issueTokens(any());
    }

    private static ExternalIdentity identity(String email) {
        return new ExternalIdentity("linkedin", "LinkedIn", "subject-1", email, "Name", null);
    }
}
