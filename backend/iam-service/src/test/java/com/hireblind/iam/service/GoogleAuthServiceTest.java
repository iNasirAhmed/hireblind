package com.hireblind.iam.service;

import com.hireblind.iam.dto.GoogleAuthRequest;
import com.hireblind.iam.dto.GoogleRegistrationPrompt;
import com.hireblind.iam.dto.GoogleUserInfo;
import com.hireblind.iam.entity.Role;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GoogleAuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private GoogleIdentityClient googleIdentityClient;
    @Mock private AccountProvisioningService provisioningService;
    @Mock private AuthService authService;
    @Mock private PasswordEncoder passwordEncoder;

    private GoogleAuthService service;

    @BeforeEach
    void setUp() {
        service = new GoogleAuthService(userRepository, googleIdentityClient, provisioningService, authService, passwordEncoder);
    }

    @Test
    void newUserWithoutCompanyIsAskedToRegister() {
        when(googleIdentityClient.resolve("tok")).thenReturn(profile("new@example.com"));
        when(userRepository.findByEmailIgnoreCase("new@example.com")).thenReturn(Optional.empty());

        var result = service.authenticateWithGoogle(new GoogleAuthRequest("tok", null));

        assertThat(result).isInstanceOf(GoogleRegistrationPrompt.class);
    }

    @Test
    void googleSignInActivatesAPendingInvitation() {
        User invited = new User();
        invited.setId(UUID.randomUUID());
        invited.setRole(Role.RECRUITER);
        invited.setStatus(UserStatus.INVITED);
        when(googleIdentityClient.resolve("tok")).thenReturn(profile("invitee@example.com"));
        when(userRepository.findByEmailIgnoreCase("invitee@example.com")).thenReturn(Optional.of(invited));

        service.authenticateWithGoogle(new GoogleAuthRequest("tok", null));

        assertThat(invited.getStatus()).isEqualTo(UserStatus.ACTIVE);
        verify(authService).issueTokens(invited);
    }

    @Test
    void disabledAccountsCannotSignIn() {
        User disabled = new User();
        disabled.setStatus(UserStatus.DISABLED);
        when(googleIdentityClient.resolve("tok")).thenReturn(profile("gone@example.com"));
        when(userRepository.findByEmailIgnoreCase("gone@example.com")).thenReturn(Optional.of(disabled));

        assertThrows(InvalidCredentialsException.class,
                () -> service.authenticateWithGoogle(new GoogleAuthRequest("tok", null)));
    }

    private static GoogleUserInfo profile(String email) {
        return new GoogleUserInfo(email, "Name", "Given", "Family", null, true);
    }
}
