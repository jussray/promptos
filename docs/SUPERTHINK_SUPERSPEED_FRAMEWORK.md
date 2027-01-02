# PromptOS Superthink + Superspeed framework

PromptOS owns the reusable reasoning and workflow definitions. Founder Control Room owns governance, exact-action approval, execution receipts, and release authority.

## /superthink — strategic decision architecture
1. **Scout:** bind the goal to the authoritative repository/source, current state, constraints, and unknowns.
2. **Architect:** compare at least two durable approaches, dependencies, user value, and reversibility.
3. **Adversary:** challenge both the premise and the selected design; inspect privacy, security, accessibility, failure modes, and hidden costs.
4. **Decision:** produce a concise recommendation, evidence plan, risks, rollback, stop conditions, and exact founder gate.

## /superspeed — verified delivery compression
1. **Quickscan:** establish repo, branch, exact SHA, failure signal, relevant files/logs, and stop condition.
2. **Sprint:** choose one root cause and one smallest reversible implementation slice.
3. **Parallel:** batch independent read-only inspection and tests; serialize conflicting writes and state changes.
4. **Proof:** run cheapest valid checks, focused tests, exact-head CI, and Playwright for UI/runtime changes.

## Shared framework
Observe → orient → decide → act within authority → verify → record. Preserve existing project assets and unique product boundaries. A faster workflow may remove redundant steps, never required evidence or approvals.

## Authority and kill switches
- All tiers are advisory metadata. They do not confer permissions.
- FCR is the authority source for consequential actions.
- Global, repository, product, provider, privacy/security, and operation-specific kill switches must fail closed for their scope.
- An active stop blocks the affected operation until the authorized owner clears it with current evidence.
- No prompt, skill, command, model, agent, automation, or provider may override or clear a stop.
- PromptOS cannot approve merges, deployments, publication, migrations, provider changes, secret access, or financial actions.
- Never move money or expose private user/customer data.

## Prompt assets
The two workflow JSON files are canonical prompt/workflow entrypoints. The paired skill definitions provide execution discipline and output contracts. New prompt variants should be added only when they create a distinct, tested use case; do not inflate the library with thousands of near-duplicates.
