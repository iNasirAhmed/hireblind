package com.hireblind.processing.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.processing.dto.ApplicationRequest;
import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.dto.SubmissionResponse;
import com.hireblind.processing.entity.ProcessingStatus;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.AnonymizedProfileRepository;
import com.hireblind.processing.repository.CandidateNoteRepository;
import com.hireblind.processing.repository.ScoringResultRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.security.NarrativeNeutralizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.springframework.security.access.AccessDeniedException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SubmissionServicePrivacyTest {

    private static final UUID TENANT = UUID.randomUUID();

    @TempDir
    Path storageDir;

    private SubmissionRepository submissionRepository;
    private CampaignClient campaignClient;
    private AuditClient auditClient;
    private Mailer mailer;
    private SubmissionService submissionService;

    @BeforeEach
    void setUp() {
        submissionRepository = mock(SubmissionRepository.class);
        campaignClient = mock(CampaignClient.class);
        auditClient = mock(AuditClient.class);
        mailer = mock(Mailer.class);
        submissionService = new SubmissionService(
                submissionRepository,
                mock(AnonymizedProfileRepository.class),
                mock(ScoringResultRepository.class),
                mock(CandidateNoteRepository.class),
                campaignClient,
                auditClient,
                new ResumeStorage(storageDir.toString()),
                new NarrativeNeutralizer(),
                new ObjectMapper(),
                new DocumentParsingService(new ResumeStorage(storageDir.toString())),
                mailer);
    }

    @Test
    void anUploadedResumeMustBeAReadablePdfOrWordFile() {
        UUID campaignId = UUID.randomUUID();
        CampaignResponse campaign = new CampaignResponse();
        campaign.setId(campaignId);
        campaign.setTenantId(TENANT);
        campaign.setStatus("ACTIVE");
        when(campaignClient.findById(campaignId)).thenReturn(Optional.of(campaign));

        var image = new SubmissionService.ResumeUpload(new byte[] {1, 2, 3}, "photo.png", "image/png");
        assertThrows(IllegalArgumentException.class, () -> submissionService.processApplication(application(campaignId), image));

        var notReallyAPdf = new SubmissionService.ResumeUpload("just some bytes".getBytes(), "cv.pdf", "application/pdf");
        assertThrows(IllegalArgumentException.class, () -> submissionService.processApplication(application(campaignId), notReallyAPdf));

        verify(submissionRepository, org.mockito.Mockito.never()).save(any(Submission.class));
    }

    @Test
    void anApplicationNeedsAResumeFileOrALink() {
        UUID campaignId = UUID.randomUUID();
        CampaignResponse campaign = new CampaignResponse();
        campaign.setId(campaignId);
        campaign.setTenantId(TENANT);
        campaign.setStatus("ACTIVE");
        when(campaignClient.findById(campaignId)).thenReturn(Optional.of(campaign));

        ApplicationRequest noResume = new ApplicationRequest(campaignId, "alex@example.com", "Alex Candidate", null, null, java.util.List.of());
        assertThrows(IllegalArgumentException.class, () -> submissionService.processApplication(noResume));
    }

    @Test
    void theApplicantIsEmailedAConfirmation() {
        UUID campaignId = UUID.randomUUID();
        CampaignResponse campaign = new CampaignResponse();
        campaign.setId(campaignId);
        campaign.setTenantId(TENANT);
        campaign.setTitle("Backend Engineer");
        campaign.setStatus("ACTIVE");
        when(campaignClient.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(submissionRepository.save(any(Submission.class))).thenAnswer(inv -> {
            Submission s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });

        submissionService.processApplication(application(campaignId));

        verify(mailer).send(org.mockito.ArgumentMatchers.eq("alex@example.com"),
                org.mockito.ArgumentMatchers.contains("Backend Engineer"), org.mockito.ArgumentMatchers.anyString());
    }

    @Test
    void unrevealedSubmissionMasksDirectPiiAndUrlsEvenForAdmins() {
        Submission submission = stored(ProcessingStatus.COMPLETED);

        SubmissionResponse response = submissionService.getById(submission.getId(), user("ADMIN"));

        assertNull(response.candidateName());
        assertNull(response.candidateEmail());
        assertNull(response.phone());
        assertNull(response.linkedinUrl());
        assertNull(response.resumeUrl());
        assertTrue(response.extractedUrlsJson().contains("[REDACTED]"));
        assertFalse(response.extractedUrlsJson().contains("alex-candidate"));
    }

    @Test
    void revealedSubmissionShowsPiiToOwner() {
        Submission submission = stored(ProcessingStatus.REVEALED);

        SubmissionResponse response = submissionService.getById(submission.getId(), user("OWNER"));

        assertEquals("Alex Candidate", response.candidateName());
        assertEquals("alex@example.com", response.candidateEmail());
        assertEquals("INSTRUCTION_OVERRIDE", response.flagReason());
    }

    @Test
    void revealedSubmissionStaysMaskedForRecruiters() {
        Submission submission = stored(ProcessingStatus.REVEALED);

        SubmissionResponse response = submissionService.getById(submission.getId(), user("RECRUITER"));

        assertNull(response.candidateName());
        assertNull(response.flagReason());
    }

    @Test
    void anotherTenantsSubmissionIsNotFound() {
        UUID foreign = UUID.randomUUID();
        when(submissionRepository.findByIdAndTenantId(foreign, TENANT)).thenReturn(Optional.empty());

        assertThrows(NoSuchElementException.class, () -> submissionService.getById(foreign, user("ADMIN")));
        assertThrows(NoSuchElementException.class, () -> submissionService.reveal(foreign, user("ADMIN")));
    }

    @Test
    void revealIsRefusedWhenItCannotBeAudited() {
        Submission submission = stored(ProcessingStatus.COMPLETED);
        doThrow(new AuditUnavailableException("down")).when(auditClient).recordOrFail(any());

        assertThrows(AuditUnavailableException.class, () -> submissionService.reveal(submission.getId(), user("ADMIN")));
        assertEquals(ProcessingStatus.COMPLETED, submission.getProcessingStatus());
    }

    @Test
    void revealRequiresAdminPrivileges() {
        Submission submission = stored(ProcessingStatus.COMPLETED);
        assertThrows(AccessDeniedException.class, () -> submissionService.reveal(submission.getId(), user("RECRUITER")));
    }

    @Test
    void resumeDownloadRequiresReveal() {
        Submission submission = stored(ProcessingStatus.COMPLETED);
        assertThrows(AccessDeniedException.class, () -> submissionService.downloadResume(submission.getId(), user("ADMIN")));
    }

    @Test
    void resumeDownloadNeverReadsOutsideStorage() throws Exception {
        Submission submission = stored(ProcessingStatus.REVEALED);
        Path outside = Files.createTempFile("not-a-resume", ".txt");
        submission.setResumeFilePath(outside.toString());

        assertTrue(submissionService.downloadResume(submission.getId(), user("ADMIN")).isEmpty());

        submission.setResumeFilePath(storageDir.resolve("../../etc/passwd").toString());
        assertTrue(submissionService.downloadResume(submission.getId(), user("ADMIN")).isEmpty());
        verify(auditClient, never()).recordOrFail(any());
    }

    @Test
    void revealedResumeDownloadIsAuditedAndFilenameSanitised() throws Exception {
        Submission submission = stored(ProcessingStatus.REVEALED);
        Path file = Files.writeString(storageDir.resolve(UUID.randomUUID() + ".pdf"), "resume");
        submission.setResumeFilePath(file.toString());
        submission.setResumeOriginalFilename("Alex Candidate Resume.pdf");
        submission.setResumeContentType("application/pdf");

        var download = submissionService.downloadResume(submission.getId(), user("ADMIN"));

        assertTrue(download.isPresent());
        assertTrue(download.get().headers().getFirst("Content-Disposition").contains("Alex_Candidate_Resume.pdf"));
        verify(auditClient).recordOrFail(any());
    }

    @Test
    void applicationsAreOnlyAcceptedForActiveCampaignsAndInheritTheirTenant() {
        UUID campaignId = UUID.randomUUID();
        CampaignResponse campaign = new CampaignResponse();
        campaign.setId(campaignId);
        campaign.setTenantId(TENANT);
        campaign.setStatus("ACTIVE");
        when(campaignClient.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(submissionRepository.save(any(Submission.class))).thenAnswer(inv -> {
            Submission s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });

        submissionService.processApplication(application(campaignId));

        ArgumentCaptor<Submission> saved = ArgumentCaptor.forClass(Submission.class);
        verify(submissionRepository).save(saved.capture());
        assertEquals(TENANT, saved.getValue().getTenantId());
        assertEquals("https://example.com/cv.pdf", saved.getValue().getResumeUrl());
        assertNull(saved.getValue().getResumeFilePath());

        campaign.setStatus("DRAFT");
        assertThrows(NoSuchElementException.class, () -> submissionService.processApplication(application(campaignId)));
    }

    private Submission stored(ProcessingStatus status) {
        Submission submission = new Submission();
        submission.setId(UUID.randomUUID());
        submission.setTenantId(TENANT);
        submission.setCampaignId(UUID.randomUUID());
        submission.setCandidateLabel("Candidate 7F3K9Q");
        submission.setReceivedAt(Instant.now());
        submission.setProcessingStatus(status);
        submission.setRawCandidateName("Alex Candidate");
        submission.setRawCandidateEmail("alex@example.com");
        submission.setPhone("555-0101");
        submission.setLinkedinUrl("https://linkedin.com/in/alex-candidate");
        submission.setExtractedUrlsJson("[{\"platform\":\"LinkedIn\",\"url\":\"https://linkedin.com/in/alex-candidate\"}]");
        submission.setFlagReason("INSTRUCTION_OVERRIDE");
        submission.setFlaggedSuspicious(true);
        when(submissionRepository.findByIdAndTenantId(submission.getId(), TENANT)).thenReturn(Optional.of(submission));
        return submission;
    }

    private static AuthenticatedUser user(String role) {
        return new AuthenticatedUser(UUID.randomUUID(), role.toLowerCase() + "@example.com", role, TENANT);
    }

    private static ApplicationRequest application(UUID campaignId) {
        return new ApplicationRequest(campaignId, "Alex@Example.com", "Alex Candidate", null,
                "https://example.com/cv.pdf", List.of());
    }
}
