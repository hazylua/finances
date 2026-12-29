# 0008. Verify webhook signatures in the pluggy bucket

Replaced by [0019](0019-remove-the-pluggy-provider.md).

Decided in Phase 4; confirmed in the Phase 6 security review.

## Context

The foundation doc calls for validating every external input at the boundary with Zod. The Pluggy webhook is the one route open to the internet without a session. Its signature is an HMAC-SHA256 over the exact bytes of the body, so parsing the JSON first and re-serializing it would break verification.

## Decision

The route in `src/pages/api/webhooks/pluggy.ts` reads the raw body up to 1 MiB and hands it, the `X-Pluggy-Signature` header and the configured secrets to `receivePluggyWebhook`. The pluggy bucket checks the signature and timestamp (5-minute tolerance, timing-safe comparison, several secrets accepted during a rotation), and only then parses the body with Zod and stores the event. Processing happens after the 200 response.

## Consequences

- Nothing from an unsigned request is parsed or stored.
- The Zod validation still happens, inside the bucket rather than in the route, next to the other Pluggy API shapes in `src/pluggy/schemas.ts`.
- Without `PLUGGY_WEBHOOK_SECRET` the route answers 404, so a deployment that doesn't use webhooks exposes nothing.
