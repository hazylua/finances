# 0025. Match the review canvas

Amends [0024](0024-self-28-screens-refunds-and-usual-payments.md).

## Context

SELF 28 and the screens of 0024 followed the review canvas, but not all of it: the canvas drew a light mode switch in Settings, a two-column Settings page, diverging cash-flow columns, category tables with shares, a chart of this month's spending against last month's, a range switch on the net position, and dates written in words. The app should match it. The transactions table's rows wait for SELF's table suite.

## Decision

- **Dates in sentences and axes are written in words, in English** ("1–16 December 2026", "2 Nov", "Nov 2026"), as the words around them are; figures and dates in table cells keep the display locale (pt-BR).
- **The mode is kept in a `mode` cookie on this device**, set from Settings (Light, Dark, System) by a POST to `/appearance`, and drawn by the server on `<html data-mode>`, so no script runs and nothing flashes. No cookie means the system's mode. This brings back what 0016 did for the mode only; accents stay SELF's.
- **The sidebar counts transactions without a category** on Transactions. Every page reads the classified transactions for it, as the reports already do.
- **Charts swap for their table twin from a switch in the panel's head**, a checkbox drawn as an icon button, so it works before scripts load.
- **Cash flow is diverging columns**: money in up, money out down, the net as a tick, every month of the period in its place and a dashed line where the history starts. The reports page shows four stats, the savings rate among them, and category totals as tables with each one's share.
- **The overview shows this month's spending day by day against last month's**, beside the category table, and the net position chart can span one month, three or all of the history (`?net=1m|3m`).
- **Phones get a top bar** with the wordmark, the sync state and Sync now, which submits the sidebar's own form while the drawer is closed. Tables drop their bar and chip columns below 768px so the money fits.

## Consequences

- Not matched yet: transactions rows, column changes in the Accounts and Categories tables, connection icons with Edit and "Add a connection", and a 40px sign-in button (SELF has 32 and 24). These follow SELF's table suite or need SELF changes first.
- e2e assertions read the English month names.
