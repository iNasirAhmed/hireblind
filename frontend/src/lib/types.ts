/** API response shapes used across pages. Field names mirror the backend DTOs. */

export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED';

export interface PipelineStage {
  id: string;
  name: string;
  orderIndex: number;
  stageType: string;
}

export interface ScreeningQuestion {
  id: string;
  questionText: string;
  questionType: 'TEXT' | 'LONG_TEXT' | 'BOOLEAN';
  isRequired: boolean;
  orderIndex: number;
}

export interface Campaign {
  id: string;
  title: string;
  description?: string | null;
  requiredSkills: string[];
  status: CampaignStatus;
  createdAt: string;
  totalVacancies: number;
  bufferMultiplier: number;
  publicSlug?: string | null;
  department?: string | null;
  employmentType?: string | null;
  locationType?: string | null;
  pipelineStages: PipelineStage[];
  screeningQuestions: ScreeningQuestion[];
}

export type PipelineStageName = 'SCREENED' | 'SHORTLISTED' | 'REJECTED';

export interface Submission {
  id: string;
  campaignId?: string | null;
  candidateLabel: string;
  receivedAt: string;
  processingStatus: string;
  currentProfileId?: string | null;
  currentScoreId?: string | null;
  matchScore?: number | null;
  /** Null unless the viewer is an owner/admin and the identity has been revealed. */
  candidateName?: string | null;
  candidateEmail?: string | null;
  phone?: string | null;
  pipelineStage?: PipelineStageName | string | null;
  shortlistTier?: 'PRIMARY' | 'BUFFER' | null;
  shortlistPosition?: number | null;
  yearsOfExperience?: number | null;
  currentJobRole?: string | null;
  currentCompany?: string | null;
  extractedUrlsJson?: string | null;
  flaggedSuspicious: boolean;
  flagReason?: string | null;
  resumeUrl?: string | null;
  hasResumeFile?: boolean;
  rejectionReason?: string | null;
  rejectedAt?: string | null;
  /** The interview step a shortlisted candidate is at. */
  currentStageId?: string | null;
  currentStageName?: string | null;
  hiredAt?: string | null;
}

/** One page of a longer list. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

export interface CandidateAnswer {
  questionId: string;
  answerText?: string | null;
}

export type Recommendation = 'STRONG_YES' | 'YES' | 'NO' | 'STRONG_NO';

export interface InterviewFeedback {
  id: string;
  stageId: string;
  stageName: string;
  authorEmail: string;
  recommendation: Recommendation;
  strengths?: string | null;
  concerns?: string | null;
  updatedAt: string;
  mine: boolean;
}

export interface FeedbackList {
  items: InterviewFeedback[];
  /** Feedback from colleagues that is withheld until the viewer has given their own. */
  hiddenCount: number;
}

/** A company as the public sees it. */
export interface PublicCompany {
  id: string;
  companyName: string;
  slug: string;
  website?: string | null;
}

/** One open role on a company's careers page. */
export interface PublicJobSummary {
  id: string;
  title: string;
  department?: string | null;
  employmentType?: string | null;
  locationType?: string | null;
  publicSlug: string;
  createdAt: string;
}

export interface CandidateProfile {
  experienceSummary?: string | null;
  educationSummaryRedacted?: string | null;
}

export interface CandidateScore {
  scoreValue?: number | null;
  summaryReason?: string | null;
  matchedSkills?: string[];
  missingSkills?: string[];
  explainabilityTags?: string[];
}

export interface CandidateNote {
  id: string;
  authorEmail?: string;
  createdAt?: string;
  content?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actionType: string;
  actorType: string;
  actorId: string;
  entityType: string;
  entityId: string;
  correlationId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface TeamMember {
  id: string;
  fullName?: string;
  email: string;
  role: string;
  status?: string;
  createdAt?: string;
}

export interface Tenant {
  id: string;
  companyName: string;
  slug?: string | null;
  industry?: string | null;
  companySize?: string | null;
  website?: string | null;
}

export interface SubmissionStats {
  TOTAL?: number;
  applicationsToday?: number;
  applicationsWeekly?: number;
  campaignStats?: Record<string, number>;
}
