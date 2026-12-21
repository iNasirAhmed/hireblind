-- V6: One-time sign-in codes sent by email.
--
-- Only a keyed hash of each code is stored. A code is good for one sign-in, for a few minutes,
-- and for a small number of wrong guesses; `attempts` counts those guesses.
CREATE TABLE IF NOT EXISTS sign_in_codes (
    id          UUID PRIMARY KEY,
    user_id     UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code_hash   VARCHAR(64) NOT NULL,
    attempts    INTEGER     NOT NULL DEFAULT 0,
    expires_at  TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL
);

-- "The newest code for this user" and "how many codes in the last hour".
CREATE INDEX IF NOT EXISTS idx_sign_in_codes_user_created ON sign_in_codes (user_id, created_at DESC);
