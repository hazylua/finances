# 0015. Use shadcn/ui as the base for the app's own components

Replaced by [0018](0018-headless-ui-until-self-is-adopted.md).

Replaces [0014](0014-starwind-ui-behind-a-local-ui-folder.md).

## Context

0014 put Starwind UI behind wrappers named after the Self design system, so each component could later be swapped for Self's. In use, Starwind's components and theme looked unfinished, and the wrappers added a second API on top of one nobody else used.

The plan has changed: instead of waiting for Self, this app grows its own design system, starting from shadcn/ui's default look. shadcn/ui is the same kind of library as Starwind (component source copied into the project), built on Tailwind v4 and Radix primitives, and its default neutral theme is a good starting point.

## Decision

- `src/ui/` holds shadcn/ui's new-york-v4 components as owned source: `button`, `card`, `field`, `input`, `label`, `native-select`, `checkbox`, `table`, `alert`, `badge`, `separator`, with `cn` in `utils.ts`. They keep shadcn's names and props, and the app edits them freely.
- App-level pieces built from them sit next to them: `AppShell.astro` (sidebar layout), `panel.tsx` (a titled card section) and `stat.tsx` (figure tiles).
- `src/ui/styles.css` is the whole stylesheet: Tailwind, `tw-animate-css` and shadcn's neutral theme as CSS variables, plus the chart palette (`--chart-1` to `--chart-5`). Charts tag marks with `data-series-fill` or `data-series-stroke` and the stylesheet colors each position.
- `components.json` points the shadcn CLI at `src/ui/`. Dependency-cruiser keeps `src/ui/` free of domain imports and fails if code outside it imports Radix, `class-variance-authority`, `clsx` or `tailwind-merge` directly.
- Form controls are native elements (`input`, `select`, `button`) where shadcn offers one, so the sign-in form and the GET filter forms work before scripts load. The checkbox is Radix's, which renders a native input for form submission.

## Consequences

- Restyling the app means editing the theme variables or the files in `src/ui/`; callers use shadcn's props (`variant`, `size`, `className`).
- shadcn's `Button` has no default `type`, so every button that doesn't submit a form needs `type="button"`.
- The shadcn CLI needs the ui.shadcn.com registry. Where it can't be reached, copy a component's source from the shadcn-ui repository (`apps/v4/registry/new-york-v4/ui/`) and change its `cn` import to `./utils`.
- The Starwind files, the wrappers and the `ui:starwind-nocheck` script are gone. The shadcn files are linted, formatted and type-checked like the rest of the app.
