# 0012. Hash the password with PBKDF2 and scope the session cookie to /finances

Changes part of [0001](0001-single-user-password-sign-in.md). The password hash part was replaced by [0013](0013-scrypt-password-hash-within-workers-limits.md).

## Context

Decision 0011 moved the app onto Cloudflare Workers under `hazylua.dev/finances/`. Two choices in 0001 don't survive that:

- scrypt at OWASP's cost (N = 2^17, r = 8) needs 128 MiB per hash, the whole memory a Worker gets. Workers don't offer Argon2.
- The cookie `__Host-session` must have `Path=/`, so every project on the domain would receive it.

## Decision

- `AUTH_PASSWORD_HASH` is PBKDF2-HMAC-SHA256 at 600,000 iterations (OWASP's figure), as `pbkdf2-sha256:<iterations>:<salt>:<key>`. Hashes with fewer iterations, or in the old scrypt format, are refused.
- The cookie is `__Secure-session` with `Path=/finances`, still `HttpOnly`, `Secure` and `SameSite=Strict`.

## Consequences

- PBKDF2 is cheaper to attack with GPUs than scrypt at the same time cost. The 15-character minimum and sign-in throttling carry most of the protection.
- An existing scrypt hash stops working; generate a new one with `pnpm auth:hash-password`.
- `__Secure-` doesn't stop another page on the domain from setting a cookie of the same name. All the domain's pages are the owner's own.
