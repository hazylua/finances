# 0004. Page the transaction list on the server, no virtualization

Decided in Phase 6.

## Context

The transactions page used to receive every matching row and let TanStack Table sort and page them in the browser. On the ten-year test set that was 8 MB of row data for an unfiltered view. The foundation doc allows virtualization only where measurement shows a need.

## Decision

The `reports.transactions` Action takes the filter, a sort column and direction, a page index and a page size of 25, 50 or 100, and returns one page and the total count. The table runs in TanStack's manual sorting and pagination mode. The page now weighs about 64 KB.

## Consequences

- The browser never renders more than 100 rows, so virtualization would add complexity without a measured gain. It is not used anywhere.
- Each page change is a round trip, which costs the in-memory report time from [0003](0003-reports-computed-in-memory.md).
- Sorting rules live on the server (`sortTransactions`), so client and server can't disagree about order.
