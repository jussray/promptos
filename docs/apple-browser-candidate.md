# Apple browser front-door candidate

The isolated front-door candidate preserves the existing public worker as its fallback and adds disabled, exact-host POST start, callback and logout routes. The state service supplies the Apple audience, state and nonce; the browser binding and session are held in secure HttpOnly host cookies. No paid access, public UI, payment operation or real provider verification is established by this change.

Local Node 22.16.0: the new browser suite failed on missing implementation, then 7/7 passed with a synthetic state service. The hosted suite must verify the changed state contract and configuration. The candidate has no public routes and all flags are off. Actual Apple form-post origin, cookie behavior in Safari, provider configuration, rate limits, stream deadlines, logout failure handling and real Durable Object persistence need runtime proof. Keep deployment separate; no provider credentials or financial changes are included.

Apple's documented form-post authorization response is the basis of the callback contract: https://developer.apple.com/documentation/signinwithapplerestapi/request-an-authorization-to-the-sign-in-with-apple-server.

Rollback: omit this isolated candidate. The existing public front door remains unchanged.

## Private workspace admission candidate

The account view can separately check the existing provider's `/prompts/admit` route after state-session validation and active JussPay entitlement. It forwards only the HttpOnly session credential through a fixed private sandbox service binding, validates the Apple-qualified subject and exact admission response shape, and renders a status only. No subject, token, provider body, payment route, or workspace launch is exposed. The additional flag defaults false, all existing flags remain false, and the sandbox provider must be separately deployed and verified at an approved compatible candidate. The existing provider is not assumed to exist because a binding is declared. Full browser workspace mediation, per-request authorization and live Safari verification remain outstanding.

## Apple admission service alignment (2026-12-06)

The previous provider target used the Google JWT-only paywall, which cannot validate an opaque Apple session. The isolated candidate now targets `promptos-apple-admission-sandbox`. Its only route is a status-only admission check: independently verify the Apple session through the private verifier, read existing PromptOS entitlements through JussPay, and fail closed for all other routes, redirects and invalid responses. No workspace operations, checkout, account linking or live changes. Local Node 22.16.0: missing module reproduced, then 6/6 synthetic tests passed. The repository CI and actual service bindings require separate verification. All activation flags remain false; existing Google provider configuration is unchanged. Rollback: omit the candidate or revert its isolated configuration and code.
