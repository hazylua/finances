# 0020. Use Tailwind v4 with Preflight and its default theme for a plain layout

Replaced by [0022](0022-self-web-as-the-apps-only-styling.md): SELF Web is the app's only styling.

Partly replaces [0018](0018-headless-ui-until-self-is-adopted.md): its rule that the app ships no reset and no theme until Self is adopted.

## Context

0018 took the app back to unstyled HTML. The pages were usable but hard to scan: browser-default tables, forms and headings, and no layout. The app needs a simple, organized layout now, without bringing back a component kit.

## Decision

- `src/app/tailwind.css` imports all of Tailwind v4: Preflight, the default theme and utilities.
- Its base layer gives the semantic HTML the components render a plain look: type sizes, tables, form controls, buttons, and each `main` section as a card. Components stay free of styling classes.
- Pages and the layout arrange themselves with utility classes: a top bar with the navigation, the provider picker and Sync now, and a centered content column.
- No component kit, icon set or web font. `e2e/home.spec.ts` checks that the stylesheet loads.

## Consequences

- The look lives in one file. Adopting Self replaces that base layer and the few utility classes on pages, as 0018 planned.
- Preflight means a component that leaves something unstyled now shows Tailwind's reset rather than the browser default; the base layer has to cover any new element type a component starts using.
