# PromptOS empty personal-prompt import guard

Base: `4fd186b49ce77117dd459d37603ea9523051a66f`.

- Reality: an admitted empty import could report success or invoke an unnecessary durable-library transaction. Existing prompts were not observed to be lost.
- Fix: reject empty personal-prompt imports without a write or confirmation; keep valid empty exports and existing paid admission and generation guards. Legacy preference imports retain their existing behavior.
- Proof: the focused empty-import test failed on the base and passed with the repair; ten native lock tests, state validation and the source graph build passed locally. The existing durable-library browser proof now asserts no write or confirmation. Local browser execution remains unverified because the runner could not obtain Chromium; hosted/browser and approval evidence remain separate.
- Rollback: revert this isolated source change through a reviewed PR; no schema or configuration changes.
- Next: verify exact hosted checks and browser proof before requesting any merge. No production change.
