import type { Tone } from '@/components/ui/badge';
import type { Submission } from './types';

/** How raw API values are worded and coloured. Every page goes through these, so they agree. */

export const jobRoute = (id?: string | null) => (id ? `/jobs/${id}` : '/jobs');
export const candidateRoute = (id?: string | null) => (id ? `/candidates/${id}` : '/candidates');

const DASH = '—';

export function formatDate(value?: string | null) {
  if (!value) return DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DASH;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "Today", "Yesterday", "3 days ago", then the date. Easier to scan down a list than full dates. */
export function formatRelativeDay(value?: string | null) {
  if (!value) return DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DASH;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return `${days} days ago`;
  return formatDate(value);
}

export function formatDateTime(value?: string | null) {
  if (!value) return DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DASH;
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** "SHORTLIST_GENERATED" -> "Shortlist generated" */
export function sentenceCase(value?: string | null) {
  if (!value) return DASH;
  const text = value.replace(/[_-]+/g, ' ').toLowerCase().trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function initialsFrom(value?: string | null, fallback = '?') {
  const parts = (value || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// ── Jobs ────────────────────────────────────────────────────────────────────

const JOB_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  ACTIVE: { label: 'Open', tone: 'success' },
  CLOSED: { label: 'Closed', tone: 'warning' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export const jobStatus = (status?: string | null) => JOB_STATUS[status || ''] ?? { label: sentenceCase(status), tone: 'neutral' as Tone };

// ── Candidates ──────────────────────────────────────────────────────────────

/** The alias shown while identity is hidden. Never falls back to a real name. */
export function candidateAlias(submission?: Pick<Submission, 'id' | 'candidateLabel'> | null) {
  return submission?.candidateLabel || (submission?.id ? `Candidate ${submission.id.replace(/-/g, '').slice(0, 6).toUpperCase()}` : 'Candidate');
}

export type StageKey = 'SCREENED' | 'PRIMARY' | 'BUFFER' | 'REJECTED' | 'HIRED';

/** Where a candidate stands, combining pipeline stage and shortlist tier into one value. */
export function stageKey(submission: Pick<Submission, 'pipelineStage' | 'shortlistTier'>): StageKey {
  if (submission.pipelineStage === 'REJECTED') return 'REJECTED';
  if (submission.pipelineStage === 'HIRED') return 'HIRED';
  if (submission.pipelineStage === 'SHORTLISTED') return submission.shortlistTier === 'BUFFER' ? 'BUFFER' : 'PRIMARY';
  return 'SCREENED';
}

export const STAGES: Record<StageKey, { label: string; tone: Tone; description: string }> = {
  SCREENED: { label: 'In review', tone: 'neutral', description: 'Scored and waiting for a decision' },
  PRIMARY: { label: 'Shortlisted', tone: 'brand', description: 'Primary shortlist, one per vacancy' },
  BUFFER: { label: 'Backup', tone: 'warning', description: 'Held in reserve behind the shortlist' },
  REJECTED: { label: 'Rejected', tone: 'danger', description: 'Removed from consideration' },
  HIRED: { label: 'Hired', tone: 'success', description: 'Chosen for the role' },
};

const PROCESSING: Record<string, { label: string; tone: Tone }> = {
  RECEIVED: { label: 'Received', tone: 'neutral' },
  PROCESSING: { label: 'Processing', tone: 'neutral' },
  COMPLETED: { label: 'Scored', tone: 'neutral' },
  REVEALED: { label: 'Identity revealed', tone: 'warning' },
  FAILED: { label: 'Processing failed', tone: 'danger' },
};

export const processingStatus = (status?: string | null) => PROCESSING[status || ''] ?? { label: sentenceCase(status), tone: 'neutral' as Tone };

export function scoreTone(score?: number | null): Tone {
  if (score == null) return 'neutral';
  if (score >= 80) return 'success';
  if (score >= 60) return 'brand';
  if (score >= 40) return 'warning';
  return 'neutral';
}

// ── Audit ───────────────────────────────────────────────────────────────────

const AUDIT_ACTIONS: Record<string, string> = {
  SUBMISSION_RECEIVED: 'Application received',
  SUBMISSION_FLAGGED_SUSPICIOUS: 'Application flagged',
  IDENTITY_REVEALED: 'Identity revealed',
  RESUME_DOWNLOADED: 'Resume downloaded',
  SHORTLIST_GENERATED: 'Shortlist generated',
  CANDIDATE_SHORTLISTED_MANUAL: 'Candidate shortlisted',
  CANDIDATE_APPROVED_TO_PRIMARY: 'Moved to shortlist',
  BUFFER_PROMOTED_TO_PRIMARY: 'Moved to shortlist',
  BUFFER_PROMOTED_AUTO: 'Backup moved up automatically',
  CANDIDATE_REJECTED: 'Candidate rejected',
  INTERVIEW_STAGE_CHANGED: 'Interview step changed',
  INTERVIEW_FEEDBACK_GIVEN: 'Interview feedback given',
  CANDIDATE_HIRED: 'Candidate hired',
  CANDIDATE_DATA_ERASED: 'Candidate data erased',
  CANDIDATES_RESCORED: 'Candidates re-scored',
};

export const auditAction = (actionType: string) => AUDIT_ACTIONS[actionType] ?? sentenceCase(actionType);

const AUDIT_ENTITIES: Record<string, string> = { SUBMISSION: 'Candidate', CAMPAIGN: 'Job' };

export const auditEntity = (entityType: string) => AUDIT_ENTITIES[entityType] ?? sentenceCase(entityType);

export function actorLabel(actorType?: string | null, actorId?: string | null) {
  if (actorType === 'SYSTEM') return 'System';
  return actorId || 'Unknown';
}

export function hostLabel(url?: string | null) {
  if (!url) return DASH;
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

// ── Interviews ──────────────────────────────────────────────────────────────

export const RECOMMENDATIONS: Record<string, { label: string; tone: Tone }> = {
  STRONG_YES: { label: 'Strong yes', tone: 'success' },
  YES: { label: 'Yes', tone: 'success' },
  NO: { label: 'No', tone: 'danger' },
  STRONG_NO: { label: 'Strong no', tone: 'danger' },
};
