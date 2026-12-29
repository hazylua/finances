# 0026. Draw every table with SELF 29's table suite

Amends [0022](0022-self-web-as-the-apps-only-styling.md) and [0025](0025-match-the-review-canvas.md).

## Context

SELF 29.0.0 made the Table its own component, with three looks on one markup (Ledger, Grid, Desk), lead and end cells around each row, groups and totals as kinds of row, and small components around the rows: Table toolbar, Table footer, Table detail, Pagination and Category. Its old parts (`number`, `marks`, `group`, `total`) are gone, so every table in the app had to move. 0025 held back the transactions rows and some columns until this release.

## Decision

- **The adapter keeps native table elements.** SELF Web's reference markup is all divs with `role="table"` on the frame; `src/shared/self.tsx` puts the frame on a div (toolbar, caption, grid, footer) and the grid on a `<table>`, so rows, header cells and row headers keep their semantics. The lead and end cells are always drawn, empty where a table has no lead or actions, because the grid's columns count them, and a row with fewer value cells than the table's columns is padded so totals and group rollups stay in their columns.
- **Transactions use the Ledger look**: a checkbox lead, description with the counterparty as its detail line, category, account, status as a Dot with its word, date and amount, rows grouped by day with what the day netted, the count in a Table toolbar (the Bulk bar takes its place while rows are chosen), and a Table footer with the page size and Pagination. The panel around the results is gone; the table frames itself. On a phone only the description and the amount stay.
- **Tables whose rows have two lines use Desk** (accounts and usually-by-now on the overview, recurring payments, merchants), with the second line as the row's detail. The rest use Ledger; nothing uses Grid, since nothing is edited cell by cell.
- **Category names are SELF's Category** everywhere; the app's own dot CSS is gone.
- **A Data bar column sits right after the name**, as the review canvas drew it, and drops on a phone.
- **Categories in Settings** get a Kind column; the Unused chip sits beside the name.

## Consequences

- Behavior SELF 29 describes but SELF Web doesn't run (resizable columns, row menus, open rows) isn't used.
- A row's name and detail truncate with an ellipsis in `src/shared/self.css`; SELF Web lets them run past the name's column.
- `data-kind` on a row is SELF's row kind now; a transaction's cash-flow kind moved to `data-flow-kind`.
