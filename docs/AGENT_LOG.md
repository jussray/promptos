# Agent log

## 2026-12-29 — JPromptOS account availability
- Base: `857abb0c041fab2dba38c1b2df6b7b9cb694e89c`.
- Why: account controls advertised sign-in even when the account or email-code path was disabled. Founder requests real account controls, verified evidence, and no misleading activation.
- Change: reflect actual account configuration in existing account controls; preserve the visual identity, account separation, sign-out, and fail-closed API behavior. No feature-flag, routing, billing, secret, data migration, or deployment change.
- Proof: exact base plus regression 26/27; candidate 27/27 passing, no skipped tests, using the existing integration test command. Hosted exact-head CI/browser proof and independent approval remain pending.
- Rollback: revert this candidate commit through a reviewed PR; no live state changed.
- Next: hosted checks, independent review, exact founder release approval and real provider origin/runtime verification before activation.
