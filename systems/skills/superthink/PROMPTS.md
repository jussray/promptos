# SUPERTHINK prompt pack (draft)

## Strategic map
"Run /superthink map at the [tier] tier. Inspect [authoritative source] first. Map the intended outcome, decision owner, source of truth, product boundaries, dependencies, current evidence, unknowns, and stop condition. Return only supported findings and the smallest useful next move."

## Decision brief
"Run /superthink decide. Compare no more than three viable paths using user value, proof strength, cost/complexity, reversibility, compatibility, privacy/safety, and time-to-verified-outcome. Challenge the premise before selecting. Recommend one path and explain what evidence would change the decision."

## Architecture pass
"Run /superthink architect. Reuse existing repositories, assets, skills, and stable interfaces. Assign ownership by product boundary. Define contracts, sequencing, failure isolation, kill switches, rollback, and tests. Do not create a competing authority plane."

## Red-team pass
"Run /superthink redteam. First try to disprove that the requested change is necessary. Then attack the chosen plan for authority escalation, stale evidence, security/privacy failures, human impact, product-boundary leakage, regressions, and incomplete recovery. Revise or stop."

## Proof handoff
"Run /superthink proof and /superthink handoff. Bind the work to exact repository, branch, head, files, tests, runtime evidence, proof invalidation conditions, rollback, unresolved unknowns, and one next gate. Do not claim execution or deployment from a plan."
