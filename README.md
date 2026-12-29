# Finances

Personal finance analytics. Consolidates bank data, through Organizze today, into a provider-independent domain model, with an Astro + React interface. It runs as a Cloudflare Worker at `hazylua.dev/finances/`, with Postgres on Neon reached through Hyperdrive.

Decisions about the architecture and the stack, and what they cost, are in [`docs/decisions/`](docs/decisions/README.md). The code follows the [hazylua agent guidelines](https://hazylua.dev/agents/).

## Setup

Requires Node 22.23.4+, pnpm 10 and PostgreSQL. `pnpm dev` runs the app in workerd, the Workers runtime, at <http://localhost:4321/finances/>; its Hyperdrive binding connects straight to the database in `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`.

```sh
pnpm install
cp .env.example .env
pnpm auth:hash-password  # paste the output into AUTH_PASSWORD_HASH in .env
docker compose up -d   # or point the URLs in .env at an existing Postgres
pnpm db:migrate
pnpm db:seed           # optional: made-up data from two made-up banks
pnpm dev
```

Tests use two more databases, `finances_test` (Vitest integration tests) and `finances_e2e` (Playwright). Both are rebuilt from the migrations on every run, so never point them at data you want to keep. `docker compose` creates them the first time its volume is initialized; on an existing Postgres, create them yourself:

```sh
createdb finances_test && createdb finances_e2e
```

## Signing in

The app has one user and one password. `pnpm auth:hash-password` asks for the password (at least 15 characters) without echoing it and prints a scrypt hash; put that in `AUTH_PASSWORD_HASH` (in production, `wrangler secret put AUTH_PASSWORD_HASH -c tools/cloudflare/wrangler.jsonc`). The password itself is never stored. To change it, generate a new hash and replace the secret.

Run `pnpm auth:hash-check` to check a password against `AUTH_PASSWORD_HASH` from the environment or `.env`. It reads the password without echoing it (or from standard input when piped) and exits with an error if the password does not match or the hash is invalid.

Every page, Action and endpoint needs a session, except `/login` and `/logout`. Using the app keeps a session going; one left unused for 7 to 14 days (it is extended at most once a week) ends, and so does **Sign out**. Five wrong passwords from one address within 15 minutes, or 30 from anywhere within an hour, block further attempts until the window passes. Deleting the rows in the `sessions` table signs every browser out. The reasoning is in [decision 0001](docs/decisions/0001-single-user-password-sign-in.md).

## Bank data

Data comes in through a banking provider: anything that implements the `BankingProvider` contract in `src/sync/`. There are two:

- **Organizze** (`src/organizze/`) reads the accounts, credit cards and transactions of an [Organizze](https://www.organizze.com.br) account through its [REST API v2](https://developers.organizze.com.br/), which needs an active Organizze license. Turn it on under **Settings → Connections** with the account's email and an API key (Organizze: Configurações → Chaves de API; read-only is enough). The first sync reads 24 months; later ones re-read the last 90 days, and a stored transaction missing from that window is removed. Account balances are summed from each account's paid transactions, since the API has no balance endpoint, and card balances are what the open invoice owes. Organizze's categories are imported onto new transactions when none of your categorization rules matches, and its transfers and card bill payments count as transfers. The app never writes to Organizze. Decisions 0021 and 0023 have the details.
- **Sample data** (`src/fake-provider/`) serves fixed data for development and tests (`pnpm db:seed`).

Settings are stored in `provider_settings`. The API key is sealed with AES-GCM under `SETTINGS_ENCRYPTION_KEY`, a Worker secret, before it reaches the database, and never goes back to the browser. Without that secret the settings page can't save a key.

### Keeping data current

The Cron Trigger runs every 15 minutes: the Worker's `scheduled` handler (`src/worker.ts`) syncs every connection whose provider's interval (set on the settings page, 6 hours when a provider has no settings) has passed, skips providers turned off, and retries failed syncs after the provider's retry time or 30 minutes. **Sync now** at the foot of the sidebar, or beside a connection in Settings, syncs every connection of the chosen provider at once. Locally, `curl "http://localhost:4321/cdn-cgi/local/scheduled"` fires it.

Syncs of one connection take turns: each holds a Postgres advisory lock while it writes, and one whose data is older than a run that already committed writes nothing. The provider's original record of each transaction is kept in `transaction_payloads`, server-side only.

## Deploying

The Worker is `hazylua-finances`, configured in `tools/cloudflare/wrangler.jsonc`. It has no route of its own: the hazylua.dev gateway forwards `/finances/` to it through a service binding. [Decision 0011](docs/decisions/0011-cloudflare-workers-with-neon-through-hyperdrive.md) explains the setup.

One-time setup:

1. Create a Neon project and copy its direct (non-pooled) connection string.
2. Create the Hyperdrive config and put its id in `tools/cloudflare/wrangler.jsonc`:

   ```sh
   npx wrangler hyperdrive create finances --connection-string="<Neon connection string>"
   ```

3. Set the Worker's secrets: `AUTH_PASSWORD_HASH`, and `SETTINGS_ENCRYPTION_KEY` (32 random bytes in base64, from `openssl rand -base64 32`). Changing the encryption key later makes saved API keys unreadable; enter them again on the settings page.

   ```sh
   npx wrangler secret put AUTH_PASSWORD_HASH -c tools/cloudflare/wrangler.jsonc
   openssl rand -base64 32 | npx wrangler secret put SETTINGS_ENCRYPTION_KEY -c tools/cloudflare/wrangler.jsonc
   ```

4. Add the repository secrets the Deploy workflow uses: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `DATABASE_URL` (the Neon connection string, for migrations).
5. After the first deploy, add `"finances": "hazylua-finances"` to the gateway's `routes.json`.

From then on, every push to `main` applies pending migrations, builds and deploys (`.github/workflows/deploy.yml`).

The app shares the hazylua.dev origin with the other projects' pages. The session cookie is scoped to `/finances`, but a script running on any other page of the domain could still send requests to the app with it. Keep that in mind before publishing pages that run third-party code.

### Backups

Neon can restore the database to an earlier point within its restore window, which depends on the plan. For copies that outlive that window, dump the database and encrypt the dump, since it holds every transaction. With [age](https://age-encryption.org), the machine making backups only needs the public key, so someone who takes it over can't read older backups:

```sh
pg_dump --format=custom "$DATABASE_URL" | age -r <your age public key> > finances-$(date +%F).dump.age
```

Restore on a machine that holds the private key:

```sh
age -d -i key.txt finances-2026-12-03.dump.age | pg_restore --clean --if-exists --dbname "$DATABASE_URL"
```

`gpg --encrypt --recipient <key id>` works the same way in place of `age`.

## Pages

Paths below are relative to `/finances`.

- `/` is the dashboard: net position, this month's income, expenses and net so far, this month's spending by category against the same days of last month, month-end balances over the last 12 months, saved reports, and accounts grouped by institution.
- `/transactions` lists transactions with filters, sorting, paging and an inline category picker. A new category can be added below the table. Sorting and paging happen on the server, so the browser gets one page at a time.
- `/reports` shows income, expenses and net, a monthly cash flow chart, and expense and income totals by category. Each category total links to its transactions under the same filter.
- `/reports/custom` splits one measure by one grouping, optionally against an earlier period, as a chart and a table. Groupings past the 20 largest fold into one row. A report can be saved under a name; saved reports are listed here and on the dashboard. A saved report keeps its dates, so one saved for November still shows November in December.

`/transactions`, `/reports` and `/reports/custom` keep their filters in the query string, so a reload, a shared link or Back shows the same view. A list parameter repeats (`kind=income&kind=expense`) and matches any of its values. A parameter the server can't read is left out, and the page says which.

| Parameter     | Filters by                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `from`, `to`  | Transaction date, inclusive, as `2026-11-30`                                                      |
| `account`     | Account id. Combined with `institution` by OR: either one including a transaction is enough       |
| `institution` | Institution id                                                                                    |
| `category`    | Category id, or `none` for uncategorized transactions                                             |
| `kind`        | `income`, `expense` or `transfer`                                                                 |
| `q`           | Text in the description or counterparty, ignoring case and accents                                |
| `min`, `max`  | Inclusive bounds on the amount's absolute value, in major units: `50` or `50,00` matches R$ 50,00 |

`/reports/custom` takes three more:

| Parameter | Picks                                                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `measure` | `expenses` (the default), `income` or `net`                                                                                                                                                            |
| `group`   | `category` (the default), `account`, `institution`, `merchant` or `month`                                                                                                                              |
| `compare` | `previous-period` or `previous-year`. Needs both `from` and `to`. A range starting on the 1st compares with the same number of calendar months before it; any other range with the same number of days |

Text is in English, in [`src/shared/locales/en.json`](src/shared/locales/en.json): one file, with keys grouped by the bucket that owns them. Components and actions look it up with `t()` from `src/shared/i18n.ts`, and `pnpm check` fails on a key that isn't in the file. Money and dates use Brazilian formats (`R$ 1.234,56`, `30/11/2026`), and the date presets count from today in Brasília time.

## Scripts

| Script                            | What it does                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm dev`                        | Astro dev server                                                                            |
| `pnpm build`                      | Production build: the Worker in `dist/server/`, assets in `dist/client/`                    |
| `pnpm cf:types`                   | Regenerates `worker-configuration.d.ts` after a change to `tools/cloudflare/wrangler.jsonc` |
| `pnpm check`                      | Astro and TypeScript diagnostics                                                            |
| `pnpm lint`                       | Oxlint, then dependency-cruiser bucket and client-import rules                              |
| `pnpm format` / `format:check`    | Oxfmt                                                                                       |
| `pnpm test`                       | Vitest unit and integration tests (integration needs Postgres)                              |
| `pnpm test:unit`                  | Unit tests only, no database                                                                |
| `pnpm test:e2e`                   | Playwright, against the built Worker in workerd and a seeded database                       |
| `pnpm db:generate` / `db:migrate` | Drizzle Kit migrations from `src/*/tables.ts` into `drizzle/`                               |
| `pnpm db:seed`                    | Syncs the fake provider's sample connections into `DATABASE_URL`                            |
| `pnpm auth:hash-password`         | Prints the `AUTH_PASSWORD_HASH` for a password it asks for                                  |
| `pnpm auth:hash-check`            | Checks a password against `AUTH_PASSWORD_HASH`                                              |
| `pnpm verify`                     | check, lint, format check and all Vitest tests: run before committing                       |

## Layout

Code is grouped by domain. Each folder under `src/` is a bucket (`transactions/`, `transfers/`, ...) holding its types, pure rules, flows, Drizzle tables and store, Astro Actions and React components, with `index.ts` as its public surface. `pages/`, `actions/` and `middleware.ts` are Astro entry points, `worker.ts` is the Worker's entry (Astro's handler plus the Cron Trigger), `app/` wires buckets together, and `shared/` holds code with no domain knowledge. `.dependency-cruiser.cjs` enforces the import rules.

Inside a bucket, `store.ts` holds the Drizzle queries and takes the database or a transaction as its first argument, and `flows.ts` opens the transactions. `sync/` owns the `BankingProvider` contract, `syncConnection` and `syncDueConnections`; `fake-provider/` implements the contract from fixed sample data, and `organizze/` over the Organizze API, with its settings form. `settings/` stores each provider's settings, and `app/providers.ts` builds the providers from them. Organizze's API shapes stay inside `organizze/`: its tests drive the real client against a stubbed `fetch`, so they need no network or credentials. Each bucket's `actions.ts` defines its Astro Actions as a factory that takes its dependencies, and `src/actions/index.ts` is the only file that imports them. Bucket indexes leave actions out because Drizzle Kit and Vitest load the indexes and can't resolve `astro:actions`.

React components live in the bucket whose data they show. Generic ones (date range picker, checkbox group, URL state) go in `shared/`, and the D3 chart primitives in `charts/`; D3 only computes scales, and React draws every mark and axis. Browser code imports a bucket through `ui.ts` (components, pure rules and types) and `queries.ts` (TanStack Query options and action calls), never through `index.ts`, which reaches the database. A second dependency-cruiser pass (`.dependency-cruiser.client.cjs`) fails if a `.tsx` file, `charts/`, `ui.ts` or `queries.ts` can reach a bucket's store, flows, tables or actions, `organizze/`, Drizzle or `pg`. The page islands that combine buckets live in `app/`.

## Styling

SELF, hazylua's design system, is the only styling (decision 0022), through SELF Web, its HTML implementation. `vendor/self-web/` is a copy of SELF Web's stylesheets, fonts and wordmark at the release in `DESIGN_SYSTEM_VERSION`; never edit it. `src/shared/self.tsx` writes SELF Web's markup for the components the app uses, and Astro pages use the same components without hydrating. Layout uses SELF Web's classes (`stack`, `row`, `grid cols-N`, `gap-N`). `src/app/frame.css` draws SELF's workbench frame and `src/app/charts.css` paints the charts, both from SELF's tokens only, because SELF Web doesn't draw them yet.

To take a new SELF release, check out its tag in a designs checkout and copy it in:

```sh
git -C ../designs checkout v27.0.0
scripts/update-self-web.sh ../designs
```

Then read SELF's `CHANGELOG.md` from the old version on, apply what changed to `src/shared/self.tsx`, and commit the copy, the adapter and `DESIGN_SYSTEM_VERSION` together.

## License

Anyone may use, change and share this for free for noncommercial purposes. Selling it or using it commercially is not allowed.

The code and documentation are under the [PolyForm Noncommercial License 1.0.0](LICENSE). These terms cover every version of the repository, including commits made before the license file was added.

For commercial use, ask for a separate license at [hazylua@proton.me](mailto:hazylua@proton.me).
