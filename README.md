# Connect Pharma

The active application is an Express HTML marketplace served from `public/` and `server/`. Vercel serves the static frontend and runs the Express API as a Node.js Function. This repository also contains a separate Next.js prototype.

`npm run dev` starts the Express app. The Vercel deployment below targets this active Express app; the Netlify section and `netlify.toml` target the separate Next.js prototype. Neither app should be treated as production-ready without verifying its own deployment and configuration.

## Production-readiness status

- Authentication uses one email/password sign-in for supplier, medical shop, and admin accounts. Public registration is limited to suppliers and medical shops; new accounts are activated after email verification. Admin accounts must be provisioned by an operator.
- The HTML app includes role-specific admin navigation, account lifecycle actions, plan management, private KYC review, and Cashfree checkout wiring. These workflows require the manual migration and provider configuration described in [Admin, billing, and KYC workflows](./docs/admin-workflows.md).
- `GET /api/health` reports database connectivity, missing admin workflow schema objects, and Cashfree/R2/Supabase Auth deletion configuration; it never returns credential values.
- Admin account deletion suspends access, removes linked Supabase Auth and private R2 KYC data, and preserves settled payment records without an account link. It requires migration 0003 plus server-only `SUPABASE_SERVICE_ROLE_KEY`; failed cleanup remains retryable.
- GST invoicing, automated recurring charges, and document malware scanning are not implemented. Do not launch live billing or KYC collection until operational policies and provider configuration are reviewed.
- `database/schema.sql` is a schema reference. The OTP index/attempt-count migration is in `database/migrations/0001_otp_verifications_index.sql`; review it and back up the database before applying. Migrations are never run automatically.

Production readiness is not complete. Review and back up the database before applying migration 0003, configure sandbox providers before exercising integrations, and review security, privacy, tax, and operational policies before production use.

The separate Next.js prototype uses PostgreSQL, a unique `SESSION_SECRET`, Resend, and Upstash. The active Express HTML app uses Supabase Auth instead; see [Authentication and account registration](./docs/auth-email-setup.md) for its setup. Never commit secrets.

## Local development and browser tests

Create `.env.local` using [.env.example](./.env.example). For the separate Next.js prototype, generate a unique `SESSION_SECRET` of at least 32 characters with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

```bash
npm run dev
npm run test:e2e
```

Sample-only public portal demos are available at `/preview/admin`, `/preview/distributor`, and `/preview/retailer` both locally and after Vercel deployment.

`npm run typecheck` runs the TypeScript check. Keep `.env.local` private and never reuse a local secret in production.

The `npm run dev` Express HTML app uses Supabase Auth for sign-in and registration. Public sign-up creates a pending PostgreSQL `users` row with the selected supplier or medical shop role; email verification automatically activates the account. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`), `PUBLIC_APP_URL`, `DATABASE_URL`, and both Upstash variables. Allow `${PUBLIC_APP_URL}/login.html?verified=1` in Supabase's Auth redirect URL settings, and apply `database/migrations/0003_admin_billing_kyc.sql` before enabling signup. Private supplier/admin APIs fail closed until authentication is configured. Public search and map APIs are rate-limited; `robots.txt` is only a crawler hint, not an access-control mechanism. When deployed behind a reverse proxy, set `TRUST_PROXY_HOPS` to the trusted proxy count so rate limits use client addresses correctly. For production, set `NODE_ENV=production` and enforce HTTPS at the Express host or trusted proxy; the app adds HSTS in production and marks auth cookies `Secure` unless it is explicitly running in development.

The Playwright tests start the development server when needed. Install its Chromium browser once if it is not already available:

```bash
npx playwright install chromium
```

Apply `database/migrations/0003_admin_billing_kyc.sql` to the production database before enabling registration if it has not already been applied. Provision admin accounts through a controlled operator workflow; public registration does not allow admin roles.

Catalogue imports accept CSV files with `medicine, composition, brand, pack, basePrice, stock` columns. Catalogue, enquiry, approval, and plan actions are still demo-only.

## Deploying the Express app to Vercel

The Vercel configuration in `vercel.json` enables clean URLs and maps the public admin, distributor, and retailer preview routes to the sample-only demo. Vercel's `public/` directory serves the frontend directly; `api/[[...path]].mjs` exposes the Express API as a Node.js Function. The production portal APIs still require authenticated accounts. Public previews use fictional data and do not call production APIs.

Import this repository into Vercel (or link the existing Vercel project) and use the repository root as the project root. Vercel can detect the Node.js project from `package.json`; use `npm run build` as the build command and leave the output directory unset. Do not select the separate Next.js prototype as the framework.

Add these environment variables in Vercel Project Settings for each deployment environment. Use the actual production database and provider credentials; never copy `.env.local` or commit secrets.

| Variable | Required for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | API/database workflows | PostgreSQL connection string. Use a provider's serverless/pooler connection where appropriate and URL-encode reserved characters. |
| `SUPABASE_URL` | Authentication | Supabase project URL. |
| `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` | Authentication | Public project key; configure one. Never use a service-role key here. |
| `PUBLIC_APP_URL` | Auth email redirects and payment callbacks | Set to the deployed HTTPS origin, with no trailing path or query string. Update Supabase's allowed redirect URLs to include `${PUBLIC_APP_URL}/login.html?verified=1`. |
| `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` | Production rate limiting | Configure both to enable shared rate limits across serverless instances. |
| `SUPABASE_SERVICE_ROLE_KEY` | Account deletion | Server-only; required only for the linked Auth user deletion workflow. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Private KYC file storage | Configure together. Keep the bucket private and use server-only credentials. |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV` | Payments | Use sandbox credentials and `CASHFREE_ENV=sandbox` until the live integration is approved. |
| `CASHFREE_WEBHOOK_SECRET` | Payment webhooks | Optional; if unset, webhook verification uses `CASHFREE_SECRET_KEY`. |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Map | Restrict the browser key to the deployed site's allowed origin and the Maps JavaScript API. |

