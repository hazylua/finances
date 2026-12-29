import type { AstroCookies } from "astro";

export const MODES = ["light", "dark", "system"] as const;
export type Mode = (typeof MODES)[number];

export const MODE_COOKIE = "mode";

export function modeFrom(cookies: AstroCookies): Mode {
  const value = cookies.get(MODE_COOKIE)?.value;
  return MODES.find((mode) => mode === value) ?? "system";
}

export function setModeCookie(cookies: AstroCookies, mode: Mode, path: string): void {
  if (mode === "system") {
    cookies.delete(MODE_COOKIE, { path });
    return;
  }
  cookies.set(MODE_COOKIE, mode, {
    path,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: true,
    httpOnly: true,
  });
}
