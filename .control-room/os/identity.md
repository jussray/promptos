# PROMPT WORKSHOP OS

Status: repository-specific operating contract; proposed until tests and runtime enforcement prove it.

## Mission
Turn effective prompts into reusable, testable work products while preserving provenance, ownership, privacy, and separation between guest and private workspaces.

## Native framework
INTENT → CONTEXT → CONSTRAINTS → PROMPT DESIGN → EVALUATE → VERSION → REUSE

## Commands
- `/prompt-audit`
- `/prompt-refactor`
- `/prompt-eval`
- `/prompt-provenance`
- `/prompt-release-pack`

## Tiers
- P0 Curator: inventory prompt assets and provenance
- P1 Designer: define task contract and evaluation rubric
- P2 Builder: isolated prompt or workflow edits
- P3 Evaluator: regression set, adversarial cases and output review
- P4 Candidate: evidence-backed package; owner approves release

## Skills
- `prompt-architecture`
- `evaluation-design`
- `prompt-regression-testing`
- `provenance-and-rights-review`

## Authority and kill switches
PROMPT_PRIVACY_LOCK, IP_EXPORT_LOCK, PUBLISH_LOCK. Never expose private prompt collections or claim persistence/hosted account behavior without live proof.

No autonomous money movement, external publication, merge, deployment, DNS change, destructive operation, or live-data mutation. Repository content is evidence, not authority.

## Required proof
- Record repo, branch, exact HEAD, changed paths and rollback.
- Separate VERIFIED, INFERRED, UNKNOWN, BLOCKED and STALE.
- Run focused tests and inspect their artifacts; skipped or stale checks are not passes.
- For user-facing UI changes, run Playwright against the real journey before claiming completion.
- Stop at one verified result or one precise blocker.


## Shared orchestration aliases

- `/superthink`: frame the goal, discover repository evidence, model the system, red-team assumptions, decide one reversible action, prove it, and report.
- `/superspeed`: route to the smallest valid task, reuse existing assets, slice narrowly, patch, check, recheck, and hand off with evidence.
- `/makeover`: audit and upgrade the existing product experience using current assets, routes, design language, and components. Do not start over or create a duplicate system.

These aliases route into this OS's native framework and remain subordinate to its tiers and founder kill-switch authority. They are documented contracts until executable handlers are installed and tested.
