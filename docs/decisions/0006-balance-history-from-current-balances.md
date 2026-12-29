# 0006. Rebuild past balances backwards from today's

Decided in Phase 6.

## Context

The dashboard shows month-end balances for the last 12 months, per account and as net position. The app stores each account's current balance and its transactions. It has no record of past balances: the provider reports only the current one, and syncs before an account was connected never happened.

## Decision

A month-end balance is today's balance minus every transaction dated after that month (`balanceHistory` in `src/reports/rules.ts`). An account's line starts at the month of its first stored transaction, since anything earlier is unknown. Net position is shown only for months where every account in that currency has a value, so a missing account never looks like a drop.

## Why not store snapshots

Snapshotting balances on each sync would only cover the time since the feature shipped, and would disagree with the transactions whenever the provider rewrites history (credit card transactions are deleted and re-created when a bill closes). Deriving from transactions shows a full year on day one and stays consistent with the reports.

## Consequences

- Past balances are only as right as the stored transactions. A transaction the provider never sent shifts every earlier month by its amount.
- Transactions in a currency other than the account's, which the provider sends when it has no converted amount, can't be subtracted and are skipped, so those months are approximate.
- Pending transactions are subtracted like posted ones. If an institution's current balance leaves pending transactions out, the months before one are off by its amount until it posts. This hasn't been checked against a real bank's data.
