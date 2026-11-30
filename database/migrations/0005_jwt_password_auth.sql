BEGIN;

-- Password-based (JWT cookie) authentication: explicit active flag layered on
-- top of the existing account_status workflow (pending/approved/rejected/
-- suspended). password_hash and session_version already exist from 0002.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- Fast lookups by normalized email for login.
CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON users (lower(email));

COMMIT;
