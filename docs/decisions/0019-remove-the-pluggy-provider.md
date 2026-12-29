# 0019. Remove the Pluggy provider

Replaces [0007](0007-no-encryption-for-pluggy-item-ids.md) and [0008](0008-webhook-verification-in-the-pluggy-bucket.md).

## Context

The `pluggy/` bucket connected banks through Meu Pluggy: an API client, a `BankingProvider`, a signed webhook endpoint with a stored event queue, Astro Actions and the `pluggy:connect` script. The app is being reset to a smaller base, and the bank connection is not part of it.

## Decision

- `src/pluggy/`, `/api/webhooks/pluggy`, `scripts/pluggy-connect.ts`, the webhook e2e test and the `PLUGGY_*` environment variables are removed.
- Migration 0005 drops `pluggy_webhook_events`, which only held notifications waiting to be processed.
- The `BankingProvider` contract in `src/sync/`, the connection, account and transaction tables, and the Cron Trigger stay, with the fake provider as the only implementation. A future provider plugs in at `src/app/providers.ts`.
- Connections already stored with the provider name `pluggy` and their transactions are kept. Their syncs fail as `provider_not_configured` until they are deleted or a provider with that name is registered again.

## Consequences

- Nothing brings real bank data in. Adding a provider means implementing `BankingProvider` and registering it.
- The `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` and `PLUGGY_WEBHOOK_SECRET` Worker secrets are unused and can be deleted with `wrangler secret delete`.
