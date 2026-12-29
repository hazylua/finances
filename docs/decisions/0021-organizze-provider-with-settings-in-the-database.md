# 0021. Read bank data from Organizze, with provider settings in the database

## Context

After 0019 the app had no live data. Organizze already aggregates the user's banks and cards and has a REST API (v2, HTTP Basic with the account email and an API key, active license required). The user wants to set the provider up from the app, including the API key and how often it syncs, and to sync on demand from the top bar.

## Decision

- `src/organizze/` implements `BankingProvider` over the API. One connection per Organizze account, with the email as its external id, under an "Organizze" institution.
  - Accounts: `/accounts` (not archived, not cards), each with today's balance from `/balances`. Cards: `/credit_cards`, each owing the balance of the invoice whose period holds today, as a negative amount.
  - Transactions: `/transactions` for a date window, following the `Link` header's next pages. Organizze has no change feed, so removals are `missing_since`: the first sync reads 24 months, later ones the last 90 days. Expenses keep Organizze's negative sign; unpaid transactions are pending. Card purchases belong to the card (`card:<id>`), the rest to their account (`account:<id>`).
  - 401 and 403 mean the credentials need replacing, 429 waits for `Retry-After` (60 seconds without one), and anything else is a transient outage.
- `provider_settings` holds each provider's settings: on or off, the sync interval, non-secret options and the sealed API key. Keys are sealed with AES-256-GCM (`shared/secret-box.ts`) under the `SETTINGS_ENCRYPTION_KEY` Worker secret, with the provider name as additional data, and never sent to the browser. A form leaves the key empty to keep the stored one.
- The sync interval is a choice between 15 minutes and a day. The Cron Trigger runs every 15 minutes and syncs each connection whose provider's interval has passed; a provider turned off is skipped. `SyncDependencies` now looks providers and intervals up per call (`provider`, `syncInterval`), so saved settings apply to the next sync without a deploy.
- The top bar lists the providers with connections, labelled "icon - name", with a Sync now button that syncs every connection of the chosen one. Both forms work without scripts, as Astro form actions.

## Consequences

- Organizze is a second aggregator in the chain: its categories, rules and account names are not imported, and its data is as fresh as Organizze's own bank sync.
- The amount sign and the invoice balance are taken from Organizze's conventions, which its documentation does not spell out. Check the first real sync against the Organizze app.
- Losing or rotating `SETTINGS_ENCRYPTION_KEY` makes the stored key unreadable. Organizze then counts as not configured until the key is entered again.
- A cron run every 15 minutes costs one Worker invocation and a few queries even when nothing is due.
