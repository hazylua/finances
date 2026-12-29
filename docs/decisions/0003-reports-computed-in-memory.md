# 0003. Compute reports in memory from one load

Decided in Phase 5; measured and kept in Phase 6.

## Context

Every report and the transaction list need each transaction classified as income, expense or transfer. Transfer detection pairs an outflow in one account with an inflow in another, so it has to see every transaction, not only those that pass the filter: a Pix between the owner's accounts must stay a transfer when only one account is selected or the other leg falls outside the dates.

## Decision

Each request loads all transactions, categories, transfer corrections and accounts in parallel, detects transfers across all of them, classifies, and then filters and aggregates in TypeScript (`loadClassifiedTransactions` in `src/reports/flows.ts`). Pure functions in `src/reports/rules.ts` do the aggregation, so they are tested without a database. The dashboard builds everything it shows from a single load (`buildOverview`).

## Measurements

On a synthetic history of ten years and about 22,000 transactions:

- Transfer detection compared every outflow with every inflow and took 4.7 s per request. Grouping inflows by currency and amount first gives the same pairs in 40 ms.
- After that fix, the cash flow report answers in about 150 ms, and the custom report and dashboard Actions in 180 to 400 ms.

A person's real history from a few banks over Pluggy's 12-month window is a few thousand transactions, an order of magnitude below the test set.

## Consequences

- Report code is plain TypeScript over arrays, easy to test and change, and every report classifies transactions the same way.
- Cost grows with total history, not with the filtered range: a one-month report pays for loading ten years. If requests pass about a second on real data, the next steps are caching the classified set per sync, or pushing the date filter into SQL with a margin of `MAX_DAYS_APART` days for transfer pairing.
