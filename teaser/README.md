# JPromptOS free acquisition preview

Public hostname: https://tpromptos.foundercontrolroom.org. Standalone Worker: jpromptos-teaser. The release candidate contains 84 public-safe starters across 12 platforms, classified Beginner, Intermediate, Advanced and Expert. Platform names describe prompt targets; no native provider execution or partnership is implied. This is a fixed public starter experience, not the PromptOS flagship or an FCR subsystem. No proprietary catalog or personal collection is shipped. Mine is session-only analytics; Bench outcomes are self-reported, not measured provider executions.

Optional event metadata is off by default. Only known starter IDs, event type, variant, bounded rating/outcome, random event ID and event day are accepted; no prompt text or responses. The protected flagship endpoint GET /intelligence/teaser requires its existing operator credential, returns a 30-day aggregate with minimum five events per cell, strips raw IDs and never grants execution authority. Traffic is client-reported and cannot support verified performance claims or automatic promotion. There is no user-level cross-site attribution. This branch prepares the reader; the provider deployment is separately founder-gated. No production credential creation or rotation.

Reproduction: node --test teaser/worker.test.mjs cloudflare-worker/teaser-intelligence.test.mjs cloudflare-worker/runtime-proof.test.mjs. The teaser config and initial SQL are included; deploy only through approved release controls and verify the public host before claiming readiness. Rollback uses prior Worker version, never database deletion. Existing retention policy needs founder review; no automatic removal or retroactive deletion is performed here.

## Free account acquisition and migration boundary (candidate)

The free preview remains usable without an account. The Account link opens `/account`, which offers a combined Google signup/sign-in experience. The first verified Google identity creates a durable free account; a returning identity reuses it. No email/password form, paid entitlement, white-label access or automatic account migration is implied. Future migration to full PromptOS must use the same independently verified Google subject with explicit user consent and separately verified JussPay entitlement. Existing guest analytics remain opt-in, anonymous and unlinked to account records.

The Worker verifies Google RS256 signatures, issuer, exact audience, expiration, recent issue time and nonce; account identity is derived from the Google subject and stored without email, credentials or provider tokens. The browser receives only host-only HttpOnly Secure SameSite=Lax session cookies; a consumed challenge cannot be replayed. Logout revokes the server session. Session lifetime is seven days. Expired/revoked records are not automatically removed; retention policy requires explicit review before production activation.

Activation requires a separate D1 database bound as `JPROMPTOS_ACCOUNTS` (never the analytics D1), applying `teaser/account-schema.sql`, and authorizing `https://tpromptos.foundercontrolroom.org` as a JavaScript origin in the configured Google OAuth web client. Optionally set `JPROMPTOS_GOOGLE_CLIENT_ID` to a dedicated Google web client ID; the current default matches flagship source. The dedicated `jpromptos-accounts` D1 database was provisioned and its three tables plus index read back on 2026-12-04. The provider-returned database ID is now pinned in `teaser/wrangler.jsonc`; this is a candidate binding, not a deployed Worker binding. The sign-in routes require `JPROMPTOS_ACCOUNT_ENABLED=true` and a functioning `JPROMPTOS_AUTH_LIMITER` (20 attempts per 60 seconds per edge location, approximate). The throttle uses a transient derived network key only, not persistent account or analytics data. The config keeps new sign-ins disabled until the Google origin and release gates are confirmed; existing logout remains available. Review the privacy notice and retention policy, then verify real Google signup, returning login, session reload and logout on the deployed candidate before production promotion. If the account binding or schema is absent the account API fails closed while the guest preview remains available.

Verification: `node --test teaser/account.test.mjs teaser/worker.test.mjs`. Tests use real SQLite and signed synthetic Google JWTs with a fixture JWKS; these are not live Google or D1 deployment proof. Rollback: restore the previous Worker version without deleting account or analytics data.

## Required-account candidate

`JPROMPTOS_ACCOUNT_REQUIRED=true` requires a live server-validated teaser session for the starter application and event endpoint. The public account and health routes remain reachable. Both account flags remain false in the committed deployment configuration until provider and browser verification. No cross-origin session cookie sharing, FCR dependency, automatic account migration, or paid entitlement is introduced. The PromptOS public front door links to the independent teaser and account routes. Activation requires verified Google login, account database and rate limiter, and exact-head proof. Rollback: disable required-account mode through the reviewed release configuration; preserve all records.

Required-account regression coverage includes a real synthetic signed-in session, server-side revocation on logout, and truthful recovery copy. The standalone product information link is `https://promptos.jussco.company/`; no FCR workspace is used for authentication.

## Email-code sign-in (Chief pattern, candidate)

`/account` also offers email one-time-code sign-in, ported from the verified
Chief login flow: `POST /api/account/request-code` calls Supabase Auth
`/auth/v1/otp` with `create_user:false` (login never enrolls) and always
answers 202 so account existence is never revealed;
`POST /api/account/verify-code` calls `/auth/v1/verify` with `type:'email'`,
requires a confirmed non-anonymous user whose email matches, then issues the
same host-only HttpOnly Secure SameSite=Lax D1 session as Google sign-in.
Provider tokens are never returned to the browser or stored. Both routes sit
behind the existing origin check and auth rate limiter.

Activation is fail-closed: routes answer 503 until
`JPROMPTOS_EMAIL_CODE_ENABLED=true` plus `JPROMPTOS_SUPABASE_URL`
(`https://<ref>.supabase.co`) and `JPROMPTOS_SUPABASE_ANON_KEY` are set as
Worker configuration/secrets and live code delivery is verified end to end.
Committed config keeps it disabled. Rollback: disable the flag; Google
sign-in and existing sessions are unaffected.

## Deploy wiring (merged is not live)

A Worker **version upload is not a deployment**: the serving deployment
stays pinned until a deployment promotes a version to 100%. Every teaser
merge that changes `teaser/worker.mjs` or `teaser/account.mjs` is unfinished
until (1) a new version is uploaded from exact `main` with a
`workers/commit_sha` annotation, (2) that version is deployed at 100%, and
(3) live bytes are witnessed before/after by hash on `/`, `/health`, and
`/account` at https://tpromptos.foundercontrolroom.org. Account flags stay
`false` in committed config; a deploy never flips them. Rollback promotes
the prior serving version; never delete D1 data.
