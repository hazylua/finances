import { defineMiddleware, sequence } from "astro:middleware";

import { database, withRequestDatabase } from "./app/database";
import { clearSessionCookie, SESSION_COOKIE, setSessionCookie } from "./app/session";
import { authenticate } from "./auth";
import { appPathOf, appUrl } from "./shared/app-url";
import { t } from "./shared/i18n";

const PUBLIC_PATHS = new Set(["/login", "/logout"]);

function appPath(url: URL): string {
  const path = appPathOf(url.pathname) ?? url.pathname;
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

const requestDatabase = defineMiddleware((_context, next) => withRequestDatabase(next));

const requireSession = defineMiddleware(async (context, next) => {
  const path = appPath(context.url);
  if (PUBLIC_PATHS.has(path)) {
    return next();
  }

  const token = context.cookies.get(SESSION_COOKIE)?.value;
  const session = token === undefined ? undefined : await authenticate(database, token, new Date());
  if (token !== undefined && session !== undefined) {
    setSessionCookie(context.cookies, token, session.expiresAt);
    return next();
  }

  if (token !== undefined) {
    clearSessionCookie(context.cookies);
  }
  if (path.startsWith("/_actions/")) {
    return Response.json(
      {
        type: "AstroActionError",
        code: "UNAUTHORIZED",
        status: 401,
        message: t("auth.sessionEnded"),
      },
      { status: 401 },
    );
  }
  if (context.request.method === "GET" || context.request.method === "HEAD") {
    const returnTo = `${path}${context.url.search}`;
    const query = returnTo === "/" ? "" : `?${new URLSearchParams({ next: returnTo }).toString()}`;
    return context.redirect(appUrl(`/login${query}`), 303);
  }
  return new Response(null, { status: 401 });
});

const securityHeaders = defineMiddleware(async (context, next) => {
  const response = await next();
  const headers = response.headers;
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  // Browsers ignore this over plain HTTP: https://www.rfc-editor.org/rfc/rfc6797#section-8.1
  headers.set("Strict-Transport-Security", "max-age=63072000");
  if (!PUBLIC_PATHS.has(appPath(context.url))) {
    headers.set("Cache-Control", "no-store");
  }
  return response;
});

export const onRequest = sequence(securityHeaders, requestDatabase, requireSession);
