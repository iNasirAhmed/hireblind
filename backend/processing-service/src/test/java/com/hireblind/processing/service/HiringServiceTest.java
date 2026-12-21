package com.hireblind.processing.service;

import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.dto.FeedbackListResponse;
import com.hireblind.processing.dto.FeedbackRequest;
import com.hireblind.processing.entity.InterviewFeedback;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.repository.InterviewFeedbackRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HiringServiceTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final UUID CAMPAIGN = UUID.randomUUID();
    private static final UUID PHONE_SCREEN = UUID.randomUUID();
    private static final UUID TECHNICAL = UUID.randomUUID();

    @Mock private SubmissionRepository submissionRepository;
    @Mock private InterviewFeedbackRepository feedbackRepository;
    @Mock private CampaignClient campaignClient;
    @Mock private AuditClient auditClient;

    private HiringService hiringService;
    private final AuthenticatedUser recruiter = new AuthenticatedUser(UUID.randomUUID(), "recruiter@example.com", "RECRUITER", TENANT);
    private final AuthenticatedUser interviewer = new AuthenticatedUser(UUID.randomUUID(), "interviewer@example.com", "INTERVIEWER", TENANT);

    @BeforeEach
    void setUp() {
        hiringService = new HiringService(submissionRepository, feedbackRepository, campaignClient, auditClient);
        CampaignResponse campaign = new CampaignResponse();
        campaign.setId(CAMPAIGN);
        campaign.setTenantId(TENANT);
        campaign.setPipelineStages(List.of(stage(PHONE_SCREEN, "Phone screen", 0), stage(TECHNICAL, "Technical interview", 1)));
        lenient().when(campaignClient.getForTenant(CAMPAIGN, TENANT)).thenReturn(campaign);
    }

    @Test
    void aShortlistedCandidateMovesThroughTheJobsInterviewSteps() {
        Submission submission = candidate("SHORTLISTED", "PRIMARY");

        hiringService.moveToStage(submission.getId(), PHONE_SCREEN, recruiter);
        assertEquals(PHONE_SCREEN, submission.getCurrentStageId());
        assertEquals("Phone screen", submission.getCurrentStageName());

        hiringService.moveToStage(submission.getId(), TECHNICAL, recruiter);
        assertEquals("Technical interview", submission.getCurrentStageName());
        assertEquals(2, submission.getStageHistory().size());
        assertEquals(PHONE_SCREEN, submission.getStageHistory().get(1).getFromStageId());
    }

    @Test
    void onlyAShortlistedCandidateCanBeInterviewedOrHired() {
        Submission inReview = candidate("SCREENED", null);
        assertThrows(IllegalStateException.class, () -> hiringService.moveToStage(inReview.getId(), PHONE_SCREEN, recruiter));

        Submission backup = candidate("SHORTLISTED", "BUFFER");
        assertThrows(IllegalStateException.class, () -> hiringService.moveToStage(backup.getId(), PHONE_SCREEN, recruiter));
        assertThrows(IllegalStateException.class, () -> hiringService.hire(backup.getId(), recruiter));
        assertNull(backup.getCurrentStageId());
        assertNull(backup.getHiredAt());
    }

    @Test
    void aStepFromAnotherJobIsRefused() {
        Submission submission = candidate("SHORTLISTED", "PRIMARY");
        assertThrows(NoSuchElementException.class, () -> hiringService.moveToStage(submission.getId(), UUID.randomUUID(), recruiter));
        assertNull(submission.getCurrentStageId());
    }

    @Test
    void hiringEndsTheProcess() {
        Submission submission = candidate("SHORTLISTED", "PRIMARY");
        hiringService.hire(submission.getId(), recruiter);
        assertEquals("HIRED", submission.getPipelineStage());
        assertNotNull(submission.getHiredAt());
        // Someone already hired is no longer "on the shortlist".
        assertThrows(IllegalStateException.class, () -> hiringService.hire(submission.getId(), recruiter));
    }

    @Test
    void aCandidateInAnotherTenantIsNotFound() {
        UUID foreign = UUID.randomUUID();
        when(submissionRepository.findByIdAndTenantId(foreign, TENANT)).thenReturn(Optional.empty());
        assertThrows(NoSuchElementException.class, () -> hiringService.moveToStage(foreign, PHONE_SCREEN, recruiter));
        assertThrows(NoSuchElementException.class, () -> hiringService.listFeedback(foreign, interviewer));
    }

    @Test
    void anInterviewerSeesColleaguesFeedbackOnlyAfterGivingTheirOwn() {
        Submission submission = candidate("SHORTLISTED", "PRIMARY");
        InterviewFeedback fromColleague = feedback(submission.getId(), PHONE_SCREEN, UUID.randomUUID());
        when(feedbackRepository.findBySubmissionIdOrderByCreatedAtAsc(submission.getId())).thenReturn(List.of(fromColleague));

        FeedbackListResponse before = hiringService.listFeedback(submission.getId(), interviewer);
        assertTrue(before.items().isEmpty());
        assertEquals(1, before.hiddenCount());

        // A recruiter is not being asked for an independent opinion, so sees it straight away.
        assertEquals(1, hiringService.listFeedback(submission.getId(), recruiter).items().size());

        InterviewFeedback own = feedback(submission.getId(), PHONE_SCREEN, interviewer.userId());
        when(feedbackRepository.findBySubmissionIdOrderByCreatedAtAsc(submission.getId())).thenReturn(List.of(fromColleague, own));
        FeedbackListResponse after = hiringService.listFeedback(submission.getId(), interviewer);
        assertEquals(2, after.items().size());
        assertEquals(0, after.hiddenCount());
    }

    @Test
    void feedbackIsOnlyTakenForAShortlistedCandidate() {
        Submission inReview = candidate("SCREENED", null);
        FeedbackRequest request = new FeedbackRequest(PHONE_SCREEN, "YES", "Clear communicator", null);
        assertThrows(IllegalStateException.class, () -> hiringService.saveFeedback(inReview.getId(), request, interviewer));
        verify(feedbackRepository, never()).save(any());
    }

    private Submission candidate(String pipelineStage, String tier) {
        Submission submission = new Submission();
        submission.setId(UUID.randomUUID());
        submission.setTenantId(TENANT);
        submission.setCampaignId(CAMPAIGN);
        submission.setPipelineStage(pipelineStage);
        submission.setShortlistTier(tier);
        lenient().when(submissionRepository.findByIdAndTenantId(submission.getId(), TENANT)).thenReturn(Optional.of(submission));
        return submission;
    }

    private static InterviewFeedback feedback(UUID submissionId, UUID stageId, UUID authorId) {
        InterviewFeedback feedback = new InterviewFeedback();
        feedback.setSubmissionId(submissionId);
        feedback.setStageId(stageId);
        feedback.setStageName("Phone screen");
        feedback.setAuthorId(authorId);
        feedback.setAuthorEmail("someone@example.com");
        feedback.setRecommendation("YES");
        return feedback;
    }

    private static CampaignResponse.Stage stage(UUID id, String name, int order) {
        CampaignResponse.Stage stage = new CampaignResponse.Stage();
        stage.setId(id);
        stage.setName(name);
        stage.setOrderIndex(order);
        return stage;
    }
}
