package com.hireblind.processing.service;

import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.entity.ProcessingStatus;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;

@ExtendWith(MockitoExtension.class)
class ShortlistServiceTest {

    private static final UUID TENANT = UUID.randomUUID();

    @Mock private SubmissionRepository submissionRepository;
    @Mock private CampaignClient campaignClient;
    @Mock private AuditClient auditClient;
    @Mock private JavaMailSender mailSender;

    private ShortlistService shortlistService;
    private final AuthenticatedUser recruiter =
            new AuthenticatedUser(UUID.randomUUID(), "recruiter@example.com", "RECRUITER", TENANT);

    @BeforeEach
    void setUp() {
        shortlistService = new ShortlistService(submissionRepository, campaignClient, auditClient, mailSender);
    }

    @Test
    void shortlistSingleCandidateFillsPrimaryFirst() {
        UUID campaignId = UUID.randomUUID();
        Submission submission = submission(campaignId, null);
        when(campaignClient.getForTenant(campaignId, TENANT)).thenReturn(campaign(campaignId, 2, 2));
        when(submissionRepository.countByCampaignIdAndShortlistTier(campaignId, "PRIMARY")).thenReturn(1L);

        shortlistService.shortlistSingleCandidate(submission.getId(), campaignId, recruiter);

        assertEquals("SHORTLISTED", submission.getPipelineStage());
        assertEquals("PRIMARY", submission.getShortlistTier());
        assertEquals(2, submission.getShortlistPosition());
        assertEquals("recruiter@example.com", submission.getShortlistedByActorEmail());
        verify(submissionRepository, times(1)).save(submission);
    }

    @Test
    void shortlistSingleCandidateFallsBackToBuffer() {
        UUID campaignId = UUID.randomUUID();
        Submission submission = submission(campaignId, null);
        when(campaignClient.getForTenant(campaignId, TENANT)).thenReturn(campaign(campaignId, 1, 2));
        when(submissionRepository.countByCampaignIdAndShortlistTier(campaignId, "PRIMARY")).thenReturn(1L);
        when(submissionRepository.countByCampaignIdAndShortlistTier(campaignId, "BUFFER")).thenReturn(1L);

        shortlistService.shortlistSingleCandidate(submission.getId(), campaignId, recruiter);

        assertEquals("BUFFER", submission.getShortlistTier());
        assertEquals(2, submission.getShortlistPosition());
    }

    @Test
    void cannotShortlistIntoAnotherCampaign() {
        UUID campaignId = UUID.randomUUID();
        Submission submission = submission(UUID.randomUUID(), null);
        when(campaignClient.getForTenant(campaignId, TENANT)).thenReturn(campaign(campaignId, 1, 1));

        assertThrows(IllegalStateException.class,
                () -> shortlistService.shortlistSingleCandidate(submission.getId(), campaignId, recruiter));
        verify(submissionRepository, never()).save(any());
    }

    @Test
    void cannotActOnAnotherTenantsSubmission() {
        UUID foreign = UUID.randomUUID();
        when(submissionRepository.findByIdAndTenantId(foreign, TENANT)).thenReturn(Optional.empty());

        assertThrows(NoSuchElementException.class, () -> shortlistService.rejectCandidate(foreign, "no", recruiter));
    }

    @Test
    void promoteToPrimaryUsesNextFreeSlot() {
        UUID campaignId = UUID.randomUUID();
        Submission submission = submission(campaignId, "BUFFER");
        when(campaignClient.getForTenant(campaignId, TENANT)).thenReturn(campaign(campaignId, 3, 2));
        when(submissionRepository.countByCampaignIdAndShortlistTier(campaignId, "PRIMARY")).thenReturn(2L);

        shortlistService.promoteToPrimary(submission.getId(), recruiter);

        assertEquals("PRIMARY", submission.getShortlistTier());
        assertEquals(3, submission.getShortlistPosition());
    }

    private Submission submission(UUID campaignId, String tier) {
        Submission s = new Submission();
        s.setId(UUID.randomUUID());
        s.setTenantId(TENANT);
        s.setCampaignId(campaignId);
        s.setShortlistTier(tier);
        s.setPipelineStage(tier == null ? "SCREENED" : "SHORTLISTED");
        s.setProcessingStatus(ProcessingStatus.COMPLETED);
        when(submissionRepository.findByIdAndTenantId(s.getId(), TENANT)).thenReturn(Optional.of(s));
        return s;
    }

    private static CampaignResponse campaign(UUID id, int vacancies, int buffer) {
        CampaignResponse c = new CampaignResponse();
        c.setId(id);
        c.setTenantId(TENANT);
        c.setTitle("Backend Engineer");
        c.setStatus("ACTIVE");
        c.setTotalVacancies(vacancies);
        c.setBufferMultiplier(buffer);
        return c;
    }
}
