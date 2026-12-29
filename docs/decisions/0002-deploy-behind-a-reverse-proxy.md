# 0002. Run on localhost behind an HTTPS reverse proxy

Replaced by [0011](0011-cloudflare-workers-with-neon-through-hyperdrive.md).

Decided in Phase 6.

## Context

The built app is a Node server (`node dist/server/entry.mjs`) that speaks plain HTTP. hazylua.dev needs HTTPS, and Pluggy only delivers webhooks to an HTTPS URL. Behind a proxy the server sees the proxy's address and host, not the visitor's, yet two things depend on those: sign-in throttling uses the client address, and Astro's origin check on form posts compares the `Origin` header with the request's host and protocol.

## Decision

- The Node server listens on 127.0.0.1 (`HOST=127.0.0.1`), and a reverse proxy on the same machine terminates HTTPS and forwards to it.
- The public origin is fixed at build time: `SITE_URL=https://hazylua.dev pnpm build`. Astro then trusts `X-Forwarded-Proto` and `X-Forwarded-Host` when they name that host over HTTPS (`security.allowedDomains`), and `X-Forwarded-For` only on requests whose host passed that check. For any other host it ignores all three and builds the request URL as `localhost`.
- The proxy must overwrite `X-Forwarded-For` with the address it saw, not append to what the client sent. Astro reads the first entry, so an appending proxy lets a client choose its own address and skip throttling. Caddy's `reverse_proxy` does this by default; nginx needs `proxy_set_header X-Forwarded-For $remote_addr;`. The proxy also passes `Host` (or `X-Forwarded-Host`) and `X-Forwarded-Proto`.
- The scheduled job calls `http://localhost:4321/api/jobs/sync` directly, so its token never crosses the network.

## Consequences

- Changing the domain needs a rebuild, since `SITE_URL` is read at build time.
- A build without `SITE_URL` works on localhost but rejects form posts that arrive through a proxy, because the origin no longer matches. This fails closed.
- Exposing the Node port directly, without the proxy, would let a client send `Host: hazylua.dev` with its own `X-Forwarded-For`. Binding to 127.0.0.1 prevents that.
