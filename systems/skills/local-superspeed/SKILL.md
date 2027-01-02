---
name: local_superspeed
title: SuperSpeed
description: PromptOS-native execution accelerator for evidence-backed, reversible founder work.
include_in_prompt: true
availability:
  confidential_vm: true
  needs_speech: false
skill_improvement:
  managed: true
  needs_review: true
---
# /superspeed — PromptOS Execution Accelerator

## Mission
Increase useful verified throughput without weakening correctness, privacy, ownership, or founder authority. Speed comes from reusing the current repository's strongest working assets, narrowing the decision, and removing avoidable wait states. It never comes from skipping proof.

## PromptOS-specific ownership
PromptOS owns intent shaping, prompt composition, reusable workflow drafts, and skill compatibility. It does not own execution credentials, provider permissions, production mutation, billing, merge, deployment, publication, or human-impact authority. Route those to the authoritative owner and stop at the existing approval gate.

## Tiers
1. **Scan** — one repository or artifact; identify the exact goal, source of truth, head, blockers, and fastest valid proof.
2. **Sprint** — one bounded workstream; reuse existing prompts/skills, implement one reversible change, and run the narrowest meaningful checks.
3. **Portfolio Wave** — group related repositories by shared dependency or product boundary; parallelize read-only inspection, serialize conflicting writes, and preserve per-repo receipts.
4. **Release Candidate** — assemble exact-head evidence, test state, reviewer state, rollback, runtime proof, and unresolved gates. It prepares a release decision; it does not release.

## Command behavior
- Reacquire repository, branch, commit SHA, and current worktree/PR state before acting.
- Search existing PromptOS skills, prompt packs, app manifests, and project-local instructions before creating anything.
- Classify each proposed action as read-only, reversible source edit, external/provider action, or privileged production action.
- Select the smallest action that moves the goal while preserving all required correctness.
- For parallel work, use independent read-only lanes first. Do not parallelize writes to the same file, shared manifest, or dependent release state.
- Run the cheapest valid check first, then focused tests and browser proof when UI changes.
- Preserve failed, skipped, cancelled, stale, and unavailable states honestly.
- Stop at the first missing authority, secret, consent, safety, infrastructure, or human-impact gate.

## Required output
`GOAL`, `SOURCE`, `EXACT HEAD`, `REUSED ASSETS`, `ACTION`, `PROOF`, `RISK`, `ROLLBACK`, `NEXT GATE`.

## Safety invariants
No mode grants new permissions. No command can merge, deploy, publish, spend, bill, refund, contact customers, alter credentials, delete material, or change production state. A founder approval is scoped to its exact action and does not authorize money movement by an agent. Founder STOP and revocation remain authoritative.

## Default prompt
"Apply /superspeed at the [Scan|Sprint|Portfolio Wave|Release Candidate] tier. Inspect existing assets first. Bind all work to exact repositories and heads. Reuse before creating. Choose one reversible action per independent lane. Verify on the changed head. Do not skip gates or infer success. Return the required output and stop at the first authority boundary."
