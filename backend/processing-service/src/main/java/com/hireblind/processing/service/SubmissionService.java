package com.hireblind.processing.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.processing.dto.AnonymizedProfileResponse;
import com.hireblind.processing.dto.AnswerResponse;
import com.hireblind.processing.dto.PageResponse;
import com.hireblind.processing.dto.ApplicationRequest;
import com.hireblind.processing.dto.CampaignResponse;
import com.hireblind.processing.dto.CandidateNoteDto;
import com.hireblind.processing.dto.RevealResponse;
import com.hireblind.processing.dto.ScoringResultResponse;
import com.hireblind.processing.dto.SubmissionResponse;
import com.hireblind.processing.entity.AnonymizedProfile;
import com.hireblind.processing.entity.CandidateNote;
import com.hireblind.processing.entity.ProcessingStatus;
import com.hireblind.processing.entity.ScoringResult;
import com.hireblind.processing.entity.Submission;
import com.hireblind.processing.entity.SubmissionAnswer;
import com.hireblind.processing.repository.AnonymizedProfileRepository;
import com.hireblind.processing.repository.CandidateNoteRepository;
import com.hireblind.processing.repository.ScoringResultRepository;
import com.hireblind.processing.repository.SubmissionRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.security.NarrativeNeutralizer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

/**
 * Recruiter-facing submission queries, public applications, identity reveal and notes.
 *
 * <p>Every user-facing operation is scoped to the caller's tenant; a submission belonging to
 * another tenant is reported as not found. Raw PII is only returned to OWNER/ADMIN users and
 * only after an explicit, audited reveal.
 */
@Service
@Transactional
public class SubmissionService {

    private static final Logger log = LoggerFactory.getLogger(SubmissionService.class);
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {};
    private static final TypeReference<Map<String, Object>> JSON_OBJECT = new TypeReference<>() {};

    private final SubmissionRepository submissionRepository;
    private final AnonymizedProfileRepository profileRepository;
    private final ScoringResultRepository scoringRepository;
    private final CandidateNoteRepository noteRepository;
    private final CampaignClient campaignClient;
    private final AuditClient auditClient;
    private final ResumeStorage resumeStorage;
    /** Applied on read as well as on write, so summaries stored before the rule existed are covered. */
    private final NarrativeNeutralizer neutralizer;
    private final ObjectMapper objectMapper;
    private final DocumentParsingService documentParsingService;
    private final Mailer mailer;

    public record ResumeDownload(Resource resource, HttpHeaders headers, MediaType mediaType) {}

    /** A resume file sent with a public application. */
    public record ResumeUpload(byte[] bytes, String filename, String contentType) {}

    private static final long MAX_RESUME_BYTES = 5L * 1024 * 1024;
    private static final int MAX_PAGE_SIZE = 100;

    public SubmissionService(SubmissionRepository submissionRepository,
                             AnonymizedProfileRepository profileRepository,
                             ScoringResultRepository scoringRepository,
                             CandidateNoteRepository noteRepository,
                             CampaignClient campaignClient,
                             AuditClient auditClient,
                             ResumeStorage resumeStorage,
                             NarrativeNeutralizer neutralizer,
                             ObjectMapper objectMapper,
                             DocumentParsingService documentParsingService,
                             Mailer mailer) {
        this.submissionRepository = submissionRepository;
        this.profileRepository = profileRepository;
        this.scoringRepository = scoringRepository;
        this.noteRepository = noteRepository;
        this.campaignClient = campaignClient;
        this.auditClient = auditClient;
        this.resumeStorage = resumeStorage;
        this.neutralizer = neutralizer;
        this.objectMapper = objectMapper;
        this.documentParsingService = documentParsingService;
        this.mailer = mailer;
    }

