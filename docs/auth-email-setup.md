# Authentication and account registration

The active Vercel application uses Express email/password authentication. Passwords are bcrypt-hashed in PostgreSQL, and sessions use an HttpOnly JWT cookie. The selected provider is the application's built-in auth flow, not Clerk or Supabase Auth.

## Required configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon pooled PostgreSQL connection for runtime queries |
| `JWT_SECRET` or `SESSION_SECRET` | At least 32 characters; signs session cookies |
| `PUBLIC_APP_URL` | Deployed HTTPS origin used by trusted-origin and payment configuration |
| `DIRECT_URL` | Optional at runtime; preferred for manually running database migrations |
| `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` | Recommended for shared rate limits across serverless instances |

Keep all database and signing credentials server-side. The static frontend reads only public runtime configuration from `/api/public-config`; it does not receive database URLs or session secrets.

## Account behavior

- The sign-in page asks the user to select a role before revealing the password field.
- Public sign-up is limited to Retailer (`medical_shop`) and Distributor (`supplier`) roles. Admin accounts must be provisioned by an operator.
- Sign-up creates a pending application account and session, then routes the user to a pending-approval status page. An administrator must approve the account before portal APIs are available.
- Email verification and password-reset email delivery are not implemented in the active Express application. The legacy `email_verified` column is not an approval gate.
- Business onboarding details are not requested after account creation. Licence and GST documents are submitted and reviewed separately through the KYC workflow.

The active flow does not require `CLERK_*` or `SUPABASE_*` environment variables. Any legacy provider credentials should be removed from Vercel unless another separately deployed application explicitly uses them.
