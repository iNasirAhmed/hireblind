package com.hireblind.iam.service;

import com.hireblind.iam.config.SignInProperties;
import com.hireblind.iam.dto.LoginResponse;
import com.hireblind.iam.entity.SignInCode;
import com.hireblind.iam.entity.User;
import com.hireblind.iam.entity.UserStatus;
import com.hireblind.iam.repository.SignInCodeRepository;
import com.hireblind.iam.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class EmailCodeServiceTest {

    private static final String SECRET = "test-only-hmac-secret-key-that-is-at-least-256-bits-long";
    private static final Instant NOW = Instant.parse("2026-12-21T10:00:00Z");

    @Mock private UserRepository userRepository;
    @Mock private SignInCodeRepository codeRepository;
    @Mock private AuthService authService;
    @Mock private Mailer mailer;

    private EmailCodeService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new EmailCodeService(userRepository, codeRepository, authService, mailer,
                new SignInProperties("/api", null, null), SECRET, Clock.fixed(NOW, ZoneOffset.UTC));
        user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("maya@example.com");
        user.setStatus(UserStatus.ACTIVE);
        when(mailer.isEnabled()).thenReturn(true);
        when(userRepository.findByEmailIgnoreCase("maya@example.com")).thenReturn(Optional.of(user));
        when(codeRepository.findFirstByUserIdOrderByCreatedAtDesc(user.getId())).thenReturn(Optional.empty());
    }

    /** Requests a code and returns what was stored and the digits that were emailed. */
    private Issued issue() {
        service.requestCode("Maya@Example.com");
        ArgumentCaptor<SignInCode> stored = ArgumentCaptor.forClass(SignInCode.class);
        ArgumentCaptor<String> subject = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(codeRepository).save(stored.capture());
        verify(mailer).send(eq("maya@example.com"), subject.capture(), body.capture());
        Matcher digits = Pattern.compile("\\b(\\d{6})\\b").matcher(body.getValue());
        assertThat(digits.find()).as("the email contains a 6-digit code").isTrue();
        // Subjects are logged, so the code must not be in one.
        assertThat(subject.getValue()).doesNotContainPattern("\\d{6}");
        when(codeRepository.findFirstByUserIdOrderByCreatedAtDesc(user.getId())).thenReturn(Optional.of(stored.getValue()));
        return new Issued(stored.getValue(), digits.group(1));
    }

    private record Issued(SignInCode stored, String code) {}

    @Test
    void aCodeIsEmailedAndOnlyItsHashIsKept() {
        Issued issued = issue();

        assertThat(issued.stored().getUserId()).isEqualTo(user.getId());
        assertThat(issued.stored().getCodeHash()).hasSize(64).doesNotContain(issued.code());
        assertThat(issued.stored().getExpiresAt()).isEqualTo(NOW.plus(Duration.ofMinutes(10)));
    }

    @Test
    void anAddressWithoutAnAccountGetsNothingAndNoError() {
        when(userRepository.findByEmailIgnoreCase("nobody@example.com")).thenReturn(Optional.empty());

        service.requestCode("nobody@example.com");

        verify(codeRepository, never()).save(any());
        verify(mailer, never()).send(anyString(), anyString(), anyString());
    }

    @Test
    void accountsThatMayNotSignInGetNoCode() {
        for (UserStatus status : new UserStatus[]{UserStatus.INVITED, UserStatus.DISABLED}) {
            user.setStatus(status);
            service.requestCode("maya@example.com");
        }
        verify(codeRepository, never()).save(any());
        verify(mailer, never()).send(anyString(), anyString(), anyString());
    }

    @Test
    void noCodeIsMadeWhileEmailCannotBeSent() {
        when(mailer.isEnabled()).thenReturn(false);

        assertThat(service.isAvailable()).isFalse();
        service.requestCode("maya@example.com");

        verify(codeRepository, never()).save(any());
    }

    @Test
    void aSecondCodeIsNotSentWithinSecondsOfTheFirst() {
        SignInCode justSent = new SignInCode(UUID.randomUUID(), user.getId(), "h", NOW.minusSeconds(10), NOW.plusSeconds(590));
        when(codeRepository.findFirstByUserIdOrderByCreatedAtDesc(user.getId())).thenReturn(Optional.of(justSent));

        service.requestCode("maya@example.com");

        verify(codeRepository, never()).save(any());
        verify(mailer, never()).send(anyString(), anyString(), anyString());
    }

    @Test
    void anAccountCanOnlyBeSentSoManyCodesAnHour() {
        when(codeRepository.countByUserIdAndCreatedAtAfter(user.getId(), NOW.minus(Duration.ofHours(1)))).thenReturn(10L);

        service.requestCode("maya@example.com");

        verify(codeRepository, never()).save(any());
        verify(mailer, never()).send(anyString(), anyString(), anyString());
    }

    @Test
    void theRightCodeSignsInOnceAndConfirmsTheAddress() {
        user.setStatus(UserStatus.UNVERIFIED);
        Issued issued = issue();
        LoginResponse tokens = new LoginResponse("access", "refresh", null);
        when(codeRepository.recordAttempt(eq(issued.stored().getId()), eq(5), any())).thenReturn(1);
        when(codeRepository.consume(eq(issued.stored().getId()), any())).thenReturn(1);
        when(authService.issueTokens(user)).thenReturn(tokens);

        assertThat(service.verify("maya@example.com", issued.code())).isSameAs(tokens);

        assertThat(user.getStatus()).isEqualTo(UserStatus.ACTIVE);
        verify(codeRepository).consume(eq(issued.stored().getId()), any());
    }

    @Test
    void aWrongCodeIsCountedAndRefused() {
        Issued issued = issue();
        String wrong = issued.code().equals("000000") ? "000001" : "000000";
        when(codeRepository.recordAttempt(eq(issued.stored().getId()), eq(5), any())).thenReturn(1);

        assertThrows(InvalidCredentialsException.class, () -> service.verify("maya@example.com", wrong));

        verify(codeRepository).recordAttempt(eq(issued.stored().getId()), eq(5), any());
        verify(codeRepository, never()).consume(any(), any());
        verify(authService, never()).issueTokens(any());
    }

    @Test
    void evenTheRightCodeIsRefusedOnceItIsUsedUpExpiredOrSpent() {
        Issued issued = issue();
        // The database refuses to count another guess: too many already, expired, or already used.
        when(codeRepository.recordAttempt(any(), anyInt(), any())).thenReturn(0);

        assertThrows(InvalidCredentialsException.class, () -> service.verify("maya@example.com", issued.code()));

        verify(codeRepository, never()).consume(any(), any());
        verify(authService, never()).issueTokens(any());
    }

    @Test
    void twoRequestsWithTheSameCodeCannotBothSignIn() {
        Issued issued = issue();
        when(codeRepository.recordAttempt(any(), anyInt(), any())).thenReturn(1);
        // Another request used the code first.
        when(codeRepository.consume(any(), any())).thenReturn(0);

        assertThrows(InvalidCredentialsException.class, () -> service.verify("maya@example.com", issued.code()));
        verify(authService, never()).issueTokens(any());
    }

    @Test
    void aCodeOnlyWorksForTheAccountItWasSentTo() {
        Issued issued = issue();
        User other = new User();
        other.setId(UUID.randomUUID());
        other.setEmail("omar@example.com");
        other.setStatus(UserStatus.ACTIVE);
        when(userRepository.findByEmailIgnoreCase("omar@example.com")).thenReturn(Optional.of(other));
        // Even if the same stored row were somehow looked up for another account, the hash would not match.
        when(codeRepository.findFirstByUserIdOrderByCreatedAtDesc(other.getId())).thenReturn(Optional.of(issued.stored()));
        when(codeRepository.recordAttempt(any(), anyInt(), any())).thenReturn(1);

        assertThrows(InvalidCredentialsException.class, () -> service.verify("omar@example.com", issued.code()));
        verify(authService, never()).issueTokens(any());
    }

    @Test
    void anUnknownAddressAndAMissingCodeGetTheSameAnswerAsAWrongCode() {
        when(userRepository.findByEmailIgnoreCase("nobody@example.com")).thenReturn(Optional.empty());

        String unknown = assertThrows(InvalidCredentialsException.class,
                () -> service.verify("nobody@example.com", "123456")).getMessage();
        String neverAsked = assertThrows(InvalidCredentialsException.class,
                () -> service.verify("maya@example.com", "123456")).getMessage();

        assertThat(unknown).isEqualTo(neverAsked);
        verify(codeRepository, never()).recordAttempt(any(), anyInt(), any());
    }
}
