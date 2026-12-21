-- V15: score public applications, track interviews, and make the candidate list searchable.

-- Text read from an uploaded resume. A public application is scored from this.
ALTER TABLE submissions ADD COLUMN extracted_text TEXT;
ALTER TABLE submissions ADD COLUMN scoring_attempts INT NOT NULL DEFAULT 0;
-- Set when a job's requirements change and existing candidates should be scored again.
ALTER TABLE submissions ADD COLUMN rescore_requested BOOLEAN NOT NULL DEFAULT FALSE;

-- The interview step a shortlisted candidate is at (current_stage_id already exists), and the outcome.
ALTER TABLE submissions ADD COLUMN current_stage_name VARCHAR(255);
ALTER TABLE submissions ADD COLUMN hired_at TIMESTAMPTZ;

-- A copy of the current score on the submission itself, so lists can be sorted and paged
-- without joining the scoring table.
ALTER TABLE submissions ADD COLUMN match_score NUMERIC(5, 2);
UPDATE submissions s SET match_score = sr.score_value
  FROM scoring_results sr WHERE sr.id = s.current_score_id;

CREATE INDEX IF NOT EXISTS idx_submissions_pending_scoring ON submissions (processing_status) WHERE extracted_text IS NOT NULL;

-- One interviewer's assessment of one candidate at one interview step.
CREATE TABLE interview_feedback (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    stage_id UUID NOT NULL,
    stage_name VARCHAR(255) NOT NULL,
    author_id UUID NOT NULL,
    author_email VARCHAR(255) NOT NULL,
    recommendation VARCHAR(20) NOT NULL,
    strengths TEXT,
    concerns TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_feedback_per_author_and_stage UNIQUE (submission_id, stage_id, author_id)
);

CREATE INDEX IF NOT EXISTS idx_interview_feedback_submission ON interview_feedback (submission_id);
