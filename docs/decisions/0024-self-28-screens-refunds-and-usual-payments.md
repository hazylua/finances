# 0024. SELF 28 screens, refunds and usual payments

Amends [0022](0022-self-web-as-the-apps-only-styling.md).

## Context

A review of the app's looks and of SELF found that nothing on a screen led: one weight, one gap, a top bar and a footer around every page, money in mono, panels with grey title bands. SELF 28.0.0 answers that with a lead per screen, indigo for actions, three weights, four distances between components, a sidebar-led workbench frame and components for money (Amount, Data bar, Filter bar, Bulk bar and others). The same review asked two things of the product: uncategorized refunds counted as income, and the overview said nothing about bills that hadn't come yet.

## Decision

- **The app follows SELF 28.0.0.** vendor/self-web is SELF Web 28.0.0, and the frame is SELF's sidebar-led workbench frame: wordmark, places and saved reports in the sidebar, the sync status, Settings and Sign out at its foot, and a tab bar on phones. There is no top bar or footer. The six faces the app draws are preloaded, since SELF Web's fonts are `font-display: optional`.
- **Each screen has one lead panel**, marked by the brand stripe: the net position on the overview, cash flow on the reports page, active payments on the recurring page.
- **Money out is purple and money in teal in charts; balances take the text color.** Tables show money in with a `+`.
- **Filters are a filter bar**: a search field, a Filter menu per filter, Apply, and a Filter chip per filter in force. The menus are `<details>` elements, so the bar works before scripts load.
- **Categories get a color from their id**, one of SELF's six series, so a category keeps it when others are added or renamed. Organizze's own colors are not read.
- **Categories move to Settings**, as a table with each category's kind and transaction count, and the form to add one.
- **Mark as refund.** Uncategorized money in that counts as income can be marked as a refund. The app finds the purchase it gives money back for (the latest earlier expense in an expense category, within 120 days, from the same merchant, else on the same account for the same amount) and files the refund under that purchase's category. Money in under an expense category already lowers that category's spending, so nothing else changes and nothing new is stored.
- **Usually by now.** The overview lists up to five of last month's charges, up to today's day of the month, whose merchant hasn't charged this month yet, largest first. It is worked out on each visit; nothing is stored.
- **The net position is a step chart of daily balances** from the first stored transaction (at most a year back), with a dashed line where the history starts. The month-end balance-by-account chart left the overview.

## Consequences

- Category colors repeat once there are more than six categories, and a category's color differs between databases.
- Marking a refund changes the category of one transaction only; the purchase keeps its own. Unmarking is picking another category, or none, in the table.
- The sidebar is drawn on the server, so a report saved or deleted on the custom report page shows there from the next page on.
- `BalanceHistoryReport` and `buildBalanceHistory` stay in the reports bucket, unused by any page for now.
