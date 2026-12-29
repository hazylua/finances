# 0016. Keep the theme in cookies and render it on the server

Replaced by [0018](0018-headless-ui-until-self-is-adopted.md).

## Context

The top bar has a light/dark switch and an accent color picker, and the choice has to survive page loads. The usual way, a small inline script in `<head>` that reads `localStorage` and sets a class before the first paint, doesn't fit here: Astro's Content-Security-Policy only allows the scripts it emits and hashes, and an inline script would need its own hash kept in step by hand. Applying the theme from a hydrated island instead would flash the default theme on every page load.

## Decision

- The choice lives in two cookies under the app's path, `theme` (`light` or `dark`) and `accent` (a name from `src/ui/theme.ts`). The theme controls set them with `document.cookie` and change `<html>` at once.
- `AppLayout.astro` reads the cookies and renders `<html class="dark" data-accent="violet">`. Pages are never cached (`Cache-Control: no-store`), so each one carries the visitor's current theme.
- With no `theme` cookie the page follows the system: the `dark` variant in `src/ui/styles.css` also matches `prefers-color-scheme: dark` when `<html>` doesn't have `.light`.
- Accents are the shadcn website's color themes, as CSS blocks keyed on `data-accent` that replace the primary color and the chart palette.
- The accent menu is not modal: Radix's modal menus lock scrolling with an injected `<style>` element, which the policy blocks.

## Consequences

- The first paint is always in the chosen theme, with no script and no policy exception.
- The cookies aren't `HttpOnly`, since the page writes them. They hold only display preferences.
- A new accent needs a CSS block in `styles.css` and an entry in `ACCENTS`.
