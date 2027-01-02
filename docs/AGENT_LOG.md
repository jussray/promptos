# Agent log

## 2026-12-29 — JPromptOS account availability
- Base: `857abb0c041fab2dba38c1b2df6b7b9cb694e89c`.
- Why: account controls advertised sign-in even when the account or email-code path was disabled. Founder requests real account controls, verified evidence, and no misleading activation.
- Change: reflect actual account configuration in existing account controls; preserve the visual identity, account separation, sign-out, and fail-closed API behavior. No feature-flag, routing, billing, secret, data migration, or deployment change.
- Proof: exact base plus regression 26/27; candidate 27/27 passing, no skipped tests, using the existing integration test command. Hosted exact-head CI/browser proof and independent approval remain pending.
- Rollback: revert this candidate commit through a reviewed PR; no live state changed.
- Next: hosted checks, independent review, exact founder release approval and real provider origin/runtime verification before activation.


## 2027-01-02 — PromptOS Makeover OS
- Change: add PromptOS-specific Makeover skill, six-tier workflow, prompt pack, founder entrypoint routing, and command-contract checks.
- Why: PromptOS owns prompt authoring, evaluation, routing, and version lineage; its makeover must improve those workflows rather than borrow a generic UI or imply provider execution.
- Evidence: candidate base `000a8153d9b45f4ac6dd5daa72bbe3ab1c72d6f7`; branch `feat/promptos-superthink-superspeed-20270102`. Updated `scripts/verify-juss-os-command-contract.mjs`; hosted exact-head workflow and local test execution are not yet observed.
- Rollback: revert this single candidate commit on the same branch; preserve prior candidate history.
- Founder feedback + reason: retain user ownership, privacy, fail-closed killswitches, and founder-only registry/promotion authority. No agent money movement.
- Approvals needed: exact-head verifier/CI and independent review; separate founder approval for registry promotion, merge, provider activation, deployment, or publication.
