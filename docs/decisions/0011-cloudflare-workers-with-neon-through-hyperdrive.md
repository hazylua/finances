# 0011. Run on Cloudflare Workers, with Postgres on Neon through Hyperdrive

Replaces [0002](0002-deploy-behind-a-reverse-proxy.md). Changes part of [0009](0009-request-body-limit-and-log-redaction.md).

## Context

Decision 0002 assumed a Node server of our own, behind Caddy or nginx, answering at the root of hazylua.dev. The domain is instead a gateway Worker on Cloudflare that forwards each `/<repository>/` path to that repository's own Worker, and every other project there deploys that way. Running a server only for this app means one more machine to patch, keep up and back up.

Cloudflare doesn't host Postgres. Its own database, D1, is SQLite: moving to it would mean rewriting the schema and every flow that runs inside a transaction, because D1 only runs statements in batches, without interactive transactions. Hyperdrive lets a Worker use a Postgres hosted elsewhere through the ordinary `pg` driver, pooling connections near the database.

## Decision

- The app is the Worker `hazylua-finances`, built with `@astrojs/cloudflare` and served under `base: "/finances"`. It has no route of its own; the gateway forwards `/finances/` to it.
- Postgres runs on Neon. The Worker reaches it through the Hyperdrive binding `HYPERDRIVE`; migrations, `db:seed` and `pluggy:connect` connect to Neon directly with `DATABASE_URL`.
- A Worker can't reuse a connection opened by another request, so middleware gives each request a client of its own (`withRequestDatabase`), and `database` resolves to the current request's client.
- The Cron Trigger replaces `POST /api/jobs/sync`, its `JOBS_TOKEN` and the crontab line. It runs every 30 minutes.
- Webhook processing runs after the response through `waitUntil`, in place of an in-process queue.
- Syncs used to take turns through that queue, which only works inside one process. Now each sync takes a transaction-scoped advisory lock on its connection before writing, and a sync whose provider data is older than a run that already committed returns `superseded` and writes nothing.
- Links, form actions and redirects go through `appUrl`, so the code keeps using paths such as `/transactions`.
- The 1 MiB body limit was the Node adapter's. The sign-in form now reads its body through `readBodyWithLimit`, like the webhook, and Actions keep Astro's own 1 MiB limit.

## Consequences

- No server to run. Deploys go through the same GitHub Actions path as the other projects.
- Neon's free plan suspends the database when idle, so the first request after a quiet spell waits for it to start, about a second. The 30-minute cron wakes it briefly, not often enough to keep it running.
- A Worker on the free plan gets 10 ms of CPU per request. Rendering pages and hashing a password take more, so the app needs the Workers Paid plan.
- The app shares the hazylua.dev origin with the other projects. Its cookie is scoped to `/finances`, but a script on any other page of the domain could still send requests that carry it. A subdomain would isolate it; the gateway's one-path-per-repository layout was kept instead.
- Two syncs of one connection can still fetch from Pluggy at the same time. Only their writes take turns, and the older one's data is dropped.
