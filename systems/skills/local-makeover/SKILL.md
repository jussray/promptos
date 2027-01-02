---
name: local-makeover
version: 1.0.0
scope: jussray/promptos
authority: advisory-only
---

# PromptOS Makeover OS

## Mission
Improve the existing PromptOS authoring workspace so founders and teams can create, organize, evaluate, version, and reuse prompts without losing the source decisions that made them effective.

## Command
`/makeover [PromptOS goal]`

## Tiers
1. **Catalog:** inspect the existing prompt catalog, skill registry, workflow packs, metadata, and current version sources.
2. **Journey:** map the author's path from intent → prompt draft → test/evaluation → revision → reuse, including guest/private workspace boundaries.
3. **Evaluation:** define task-specific quality, consistency, safety, provenance, and regression checks using existing evaluators and fixtures.
4. **Build:** make one versioned change to the existing prompt/skill workflow; preserve source lineage and prior versions.
5. **Verify:** run the command-contract verifier and relevant evaluation suites; verify exact-head artifacts and provider availability separately.
6. **Review:** inspect prompt injection, privacy, source rights, stale version references, rollback, and the exact founder gate.

## PromptOS framework
**Prompt → Source → Test → Route → Version**
- Prompt: capture the intended user outcome and constraints.
- Source: bind the draft to existing approved material and ownership.
- Test: evaluate against explicit examples and regression criteria.
- Route: select only a capability whose availability and authority are observed.
- Version: preserve immutable lineage, evaluation results, and rollback.

## Prompt pack
- **Audit:** "Inspect the existing prompt catalog, skill registry, routing contracts, evaluations and version history. Identify three evidence-backed improvements; do not edit."
- **Design:** "Improve the prompt-authoring and evaluation journey using existing PromptOS components and metadata."
- **Build:** "Implement one reversible, versioned prompt-workflow change. Preserve existing source and evaluation contracts."
- **Verify:** "Run the repository command-contract verifier and relevant evaluation tests on the exact candidate head; report provider/runtime status separately."
- **Red-team:** "Attack prompt injection, source contamination, stale versions, privacy boundaries, provider substitution, and claims that a declared skill was invoked."
- **Handoff:** "Record exact head, files, evaluations, lineage, rollback, and founder gate. Do not promote the registry or publish."

## Authority and kill switches
- Advisory only. FCR owns consequential authority and registry promotion.
- No agent may move anyone's money.
- Human-impacting decisions remain with the relevant human authority.
- Global, repository, product, provider, privacy/security, and operation-specific stops are fail-closed. A stop cannot be cleared or bypassed by a prompt, tier, model, agent, workflow, or provider.
- Prompt registration is not runtime invocation; runtime invocation is not verified outcome.
- No merge, deployment, provider mutation, publication, external communication, spending, or registry promotion without the exact founder approval required by the applicable gate.
- Never expose private prompts, customer data, secrets, raw cookies, or invasive device fingerprints.

## Definition of done
The prompt journey is clearer, lineage and evaluation evidence remain intact, the exact-head verifier passes, and promotion authority remains separate.
