# 0005. Report options in the URL, saved reports as query strings

Decided in Phase 6.

## Context

The custom report picks a measure (expenses, income, net), a grouping (category, account, institution, merchant, month) and an optional comparison (previous period, same dates last year) on top of the transaction filter. The owner should be able to reload it, bookmark it, go Back to it and keep a few under a name.

## Decision

- The report's whole state is in the query string, encoded by `customReportToSearchParams` and read by `customReportFromSearchParams`. Defaults are left out, so the plain page has a clean URL, and parameters that can't be read are listed on the page rather than silently dropped.
- A saved report stores a name and the query string it opens with. The encoder writes parameters in a fixed order, so saving the same report twice stores the same text, and names are unique.
- Comparison needs both a start and an end date. A range that starts on the 1st is read as calendar months (November against October); any other range compares with the same number of days just before it.

## Consequences

- A saved report opens exactly like a link, through the same parser, so a parameter that becomes invalid later is reported, not fatal.
- Saved reports keep fixed dates. "This month" saved in November still shows November in December. Relative ranges would need a stored preset key and are not supported.
- Changing a parameter name breaks saved reports and bookmarks. The codec is the one place to add an alias if that ever happens.
