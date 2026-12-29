# 0001. One password and server-side sessions

The password hash and the cookie changed in [0012](0012-pbkdf2-password-hash-and-path-scoped-cookie.md).

Decided in Phase 6.

## Context

The app is a personal tool, hosted at hazylua.dev for one person. Until Phase 6 it had no sign-in and had to stay on localhost. Hosting it publicly means every page and Action needs to know the visitor is the owner. There is no second user to plan for.

## Decision

- One password, configured as a scrypt hash in `AUTH_PASSWORD_HASH` (N = 2^17, r = 8, p = 1, 16-byte salt). `pnpm auth:hash-password` prompts for the password, so it never appears in shell history, and refuses anything under 15 characters. The app fails to load if the variable holds something that isn't a hash, which catches pasting the password itself.
- Sessions live in Postgres. The cookie `__Host-session` carries 256 random bits; the table stores only their SHA-256 digest, so a leaked row can't be replayed. The cookie is `HttpOnly`, `Secure` and `SameSite=Strict`.
- A session lasts 14 days from its last extension. It is extended only after half its lifetime has passed, so most requests don't write, and a session left unused for 7 to 14 days ends.
- Failed sign-ins are throttled: 5 per address in 15 minutes, and 30 overall in an hour.
- Middleware checks the session on every request except `/login`, `/logout`, the Pluggy webhook and the jobs endpoint; the last two check their own credentials. Without a session, page requests redirect to `/login` and come back afterwards, Actions get a 401 the islands recognize, and anything else gets a bare 401.
- Astro sends a Content-Security-Policy with script hashes and checks the origin of form posts. Middleware adds `X-Frame-Options: DENY`, HSTS, `Referrer-Policy: no-referrer` and `Cache-Control: no-store` on everything behind the session.

## Why not something else

- OAuth or a hosted identity provider adds a third party and a network dependency to reach one's own data, for a single user who already holds a password manager.
- Passkeys alone would lock the owner out when the one registered device is gone, and a recovery path brings a password back anyway. They can be added on top later.
- Signed stateless tokens (JWT) can't be revoked without a server-side list, which is what the sessions table already is.

## Consequences

- There is no password reset. Changing the password means generating a new hash and restarting the server; existing sessions stay valid until they expire or `/logout` is used on them. Deleting the rows in `sessions` signs every browser out.
- The overall limit means an attack spread across many addresses also locks the owner out, for up to an hour.
- `SameSite=Strict` means following a link to the app from another site shows the sign-in page once, even when signed in.
- Throttling depends on the client address being right, which needs the proxy setup in [0002](0002-deploy-behind-a-reverse-proxy.md).
