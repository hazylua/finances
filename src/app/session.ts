import type { AstroCookies } from "astro";
import { AUTH_PASSWORD_HASH } from "astro:env/server";

import { isPasswordHash } from "../auth";
import { appUrl } from "../shared/app-url";

if (!isPasswordHash(AUTH_PASSWORD_HASH)) {
  throw new Error(
    "AUTH_PASSWORD_HASH must be a hash from `pnpm auth:hash-password`, not the password itself.",
  );
}

export const passwordHash = AUTH_PASSWORD_HASH;

/**
 * `__Secure-` makes browsers refuse the cookie unless it is Secure. `__Host-` would also stop
 * other sites under the domain from setting or shadowing it, but it requires Path=/, and the
 * app shares hazylua.dev with the other projects' pages: the cookie is scoped to the app's path
 * instead, so their requests don't carry it. Browsers treat http://localhost as secure, so it
 * also works in development.
 */
export const SESSION_COOKIE = "__Secure-session";

const COOKIE_PATH = appUrl("/").replace(/(.)\/$/, "$1");

export function setSessionCookie(cookies: AstroCookies, token: string, expiresAt: Date): void {
  cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: COOKIE_PATH,
    expires: expiresAt,
  });
}

export function clearSessionCookie(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: COOKIE_PATH,
  });
}
