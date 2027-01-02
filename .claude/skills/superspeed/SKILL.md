---
name: superspeed
description: Public command registration for bounded verification of prompt execution paths, persistence and provider boundaries.
version: 1.0.0
status: public-safe-command-interface
scope: jussray/promptos
authority: non-authorizing
---

# SUPERSPEED

**Command:** `/superspeed [goal]`

This public file registers the command identifier and its non-authorizing boundary only.

- Purpose: bounded verification of prompt execution paths, persistence and provider boundaries.
- Execution: `executionAllowed: false`.
- Private profile: detailed tiers, frameworks, prompts, specialist commands and repository-specific methods remain in the private founder-controlled profile source.
- Fallback: if the authorized private profile is unavailable, remain read-only and report that it is unavailable.
- Authority: command invocation never authorizes a merge, deployment, publication, external communication, payment action or human-impacting decision.
- Evidence: separate source, tests, provider receipts and runtime behavior. Queued, skipped, cancelled, stale or mocked checks are not passes.
- Stop: founder STOP/revocation takes precedence and cannot be reset by an agent.
- Money: no agent may request, collect, charge, refund, transfer or spend anyone's money. Notify the founder about payment and service events; the founder decides the next human-impacting gate.

## Definition of done

The public command is discoverable, non-authorizing, and does not expose private prompts, proprietary methods, execution credentials, customer data or provider secrets.
