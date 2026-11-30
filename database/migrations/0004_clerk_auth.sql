BEGIN;

-- Clerk Authentication: link application accounts to Clerk user IDs.
ALTER TABLE users ADD COLUMN IF NOT EXISTS clerk_user_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_clerk_user_id
  ON users (clerk_user_id)
  WHERE clerk_user_id IS NOT NULL;

-- Business details captured during post-signup onboarding, pending admin review.
ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_details JSONB;

-- Account deletion jobs may target either a Clerk or a legacy Supabase identity.
ALTER TABLE account_deletion_jobs ADD COLUMN IF NOT EXISTS clerk_user_id TEXT;
ALTER TABLE account_deletion_jobs ALTER COLUMN supabase_auth_id DROP NOT NULL;

COMMIT;
