# SUPERSPEED prompt pack (draft)

## Inspect
"Run /superspeed inspect at [tier]. Before broad reading, state authoritative repo, target branch/head, goal, suspected failure area, exact files/logs needed, and stop condition. Inspect only those sources first."

## Repair
"Run /superspeed fix. Find one evidenced root cause. Make the smallest reversible patch on the authorized working branch. Preserve unrelated work. Do not merge or deploy."

## Verify
"Run /superspeed test. Start with the cheapest valid test for the changed surface, then escalate only if needed. Report exact command/result and classify queued, skipped, cancelled, unavailable, fail, or pass accurately."

## Browser path
"Run /superspeed playwright for the real user journey. Use user-visible locators, assert outcomes, capture screenshots/traces on failure, and verify the exact branch/head. If browser tooling is unavailable, mark BLOCKED."

## Stop and recover
"Run /superspeed stop or rollback. Halt on drift, unclear authority, privacy/safety risk, or missing evidence. Give exact safe reversal steps and the next authorized gate."