    // ── Queries ──────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<SubmissionResponse> list(AuthenticatedUser user, UUID campaignId) {
        if (user.tenantId() == null) {
            return List.of();
        }
        List<Submission> submissions;
        if (campaignId != null) {
            campaignClient.getForTenant(campaignId, user.tenantId());
            submissions = submissionRepository.findByCampaignIdOrderByMatchScoreDesc(campaignId);
        } else {
            submissions = submissionRepository.findByTenantIdOrderByReceivedAtDesc(user.tenantId());
        }
        return submissions.stream()
                .filter(s -> user.tenantId().equals(s.getTenantId()))
                .map(s -> toResponse(s, user))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SubmissionResponse> listUnassigned(AuthenticatedUser user) {
        if (user.tenantId() == null) {
            return List.of();
        }
        return submissionRepository.findByTenantIdAndCampaignIdIsNullOrderByReceivedAtDesc(user.tenantId()).stream()
                .map(s -> toResponse(s, user))
                .toList();
    }

    /**
     * One page of the tenant's candidates, filtered and sorted in the database. Used by the
     * candidates list, which must stay fast however many people have applied.
     *
     * @param stage one of SCREENED, PRIMARY, BUFFER, REJECTED, HIRED, or null for any
     * @param sort  "score" for best match first; anything else is newest first
     */
    @Transactional(readOnly = true)
    public PageResponse<SubmissionResponse> search(AuthenticatedUser user, String query, UUID campaignId, boolean unmatched,
                                                   String stage, String sort, int page, int size) {
        if (user.tenantId() == null) {
            return new PageResponse<>(List.of(), 0, 0, size);
        }
        Specification<Submission> spec = (root, q, cb) -> cb.equal(root.get("tenantId"), user.tenantId());
        if (campaignId != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("campaignId"), campaignId));
        } else if (unmatched) {
            spec = spec.and((root, q, cb) -> cb.isNull(root.get("campaignId")));
        }
        if (query != null && !query.isBlank()) {
            String pattern = "%" + query.trim().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            spec = spec.and((root, q, cb) -> cb.like(cb.lower(root.get("candidateLabel")), pattern, '\\'));
        }
        if (stage != null && !stage.isBlank()) {
            spec = spec.and(stageFilter(stage));
        }

        boolean byScore = "score".equals(sort);
        if (byScore) {
            // Best match first, with unscored candidates at the end. The ordering is written here
            // because the paging sort cannot express "nulls last"; the count query is left alone.
            spec = spec.and((root, q, cb) -> {
                if (q.getResultType() != Long.class && q.getResultType() != long.class) {
                    q.orderBy(cb.desc(cb.coalesce(root.get("matchScore"), new BigDecimal(-1))), cb.desc(root.get("receivedAt")));
                }
                return cb.conjunction();
            });
        }
        int pageSize = Math.max(1, Math.min(MAX_PAGE_SIZE, size));
        Sort order = byScore ? Sort.unsorted() : Sort.by(Sort.Order.desc("receivedAt"));
        Page<Submission> result = submissionRepository.findAll(spec, PageRequest.of(Math.max(0, page), pageSize, order));
        return new PageResponse<>(
                result.getContent().stream().map(s -> toResponse(s, user)).toList(),
                result.getTotalElements(), result.getNumber(), pageSize);
    }

    /** The same stage names the web app shows; shortlisted candidates are split by tier. */
    private static Specification<Submission> stageFilter(String stage) {
        return (root, q, cb) -> switch (stage) {
            case "PRIMARY", "BUFFER" -> cb.and(
                    cb.equal(root.get("pipelineStage"), "SHORTLISTED"), cb.equal(root.get("shortlistTier"), stage));
            case "REJECTED", "HIRED" -> cb.equal(root.get("pipelineStage"), stage);
            case "SCREENED" -> cb.not(root.get("pipelineStage").in("SHORTLISTED", "REJECTED", "HIRED"));
            default -> cb.disjunction();
        };
    }

    /** What the candidate wrote in answer to the job's application questions. */
    @Transactional(readOnly = true)
    public List<AnswerResponse> getAnswers(UUID submissionId, AuthenticatedUser user) {
        return findInTenant(submissionId, user).getAnswers().stream()
                .map(answer -> new AnswerResponse(answer.getQuestionId(), neutralizer.neutralize(answer.getAnswerText())))
                .toList();
    }

    @Transactional(readOnly = true)
    public SubmissionResponse getById(UUID id, AuthenticatedUser user) {
        return toResponse(findInTenant(id, user), user);
    }

    @Transactional(readOnly = true)
    public AnonymizedProfileResponse getProfile(UUID submissionId, AuthenticatedUser user) {
        findInTenant(submissionId, user);
        AnonymizedProfile profile = profileRepository.findBySubmissionId(submissionId)
                .orElseThrow(() -> new NoSuchElementException("Profile not found for submission: " + submissionId));
        return new AnonymizedProfileResponse(
                profile.getId(), profile.getSubmissionId(), neutralizer.neutralize(profile.getNormalizedResumeText()),
                readJson(profile.getExtractedSkillsJson(), STRING_LIST, List.of()),
                neutralizer.neutralize(profile.getExperienceSummary()),
                neutralizer.neutralize(profile.getEducationSummaryRedacted()),
                readJson(profile.getPiiRedactionSummaryJson(), JSON_OBJECT, Map.of()),
                profile.getConfidenceScore(), profile.getCreatedAt());
    }

    @Transactional(readOnly = true)
    public ScoringResultResponse getScore(UUID submissionId, AuthenticatedUser user) {
        findInTenant(submissionId, user);
        ScoringResult score = scoringRepository.findBySubmissionId(submissionId)
                .orElseThrow(() -> new NoSuchElementException("Score not found for submission: " + submissionId));
        return new ScoringResultResponse(
                score.getId(), score.getSubmissionId(), score.getCampaignId(),
                score.getScoreValue(), score.getRankPosition(),
                readJson(score.getExplainabilityTagsJson(), STRING_LIST, List.of()),
                readJson(score.getMatchedSkillsJson(), STRING_LIST, List.of()),
                readJson(score.getMissingSkillsJson(), STRING_LIST, List.of()),
                score.getExperienceYearsMatch(), neutralizer.neutralize(score.getSummaryReason()),
                score.getLlmModelName(), score.getCreatedAt());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getStats(AuthenticatedUser user) {
        UUID tenantId = user.tenantId();
        Map<String, Object> stats = new LinkedHashMap<>();
        if (tenantId == null) {
            stats.put("TOTAL", 0L);
            return stats;
        }

        stats.put("TOTAL", submissionRepository.countByTenantId(tenantId));
        for (ProcessingStatus status : ProcessingStatus.values()) {
            stats.put(status.name(), submissionRepository.countByTenantIdAndProcessingStatus(tenantId, status));
        }

        Instant now = Instant.now();
        stats.put("applicationsToday", submissionRepository.countByTenantIdAndReceivedAtAfter(tenantId, now.minus(1, ChronoUnit.DAYS)));
        stats.put("applicationsWeekly", submissionRepository.countByTenantIdAndReceivedAtAfter(tenantId, now.minus(7, ChronoUnit.DAYS)));
        stats.put("applicationsMonthly", submissionRepository.countByTenantIdAndReceivedAtAfter(tenantId, now.minus(30, ChronoUnit.DAYS)));
        stats.put("applicationsYearly", submissionRepository.countByTenantIdAndReceivedAtAfter(tenantId, now.minus(365, ChronoUnit.DAYS)));

        Map<String, Long> stateMap = new LinkedHashMap<>();
        for (Object[] row : submissionRepository.countByState(tenantId)) {
            stateMap.put((String) row[0], (Long) row[1]);
        }
        stats.put("stateStats", stateMap);

        Map<String, Long> campaignMap = new LinkedHashMap<>();
        for (Object[] row : submissionRepository.countByCampaign(tenantId)) {
            campaignMap.put(row[0].toString(), (Long) row[1]);
        }
        stats.put("campaignStats", campaignMap);
        return stats;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCampaignStats(UUID campaignId, AuthenticatedUser user) {
        campaignClient.getForTenant(campaignId, user.tenantId());
        Instant now = Instant.now();
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("dailyCount", countSince(user.tenantId(), campaignId, now.minus(1, ChronoUnit.DAYS)));
        stats.put("weeklyCount", countSince(user.tenantId(), campaignId, now.minus(7, ChronoUnit.DAYS)));
        stats.put("monthlyCount", countSince(user.tenantId(), campaignId, now.minus(30, ChronoUnit.DAYS)));
        stats.put("yearlyCount", countSince(user.tenantId(), campaignId, now.minus(365, ChronoUnit.DAYS)));
        return stats;
    }

    // ── Public applications ──────────────────────────────────────────────────

    /** An application with a link to the resume and no file. It is stored but cannot be scored. */
    public void processApplication(ApplicationRequest request) {
        processApplication(request, null);
    }

    /**
     * Records an application submitted through the public job page. The campaign must exist
     * and be ACTIVE; the submission inherits the campaign's tenant.
     *
     * <p>When a resume file is sent with it, the file is stored and its text is read here; the
     * application is then scored in the background (see {@link ApplicationScoringService}), so
     * the applicant gets an answer immediately. Without a file there must at least be a link.
     */
    public void processApplication(ApplicationRequest request, ResumeUpload resume) {
        CampaignResponse campaign = campaignClient.findById(request.campaignId())
                .filter(CampaignResponse::isActive)
                .orElseThrow(() -> new NoSuchElementException("This job is not accepting applications"));

        boolean hasLink = request.resumeUrl() != null && !request.resumeUrl().isBlank();
        if (resume == null && !hasLink) {
            throw new IllegalArgumentException("Upload your resume, or give a link to it");
        }

        Submission sub = new Submission();
        sub.setTenantId(campaign.getTenantId());
        sub.setCampaignId(campaign.getId());
        sub.setReceivedAt(Instant.now());
        sub.setRawCandidateName(request.candidateName().trim());
        sub.setRawCandidateEmail(request.candidateEmail().trim().toLowerCase(Locale.ROOT));
        sub.setPhone(request.candidatePhone());
        if (hasLink) {
            // An external link supplied by the applicant. It is never treated as a server file path.
            sub.setResumeUrl(request.resumeUrl().trim());
        }
        sub.setCandidateLabel(CandidateReference.newLabel());
        sub.setProcessingStatus(ProcessingStatus.RECEIVED);
        if (resume != null) {
            attachResume(sub, resume);
        }

        if (request.answers() != null) {
            for (ApplicationRequest.AnswerDto ans : request.answers()) {
                SubmissionAnswer answer = new SubmissionAnswer();
                answer.setSubmission(sub);
                answer.setQuestionId(ans.questionId());
                answer.setAnswerText(ans.answerText());
                sub.getAnswers().add(answer);
            }
        }

        sub = submissionRepository.save(sub);
        log.info("Application {} received for campaign {} ({})", sub.getId(), campaign.getId(), resume != null ? "resume uploaded" : "link only");
        auditClient.record(AuditClient.Event.bySystem(sub.getTenantId(), "SUBMISSION_RECEIVED", "SUBMISSION", sub.getId()));

        mailer.send(sub.getRawCandidateEmail(), "We received your application for " + campaign.getTitle(),
                "Hello " + sub.getRawCandidateName() + ",\n\n"
                        + "Thank you for applying for " + campaign.getTitle() + ". Your application has been received.\n\n"
                        + "It is reviewed blind: the hiring team sees your skills and experience, not your name or "
                        + "contact details. Those are shown to them only if they decide to get in touch.\n\n"
                        + "You do not need to do anything else. If you are shortlisted, the company will contact you at this address.\n\n"
                        + "HireBlind");
    }

    /** Checks an uploaded resume, reads its text, stores the file and records both on the submission. */
    private void attachResume(Submission sub, ResumeUpload resume) {
        String filename = resume.filename() == null ? "" : resume.filename();
        String extension = filename.contains(".") ? filename.substring(filename.lastIndexOf('.')).toLowerCase(Locale.ROOT) : "";
        if (!extension.equals(".pdf") && !extension.equals(".docx")) {
            throw new IllegalArgumentException("Upload your resume as a PDF or a Word (.docx) file");
        }
        if (resume.bytes() == null || resume.bytes().length == 0) {
            throw new IllegalArgumentException("The resume file is empty");
        }
        if (resume.bytes().length > MAX_RESUME_BYTES) {
            throw new IllegalArgumentException("The resume file is larger than 5 MB");
        }

        String text = documentParsingService.parseDocument(resume.bytes(), filename);
        // The parser reports problems in square brackets instead of throwing.
        if (text == null || text.isBlank() || text.startsWith("[Document")) {
            throw new IllegalArgumentException(
                    "We could not read any text in that file. Upload a PDF with selectable text, or a Word document");
        }

        try {
            Path stored = resumeStorage.store(UUID.randomUUID().toString(), extension, resume.bytes());
            sub.setResumeFilePath(stored.toString());
        } catch (java.io.IOException e) {
            throw new IllegalStateException("The resume could not be saved. Please try again");
        }
        sub.setResumeOriginalFilename(safeFilename(filename));
        sub.setResumeFileSizeBytes((long) resume.bytes().length);
        sub.setResumeContentType(extension.equals(".pdf") ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        sub.setAttachmentCount(1);
        sub.setExtractedText(text);
    }

    // ── Privacy-sensitive actions ────────────────────────────────────────────

    /**
     * Reveals a candidate's identity. OWNER/ADMIN only. The reveal is audited first: if the
     * audit event cannot be recorded, nothing is revealed.
     */
    public RevealResponse reveal(UUID submissionId, AuthenticatedUser user) {
        requireAdmin(user, "Revealing identities requires the ADMIN role");
        Submission sub = findInTenant(submissionId, user);

        auditClient.recordOrFail(AuditClient.Event.byUser(
                user.tenantId(), user.actorLabel(), "IDENTITY_REVEALED", "SUBMISSION", submissionId));

        if (sub.getProcessingStatus() != ProcessingStatus.REVEALED) {
            sub.setProcessingStatus(ProcessingStatus.REVEALED);
            log.info("Identity revealed for submission {} by user {}", submissionId, user.userId());
        }
        return new RevealResponse(sub.getRawCandidateName(), sub.getRawCandidateEmail());
    }

    @Transactional(readOnly = true)
    public Optional<ResumeDownload> downloadResume(UUID submissionId, AuthenticatedUser user) {
        requireAdmin(user, "Resume download requires the ADMIN role");
        Submission submission = findInTenant(submissionId, user);

        if (submission.getProcessingStatus() != ProcessingStatus.REVEALED) {
            throw new AccessDeniedException("Identity must be revealed before resume download");
        }

        Optional<Path> path = resumeStorage.resolveStoredFile(submission.getResumeFilePath());
        if (path.isEmpty()) {
            return Optional.empty();
        }

        auditClient.recordOrFail(AuditClient.Event.byUser(
                user.tenantId(), user.actorLabel(), "RESUME_DOWNLOADED", "SUBMISSION", submissionId));

        HttpHeaders headers = new HttpHeaders();
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(safeFilename(submission.getResumeOriginalFilename()))
                .build());
        MediaType mediaType = parseMediaType(submission.getResumeContentType());
        return Optional.of(new ResumeDownload(new FileSystemResource(path.get()), headers, mediaType));
    }

    // ── Notes ────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<CandidateNoteDto> getNotes(UUID submissionId, AuthenticatedUser user) {
        findInTenant(submissionId, user);
        return noteRepository.findBySubmissionIdOrderByCreatedAtDesc(submissionId).stream()
                .map(n -> new CandidateNoteDto(n.getId(), n.getSubmissionId(), n.getAuthorEmail(), n.getContent(), n.getCreatedAt()))
                .toList();
    }

    public CandidateNoteDto addNote(UUID submissionId, String content, AuthenticatedUser user) {
        Submission sub = findInTenant(submissionId, user);

        CandidateNote note = new CandidateNote();
        note.setSubmissionId(sub.getId());
        note.setAuthorEmail(user.actorLabel());
        note.setContent(content.trim());

        CandidateNote saved = noteRepository.save(note);
        return new CandidateNoteDto(saved.getId(), saved.getSubmissionId(), saved.getAuthorEmail(), saved.getContent(), saved.getCreatedAt());
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    Submission findInTenant(UUID id, AuthenticatedUser user) {
        if (user.tenantId() == null) {
            throw new NoSuchElementException("Submission not found: " + id);
        }
        return submissionRepository.findByIdAndTenantId(id, user.tenantId())
                .orElseThrow(() -> new NoSuchElementException("Submission not found: " + id));
    }

    private long countSince(UUID tenantId, UUID campaignId, Instant since) {
        return submissionRepository.countByTenantIdAndCampaignIdAndReceivedAtAfter(tenantId, campaignId, since);
    }

    private static void requireAdmin(AuthenticatedUser user, String message) {
        if (!user.hasAdminPrivileges()) {
            throw new AccessDeniedException(message);
        }
    }

    private SubmissionResponse toResponse(Submission s, AuthenticatedUser viewer) {
        boolean isAdmin = viewer.hasAdminPrivileges();
        boolean showPii = isAdmin && s.getProcessingStatus() == ProcessingStatus.REVEALED;

        String extractedUrlsJson = s.getExtractedUrlsJson();
        if (!showPii && extractedUrlsJson != null && !extractedUrlsJson.isBlank()) {
            extractedUrlsJson = extractedUrlsJson.replaceAll("\"url\"\\s*:\\s*\"[^\"]+\"", "\"url\":\"[REDACTED]\"");
        }

        // The score is copied onto the submission; the lookup only covers rows from before that copy existed.
        BigDecimal matchScore = s.getMatchScore() != null ? s.getMatchScore()
                : s.getCurrentScoreId() == null ? null
                : scoringRepository.findById(s.getCurrentScoreId()).map(ScoringResult::getScoreValue).orElse(null);

        return new SubmissionResponse(
                s.getId(), s.getCampaignId(), s.getCandidateLabel(),
                s.getReceivedAt(), s.getProcessingStatus().name(),
                s.getAttachmentCount(), s.getCurrentProfileId(), s.getCurrentScoreId(),
                matchScore,
                showPii ? s.getRawCandidateName() : null,
                showPii ? s.getRawCandidateEmail() : null,
                s.getPipelineStage(), s.getShortlistTier(), s.getShortlistPosition(),
                showPii ? s.getPhone() : null,
                showPii ? s.getLinkedinUrl() : null,
                s.getYearsOfExperience(),
                s.getCurrentJobRole(), s.getCurrentCompany(), s.getState(),
                extractedUrlsJson,
                s.isFlaggedSuspicious(),
                isAdmin ? s.getFlagReason() : null,
                s.isSanitizedContentRemoved(),
                readJson(s.getExperienceGapsJson(), STRING_LIST, List.of()),
                showPii ? s.getResumeUrl() : null,
                s.getResumeFilePath() != null,
                s.getRejectionReason(), s.getRejectedAt(),
                s.getCurrentStageId(), s.getCurrentStageName(), s.getHiredAt()
        );
    }

    private static String safeFilename(String filename) {
        if (filename == null || filename.isBlank()) {
            return "resume";
        }
        String sanitized = filename.replaceAll("[^a-zA-Z0-9._-]", "_");
        return sanitized.isBlank() ? "resume" : sanitized;
    }

    private static MediaType parseMediaType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(contentType);
        } catch (IllegalArgumentException e) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private <T> T readJson(String json, TypeReference<T> type, T fallback) {
        if (json == null || json.isBlank()) {
            return fallback;
        }
        try {
            return objectMapper.readValue(json, type);
        } catch (Exception e) {
            return fallback;
        }
    }
}
