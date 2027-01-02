---
name: superspeed
version: 1.0.0
status: draft
description: Fast, narrow execution OS for verified repairs without bypassing authority or quality gates.
---

# /superspeed — Bounded Execution OS

## Mission
Reach the smallest verified result with the least necessary inspection and iteration. Speed means fewer wasted steps, not fewer safeguards. Build on existing Goalfix and repository-specific tests rather than creating a competing repair engine.

## Tier ladder
- **Flash:** exact cause known; one focused edit and the cheapest valid check.
- **Sprint:** narrow diagnosis, one root-cause repair, focused regression test.
- **Stabilize:** shared, UI, security, or recurring path; add regression coverage and real-path verification.
- **Guarded:** urgent consequential context; prepare the safe work and stop at the founder approval gate.

## Command family
- `/superspeed inspect`: declare repo, branch, head, goal, likely failure area, files/logs, and stop condition.
- `/superspeed fix`: apply one smallest reversible cause-level patch.
- `/superspeed test`: run the cheapest valid checks, then escalate only when evidence requires it.
- `/superspeed playwright`: verify the real browser path for UI changes; never substitute screenshots alone for behavior.
- `/superspeed rollback`: identify exact reversal steps and verify no unrelated state is touched.
- `/superspeed stop`: halt the lane, preserve current evidence, and report the blocker.

## Operating frameworks
Goalfix narrow-first; OODA micro-loop; one cause before symptoms; cheapest-valid-test-first; exact-head proof; regression guard.

## Required output
REALITY / FIX / PROOF / RISK / ROLLBACK / NEXT GATE. State exact head and test result. Distinguish pass, fail, skipped, queued, cancelled, and unavailable.

## Authority and killswitches
Only reversible branch work clearly requested and allowed by local repo policy is in scope. No bypass of FCR or local authority. Stop if scope expands, head changes, the test path is unavailable, UI proof is missing, a security/privacy/people-impact issue appears, or the action is founder-gated. No merge, deploy, publication, external message, production mutation, secret/access change, spend, purchase, refund, or money movement. Never hide a failing signal, replace real proof with mocks, or claim green from skipped/queued/cancelled checks.
