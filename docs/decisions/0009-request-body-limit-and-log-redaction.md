# 0009. Cap request bodies at 1 MiB and log only stacks

How the body limit is enforced changed in [0011](0011-cloudflare-workers-with-neon-through-hyperdrive.md).

Decided in Phase 6, during the security review.

## Context

Two findings from the security review:

- The Node adapter accepts request bodies up to 1 GiB by default. `/login` and the webhook take bodies from anyone, before any session check, so a few large requests could exhaust memory.
- Errors were logged as whole objects. A Postgres error carries the failing row in its `detail` property ("Failing row contains ..."), so a constraint violation during a sync would write a transaction, with its description and amount, to the server log. Astro's own render-error logging prints only the stack, but code that catches and logs errors itself does not.

## Decision

- The adapter's `bodySizeLimit` is 1 MiB, the largest body any route needs. An oversized sign-in is refused with 400 before the password is checked; the e2e suite covers it.
- Code that logs a caught error prints `error.stack ?? error.message`, never the object.
- Error messages don't include data values. The amount conversion error says which currency was too large, not the amount.

## Consequences

- A legitimate request over 1 MiB fails. None exists today: the largest are Actions with a filter and Pluggy notifications of a few hundred bytes.
- Logs lose some debugging context. Reproducing a data error means looking at the stored payload in `transaction_payloads`, which stays server-side.
