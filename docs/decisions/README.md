# Decision records

Each file records one architectural decision: what forced it, what was chosen, and what that costs. They are written for whoever changes this code next, including the owner a year from now.

A record is not edited once its decision changes. Write a new one that says which record it replaces, and add a line at the top of the old one pointing to it.

| Record                                                               | Decision                                                                                   |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [0001](0001-single-user-password-sign-in.md)                         | One password and server-side sessions, no accounts or OAuth                                |
| [0002](0002-deploy-behind-a-reverse-proxy.md)                        | Run the Node server on localhost behind an HTTPS reverse proxy (replaced by 0011)          |
| [0003](0003-reports-computed-in-memory.md)                           | Load and classify every transaction per request, then compute in memory                    |
| [0004](0004-server-side-paging-no-virtualization.md)                 | Page the transaction list on the server instead of virtualizing it                         |
| [0005](0005-report-state-in-the-url.md)                              | Keep report options in the URL and store saved reports as query strings                    |
| [0006](0006-balance-history-from-current-balances.md)                | Rebuild past balances backwards from today's                                               |
| [0007](0007-no-encryption-for-pluggy-item-ids.md)                    | Store Pluggy item ids in plain text (replaced by 0019)                                     |
| [0008](0008-webhook-verification-in-the-pluggy-bucket.md)            | Verify webhook signatures in the pluggy bucket (replaced by 0019)                          |
| [0009](0009-request-body-limit-and-log-redaction.md)                 | Cap request bodies at 1 MiB and log only stacks                                            |
| [0010](0010-provider-amount-rounding.md)                             | Convert provider amounts from their shortest decimal text                                  |
| [0011](0011-cloudflare-workers-with-neon-through-hyperdrive.md)      | Run on Cloudflare Workers, with Postgres on Neon through Hyperdrive                        |
| [0012](0012-pbkdf2-password-hash-and-path-scoped-cookie.md)          | Hash the password with PBKDF2 (replaced by 0013) and scope the cookie to /finances         |
| [0013](0013-scrypt-password-hash-within-workers-limits.md)           | Hash the password with scrypt at a cost Workers accept                                     |
| [0014](0014-starwind-ui-behind-a-local-ui-folder.md)                 | Use Starwind UI behind a local ui/ folder until Self is ready (replaced by 0015)           |
| [0015](0015-shadcn-ui-as-the-base-for-the-apps-components.md)        | Use shadcn/ui as the base for the app's own components (replaced by 0018)                  |
| [0016](0016-theme-in-cookies-rendered-by-the-server.md)              | Keep the theme in cookies and render it on the server (replaced by 0018)                   |
| [0017](0017-recurring-payments-detected-from-history.md)             | Detect recurring payments from transaction history instead of storing them                 |
| [0018](0018-headless-ui-until-self-is-adopted.md)                    | Go back to a headless UI and adopt Self when it's ready (partly replaced by 0020)          |
| [0019](0019-remove-the-pluggy-provider.md)                           | Remove the Pluggy provider                                                                 |
| [0020](0020-tailwind-with-preflight-for-a-plain-layout.md)           | Use Tailwind v4 with Preflight and its default theme for a plain layout (replaced by 0022) |
| [0021](0021-organizze-provider-with-settings-in-the-database.md)     | Read bank data from Organizze, with provider settings in the database                      |
| [0022](0022-self-web-as-the-apps-only-styling.md)                    | Style the app with SELF Web, vendored at a recorded release                                |
| [0023](0023-read-all-of-organizze-through-provider-neutral-hints.md) | Read all of Organizze through provider-neutral hints                                       |
| [0024](0024-self-28-screens-refunds-and-usual-payments.md)           | Follow SELF 28.0.0 screens; mark refunds and list usually-by-now payments                  |
| [0025](0025-match-the-review-canvas.md)                              | Match the review canvas: dates in words, a mode cookie, diverging cash flow                |
| [0026](0026-self-29-tables.md)                                       | Draw every table with SELF 29's table suite                                                |
