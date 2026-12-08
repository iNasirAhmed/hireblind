-- V5: Production hardening for the users table.

-- 1. V4 seeded two accounts whose passwords are recoverable from the repository history.
--    They must never be usable in a real environment: disable them and make their password
--    hashes unmatchable. (Local environments create accounts via /auth/register instead.)
UPDATE users
SET enabled       = FALSE,
    status        = 'DISABLED',
    password_hash = '!disabled-seed-account',
    updated_at    = now()
WHERE id IN ('d4e5f6a7-b8c9-0123-defa-234567890123', 'b7db5315-6429-45ee-80c4-c4b802198988');

-- 2. Status is now a required, enumerated column.
UPDATE users SET status = 'ACTIVE' WHERE status IS NULL;
ALTER TABLE users ALTER COLUMN status SET NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_status_check
    CHECK (status IN ('UNVERIFIED', 'INVITED', 'ACTIVE', 'DISABLED'));

-- 3. Emails are compared case-insensitively.
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

-- 4. Tenant membership lookups (team directory).
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users (tenant_id);
