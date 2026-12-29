# 0013. Hash the password with scrypt at a cost Workers accept

Replaces the password hash part of [0012](0012-pbkdf2-password-hash-and-path-scoped-cookie.md). The cookie part of 0012 stands.

## Context

0012 chose PBKDF2-HMAC-SHA256 at 600,000 iterations. Deployed Workers refuse PBKDF2 above 100,000 iterations (`NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported`), so every sign-in failed. Local `wrangler dev` doesn't enforce that limit, which is why the end-to-end tests passed.

Workers also cap scrypt: N × r × p may not exceed 2^20. A Worker has 128 MiB of memory in all.

## Decision

- `AUTH_PASSWORD_HASH` is scrypt at N = 2^15, r = 8, p = 3, as `scrypt:<log2 N>:<r>:<p>:<salt>:<key>`. This is one of OWASP's equivalent scrypt settings: 32 MiB per hash, N × r × p = 786,432.
- A hash is refused at startup if its work (N × r × p) is below that, above Workers' 2^20, or needs more than 64 MiB, so a bad hash fails when the Worker starts instead of on every sign-in.

## Consequences

- PBKDF2 at the 100,000 Workers allow would be a sixth of OWASP's figure. scrypt at this cost also makes GPU guessing more expensive than any PBKDF2 setting would.
- The PBKDF2 hash from 0012 stops working. Generate a new one with `pnpm auth:hash-password` and replace the secret.
- Local runs don't enforce Workers' crypto limits. The bounds in `src/auth/password.ts` mirror them, with workerd's defaults as the source: 100,000 PBKDF2 iterations and N × r × p ≤ 2^20.
