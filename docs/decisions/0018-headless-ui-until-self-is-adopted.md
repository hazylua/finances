# 0018. Go back to a headless UI and adopt Self when it's ready

Partly replaced by [0020](0020-tailwind-with-preflight-for-a-plain-layout.md), and completed by [0022](0022-self-web-as-the-apps-only-styling.md): SELF is adopted through SELF Web.

Replaces [0015](0015-shadcn-ui-as-the-base-for-the-apps-components.md) and [0016](0016-theme-in-cookies-rendered-by-the-server.md).

## Context

0014 and then 0015 gave the app a third-party component kit (Starwind UI, then shadcn/ui on Tailwind and Radix) so it looked finished before Self, hazylua's design system, could style it. Each kit brought its own look, props and theme machinery (0016), and growing the app's design system from one of them would compete with Self instead of using it. Self keeps changing release by release, and the app should follow those releases, not a kit's.

## Decision

- `src/ui/`, `components.json`, the theme cookies, the top bar, the Geist font and the kit's dependencies (`radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`, `lucide-react`) are removed.
- Components and pages are back to semantic, unstyled HTML, as they were before 0014. Features added since then stay: the recurring payments report keeps its page and navigation link, and line charts keep their last month label inside the plot.
- Tailwind stays wired in with utilities only, no Preflight and no theme, and `e2e/home.spec.ts` again fails if a global reset loads.
- Self comes in as the app's only styling, following the designs repository's `AGENTS.md`: implement its tokens and components here, record the version followed in `DESIGN_SYSTEM_VERSION`, and apply each release's changelog from there.

## Consequences

- The app looks like a plain HTML page until Self is adopted.
- There is no light/dark switch or accent picker. Self defines modes and density in its tokens; they come back with it.
- The work from 0014 to 0016 is in the history if a piece of it is worth reusing.
