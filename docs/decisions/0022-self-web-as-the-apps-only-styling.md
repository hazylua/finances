# 0022. Style the app with SELF Web, vendored at a recorded release

Replaces [0020](0020-tailwind-with-preflight-for-a-plain-layout.md), and completes [0018](0018-headless-ui-until-self-is-adopted.md).

## Context

0018 planned for SELF, hazylua's design system, to become the app's only styling, and 0020 gave the app a plain Tailwind look until then. SELF now has an HTML implementation, SELF Web: tokens as custom properties, its fonts, a page base, spacing and layout classes, and every component as CSS over `data-scope`/`data-part` markup, all generated from SELF's definition in the designs repository. It ships three ways: linked from hazylua.dev, as the private `@hazylua/self-web` package on GitHub's npm registry, or copied.

## Decision

- **SELF Web is the only styling.** Tailwind, `src/app/tailwind.css` and both Tailwind packages are gone. SELF Web's own spacing and layout classes (`stack`, `row`, `grid cols-N`, `gap-N`) replace the utilities.
- **Vendored, not installed.** `vendor/self-web/` holds SELF Web's six stylesheets and its fonts, copied from a designs checkout at a release tag by `scripts/update-self-web.sh`, which also writes `DESIGN_SYSTEM_VERSION`. The package would need a token to install locally and Manage Actions access for this repository's CI; linking hazylua.dev would leave `pnpm dev`, the e2e server and a self-hosted copy without styles. Vite bundles the copy, fonts included, so the app serves everything itself.
- **A thin React adapter.** `src/shared/self.tsx` writes SELF Web's markup for the components the app uses (Button, Panel, Stat, Delta, Chip, Notice, Text control, Field, Fieldset, Checkbox, Segmented, Description list, Table). Astro pages render the same components on the server without hydrating. Native controls carry the parts (an `input` is a Text control's value, a `select` its select, a `button` a Button's container), so forms still work before scripts load. `src/shared/self.css` holds what those native elements need beyond SELF Web's reset.
- **Tables stay tables.** SELF's Table is laid on native `table`, `tr`, `th` and `td`, with the row groups set to `display: contents`, so rows keep their semantics and every row still lays its cells in the table's grid.
- **What SELF Web doesn't draw, the app draws from SELF's rules and tokens only.** The workbench frame pattern (`src/app/frame.css`) and the charts' paint (`src/app/charts.css`). Nothing else is styled by hand.
- **The frame is a sidebar layout.** A Room header holds the wordmark, the provider select, Sync now and Sign out; a Room sidebar holds the pages as SELF Nav items (a row above the content below 1024px); the Desk content opens with the page's title and its own actions. Signed out, the wordmark sits above one centred Panel. The wordmark's name part takes the accent, which it inherits from its container.
- **Mode and density** follow SELF: `data-mode="system"` and `data-density="compact"` on the root.

## Consequences

- A SELF release reaches the app by running the script on its tag, reading SELF's changelog from the recorded version and adjusting `src/shared/self.tsx`, then committing. Never record a version whose changes aren't applied.
- Gaps reported to SELF, which the app works around until SELF covers them:
  - The workbench frame and every other pattern have no SELF Web CSS.
  - The sidebar has no icons: the adapter only carries the few glyphs it needs, and SELF Web ships no icon set.
  - The Table has one text column. The transactions list puts its account, kind, status and category in the row's marks, so the account column is no longer sortable from the header.
  - A Table's marks cell is `fit-content` at the column's start, so rows with different marks end ragged; `self.css` stretches it.
  - The Chart draws at most two lines, with no bars or columns and no readout. The app keeps its own D3 charts, painted with SELF's series tokens, and STYLES.md's rule that a few values compare as a table with Meters isn't applied yet.
  - `checked` is an axis the markup sets, not a state of the native control, so `self.css` mirrors `:checked` for checkboxes on pages without scripts.
- No light/dark switch in the app yet: the system setting decides.
