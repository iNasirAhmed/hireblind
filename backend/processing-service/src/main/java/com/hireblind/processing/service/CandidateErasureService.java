package com.hireblind.processing.service;

import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.IncomingMessageRepository;
import com.hireblind.processing.repository.InterviewFeedbackRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * Permanently removes everything held about one candidate, for when they ask to be forgotten.
 *
 * <p>The erasure itself is recorded in the audit log before anything is deleted, and that
 * entry names only the submission id. If the audit log cannot be written, nothing is erased.
 */
@Service
@Transactional
public class CandidateErasureService {

    private static final Logger log = LoggerFactory.getLogger(CandidateErasureService.class);

    private final SubmissionRepository submissionRepository;
    private final InterviewFeedbackRepository feedbackRepository;
    private final IncomingMessageRepository incomingMessageRepository;
    private final ResumeStorage resumeStorage;
    private final AuditClient auditClient;

    public CandidateErasureService(SubmissionRepository submissionRepository,
                                   InterviewFeedbackRepository feedbackRepository,
                                   IncomingMessageRepository incomingMessageRepository,
                                   ResumeStorage resumeStorage,
                                   AuditClient auditClient) {
        this.submissionRepository = submissionRepository;
        this.feedbackRepository = feedbackRepository;
        this.incomingMessageRepository = incomingMessageRepository;
        this.resumeStorage = resumeStorage;
        this.auditClient = auditClient;
    }

    public void erase(UUID submissionId, AuthenticatedUser user) {
        if (!user.hasAdminPrivileges()) {
            throw new AccessDeniedException("Erasing a candidate's data requires the ADMIN role");
        }
        Submission submission = user.tenantId() == null ? null
                : submissionRepository.findByIdAndTenantId(submissionId, user.tenantId()).orElse(null);
        if (submission == null) {
            throw new NoSuchElementException("Submission not found: " + submissionId);
        }

        auditClient.recordOrFail(AuditClient.Event.byUser(
                user.tenantId(), user.actorLabel(), "CANDIDATE_DATA_ERASED", "SUBMISSION", submissionId));

        // The stored resume, and the email it may have arrived in, both identify the person.
        resumeStorage.delete(submission.getResumeFilePath());
        if (submission.getSourceMessageId() != null) {
            incomingMessageRepository.findBySourceMessageId(submission.getSourceMessageId())
                    .ifPresent(incomingMessageRepository::delete);
        }

        feedbackRepository.deleteBySubmissionId(submissionId);
        submissionRepository.deleteScores(submissionId);
        submissionRepository.deleteProfiles(submissionId);
        submissionRepository.deleteAttempts(submissionId);
        // Answers, notes and stage history go with the submission.
        submissionRepository.delete(submission);

        log.info("All data for submission {} erased by user {}", submissionId, user.userId());
    }
}
