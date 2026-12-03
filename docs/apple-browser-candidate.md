# Apple browser front-door candidate

The isolated front-door candidate preserves the existing public worker as its fallback and adds disabled, exact-host POST start, callback and logout routes. The state service supplies the Apple audience, state and nonce; the browser binding and session are held in secure HttpOnly host cookies. No paid access, public UI, payment operation or real provider verification is established by this change.

Local Node 22.16.0: the new browser suite failed on missing implementation, then 7/7 passed with a synthetic state service. The hosted suite must verify the changed state contract and configuration. The candidate has no public routes and all flags are off. Actual Apple form-post origin, cookie behavior in Safari, provider configuration, rate limits, stream deadlines, logout failure handling and real Durable Object persistence need runtime proof. Keep deployment separate; no provider credentials or financial changes are included.

Apple's documented form-post authorization response is the basis of the callback contract: https://developer.apple.com/documentation/signinwithapplerestapi/request-an-authorization-to-the-sign-in-with-apple-server.

Rollback: omit this isolated candidate. The existing public front door remains unchanged.
