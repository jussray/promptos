# Apple auth state service candidate

Not deployed. The proposed sandbox Worker has no public routes, preview URLs or workers.dev ingress, and both activation flags default to false. Its sole service-binding entry is the exact POST https://promptos-apple-auth.internal/verify. JussPay must not receive a direct Durable Object namespace binding.

The trusted PromptOS front door will need a separately reviewed APPLE_AUTH_STATE namespace binding and server-owned browser binding, start/callback/logout handling, secure session cookies, and ingress and abuse controls. The state object accepts start/complete/revoke only through that direct namespace. It verifies the provider authorization code before issuing a session; neither the service nor the state object can grant paid entitlements. The JussPay entitlement route remains the payment authority.

Configuration names and the sandbox Worker name are proposed. No live Apple Services ID, client secret, deployment, migration or provider binding is established by this candidate. The fixture exercises storage transactions in memory, not the deployed Durable Object engine. A single named state object is intentionally bounded to sandbox use; review partitioning, request deadlines, rate limits and expired record retention before production. Do not expose private tokens, secrets or customer content in telemetry.

Rollback: keep both flags false and omit the candidate Worker from release. No production state has been changed.

The candidate name is `promptos-apple-verifier-sandbox`, matching the `PROMPTOS_APPLE_AUTH` service target declared at JussPay candidate commit `8ea750333d7f5393d31c6499db61cd4e3ee723fa`. This is source configuration alignment, not deployed binding proof.
