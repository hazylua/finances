# 0014. Use Starwind UI behind a local `ui/` folder until Self is ready

Replaced by [0015](0015-shadcn-ui-as-the-base-for-the-apps-components.md).

## Context

The app shipped unstyled on purpose: Tailwind utilities only, no reset, no theme, waiting for a styling layer. The owner's Self design system will eventually provide the components, but it isn't ready for this app yet, and the bare browser defaults make the app hard to use in the meantime.

Starwind UI copies component source into the project (like shadcn/ui), with React versions of each component, Tailwind v4 classes and accessible behavior. Its components are plain files in the repository, not a dependency the app's code is written against.

## Decision

- Starwind's React components live in `src/ui/starwind/`, added by its CLI and not edited by hand. `starwind.config.json` points the CLI there.
- `src/ui/` holds the app's own components, each named after its Self counterpart: `Button`, `Field`, `Fieldset`, `TextControl`, `Notice` and the `Table` parts. Their props follow Self's axes (a button's `variant` is `primary | secondary | danger | ghost | link`, a notice's `kind` is `notice | failure`), not Starwind's, and they take no `className` for restyling. `Checkbox` has no Self counterpart yet.
- Everything else imports from `src/ui/index.ts`. Dependency-cruiser fails if code outside `src/ui/` imports `src/ui/starwind/` or Starwind's packages.
- `src/ui/styles.css` is the whole stylesheet: Tailwind, including its reset, with Starwind's theme.
- Buttons and text controls are native elements with Starwind's classes, so the sign-in form and plain GET forms work before scripts load.

## Consequences

- Moving a component to Self replaces one file in `src/ui/` and no caller. Moving the theme replaces the import in `src/ui/styles.css`.
- Starwind's source is written without `exactOptionalPropertyTypes`, which this project turns on. After `starwind add` or `starwind update`, run `pnpm ui:starwind-nocheck` to mark the vendored files `@ts-nocheck`; the wrappers stay type-checked. The CLI also tries to install `@astrojs/react` 6 when it detects Astro: keep the version in `package.json`.
- Tailwind's reset is back, so headings and links get base styles in `src/ui/styles.css`. The e2e check that no reset is loaded is replaced by one that the stylesheet is.
- Overview figures and charts still have no component of their own; they wait for Self's `stat` and `chart`.
