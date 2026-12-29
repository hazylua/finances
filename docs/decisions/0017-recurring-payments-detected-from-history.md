# 0017. Detect recurring payments from history instead of storing them

## Context

The recurring payments report lists subscriptions, bills and installments with what they cost per month and per year. Banks don't mark a charge as recurring, and Pluggy's data has no subscription field, so either the user lists them by hand or the app finds them.

## Decision

`recurringPayments` in `src/reports/rules.ts` finds them on every request from the classified transactions, like the other reports (0003). Nothing is stored.

- Charges are expenses that took money out, grouped by currency and merchant: the counterparty when the bank names one, else the description, folded for matching and without the words that hold digits, since banks append dates and installment numbers ("PARC 03/12").
- A group is recurring when the median gap between charges falls in a cadence's window (weekly 5–9 days, every two weeks 12–17, monthly 26–35, every three months 84–99, yearly 350–380), at least 75% of the gaps fit that window, and at least 75% of the amounts are within 40% of the median amount. It needs three charges, or two for a yearly charge of the same price.
- A group that fails is tried again split by exact amount, for a merchant billing two plans.
- A payment is active until its next expected charge is late by more than a grace period (4 days weekly up to 31 days yearly), then it is listed as stopped.
- The yearly cost is the median amount times the charges per year; the monthly figure is that over twelve.

## Consequences

- New subscriptions show up after their third charge with no setup, and cancelled ones move to "stopped" on their own.
- The rules are heuristics. A store visited on a steady schedule at a steady price can show up, and a bill whose amount swings by more than 40% can be missed. If that happens with real data, the next step is letting the user confirm or hide a payment, stored by its key.
- Installments show up as monthly payments until they end, which matches what they cost each month.
