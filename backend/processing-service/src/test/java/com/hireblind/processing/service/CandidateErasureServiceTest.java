package com.hireblind.processing.service;

import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.IncomingMessageRepository;
import com.hireblind.processing.repository.InterviewFeedbackRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CandidateErasureServiceTest {

    private static final UUID TENANT = UUID.randomUUID();

    @Mock private SubmissionRepository submissionRepository;
    @Mock private InterviewFeedbackRepository feedbackRepository;
    @Mock private IncomingMessageRepository incomingMessageRepository;
    @Mock private AuditClient auditClient;
    @TempDir Path storageDir;

    private CandidateErasureService service;
    private ResumeStorage storage;
    private final AuthenticatedUser admin = new AuthenticatedUser(UUID.randomUUID(), "admin@example.com", "ADMIN", TENANT);
    private final AuthenticatedUser recruiter = new AuthenticatedUser(UUID.randomUUID(), "recruiter@example.com", "RECRUITER", TENANT);

    @BeforeEach
    void setUp() {
        storage = new ResumeStorage(storageDir.toString());
        service = new CandidateErasureService(submissionRepository, feedbackRepository, incomingMessageRepository, storage, auditClient);
    }

    @Test
    void erasingRemovesTheRecordsAndTheResumeFileAfterTheAuditEntryIsWritten() throws Exception {
        Path resume = storage.store(UUID.randomUUID().toString(), ".pdf", new byte[] {1, 2, 3});
        Submission submission = stored();
        submission.setResumeFilePath(resume.toString());
        when(submissionRepository.findByIdAndTenantId(submission.getId(), TENANT)).thenReturn(Optional.of(submission));

        service.erase(submission.getId(), admin);

        InOrder order = inOrder(auditClient, submissionRepository);
        order.verify(auditClient).recordOrFail(any());
        order.verify(submissionRepository).deleteScores(submission.getId());
        order.verify(submissionRepository).delete(submission);
        verify(feedbackRepository).deleteBySubmissionId(submission.getId());
        assertFalse(Files.exists(resume));
    }

    @Test
    void nothingIsErasedIfTheAuditLogCannotBeWritten() throws Exception {
        Path resume = storage.store(UUID.randomUUID().toString(), ".pdf", new byte[] {1, 2, 3});
        Submission submission = stored();
        submission.setResumeFilePath(resume.toString());
        when(submissionRepository.findByIdAndTenantId(submission.getId(), TENANT)).thenReturn(Optional.of(submission));
        doThrow(new AuditUnavailableException("audit down")).when(auditClient).recordOrFail(any());

        assertThrows(AuditUnavailableException.class, () -> service.erase(submission.getId(), admin));

        verify(submissionRepository, never()).delete(any(Submission.class));
        assertTrue(Files.exists(resume));
    }

    @Test
    void onlyAdminsMayEraseAndOnlyWithinTheirOwnTenant() {
        assertThrows(AccessDeniedException.class, () -> service.erase(UUID.randomUUID(), recruiter));

        UUID foreign = UUID.randomUUID();
        when(submissionRepository.findByIdAndTenantId(foreign, TENANT)).thenReturn(Optional.empty());
        assertThrows(NoSuchElementException.class, () -> service.erase(foreign, admin));
        verify(auditClient, never()).recordOrFail(any());
    }

    private static Submission stored() {
        Submission submission = new Submission();
        submission.setId(UUID.randomUUID());
        submission.setTenantId(TENANT);
        return submission;
    }
}
