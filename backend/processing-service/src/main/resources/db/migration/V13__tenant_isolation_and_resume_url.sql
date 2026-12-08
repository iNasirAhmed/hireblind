-- V13: Tenant isolation, resume link separation and removal of fabricated data.

-- 1. Tenant ownership. Rows created before this migration have no tenant and are not visible
--    to any tenant; assign them explicitly if they must be kept.
ALTER TABLE submissions ADD COLUMN tenant_id UUID;
ALTER TABLE incoming_messages ADD COLUMN tenant_id UUID;

CREATE INDEX idx_submissions_tenant_received ON submissions (tenant_id, received_at DESC);
CREATE INDEX idx_submissions_tenant_campaign ON submissions (tenant_id, campaign_id);
CREATE INDEX idx_incoming_messages_tenant ON incoming_messages (tenant_id, received_at DESC);
CREATE INDEX idx_incoming_messages_status ON incoming_messages (status);

-- 2. Applicant-supplied resume links were stored in resume_file_path and later read from
--    disk on download. Move links to their own column and drop any path outside storage.
ALTER TABLE submissions ADD COLUMN resume_url VARCHAR(2048);

UPDATE submissions
SET resume_url       = CASE WHEN resume_file_path ~* '^https?://' THEN resume_file_path END,
    resume_file_path = NULL
WHERE resume_file_path IS NOT NULL
  AND resume_file_path NOT LIKE '/app/resumes/%';

-- 3. "state" was populated with a pseudo-random region derived from the message id, not
--    from candidate data. Clear it; it is only set from real data going forward.
UPDATE submissions SET state = NULL;