Public `/preview/admin`, `/preview/distributor`, and `/preview/retailer` routes are available as sample-only demos.

Review and apply the required SQL migrations to the production database before enabling registration or admin billing/KYC workflows. Never run migrations automatically during a Vercel build. After configuring environment variables, redeploy, then verify `/api/health`, sign-in, email verification, and the three public preview routes. A successful deployment does not by itself mean the app is production-ready; complete the security, privacy, and provider-readiness review above.

## Deploying to Netlify

This section is for the separate Next.js prototype; it is distinct from the Express HTML app used by `npm run dev`.

Connect this repository to Netlify and use the settings in `netlify.toml`: `npm run build`, publish directory `.next`, and the Next.js plugin. Keep `output: 'standalone'` in `next.config.ts`; the configured Netlify plugin uses that build output. Do not configure this app as a static export.

Set these site environment variables in the Netlify UI for the deploy contexts you use, then redeploy:

| Variable | Required | Notes |
| --- | --- | --- |
| `SESSION_SECRET` | Yes | Generate at least 32 random bytes; use a different secret per environment. |
| `DATABASE_URL` | Yes | Use the production Supabase PostgreSQL connection string, not the local/test database. URL-encode reserved characters in credentials. |
| `RESEND_API_KEY` | Yes | Used for email verification and password reset messages. |
| `EMAIL_FROM` | Yes | A sender address verified with Resend. |
| `UPSTASH_REDIS_REST_URL` | Yes | Shared production rate limiting for sign-in and email requests. |
| `UPSTASH_REDIS_REST_TOKEN` | Yes | Keep private. |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | For the map | Restrict the browser key to your production site origin and the Maps JavaScript API. |

Apply `database/migrations/0002_password_auth.sql` before enabling the Next.js prototype's password-auth flow. Keep secrets in Netlify's environment settings; do not commit them or copy `.env.local` into the repository.

The development database setup does not provision production. Before deploying protected pages, create an approved admin `users` record. `database/schema.sql` is a reference with known schema drift; apply deliberate migrations rather than pushing the full reference schema.

After deployment, check `/api/health`. Its database check reports connection status, but the endpoint returns `503` until all readiness checks pass, including email, rate limiting, storage, and payments. Those integrations are not all implemented yet, so a `503` does not by itself mean the database connection failed.

## Google Maps setup

The supplier map uses the Google Maps JavaScript API. A local `.env.local` is provided; set your browser-restricted key:

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_actual_browser_restricted_key
```

In [Google Cloud Console](https://console.cloud.google.com/google/maps-apis), select a project, enable the Maps JavaScript API, link an active billing account, and create a browser key. Restrict its website origins to `http://localhost:3000` and your deployed domain, and restrict the key to the Maps JavaScript API. Restart `npm run dev` after adding the key. Netlify deployments need the same variable in the site's environment settings.

Supplier coordinates in the current demo are city-level examples; replace them with verified business locations before production.
