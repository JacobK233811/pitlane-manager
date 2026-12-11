# Pitlane

The operating desk for independent car dealers: leads, inventory, auction buys
and the vendors who get lot work done, in one place.

Small dealers run their store from a phone and a notebook. A buyer texts at
9pm, the car needs tires before the weekend, the auction invoice has a floorplan
loan on it, and none of that lives in the same system. Pitlane puts those on one
desk: the conversations, the cars, the money and the people who do the work.

**Live demo:** <https://preview-ohvl--pitlane.amplify.app>

The demo has no sign-in. Each browser gets its own private workspace, seeded
with a sample dealership, so you can click through real data without touching
anyone else's. Settings can reset the sample data or clear it.

## What is in it

- **Inbox** — every text and email from buyers in one thread list, with replies
  sent from the page.
- **Leads** — buyers with their source (Facebook, Autotrader, walk-in), the
  vehicle they want and their trade-in.
- **Pipeline** — new lead, contacted, appointment set, showed, negotiation,
  sold, with the vehicle and trade value on each deal.
- **Inventory** — stock numbers, VINs, price, cost, mileage, days on the lot.
- **Auction buys** — cars bought at auction. Enter the hammer price, fees and
  down payment, then the loan terms (lender, rate, term, first payment). The
  page builds the amortization schedule: payment, interest, principal and
  balance for every month, with the balance left today.
- **Appointments** — test drives, deliveries, service visits and calls, grouped
  by day.
- **Automations** — speed-to-lead, reminders, no-show recovery, review
  requests and service reminders, with a visual step flow.
- **Reviews** — Google, Facebook and Yelp reputation, reply tools and review
  requests.
- **Marketplace** — independent vendors (tires and rims, headlight repair, body
  and detail, glass, dent removal, upholstery, mobile mechanic, keys) post the
  times they can take lot work. Dealers book a slot, move the job from request
  to complete, and rate it. Each vendor keeps a public satisfaction score.
- Plus the shared CRM basics: tasks, fleet accounts, notes, files and search.

## Architecture

```
browser
  └─ Astro page (SSR)            src/pages/[...slug].astro
       └─ React app              src/app/
  └─ /api/* route (SSR)          src/pages/api/[...path].ts
       └─ Hono app               src/worker/
            └─ D1-shaped API     src/worker/pg.ts
                 └─ PostgreSQL   AWS Amplify Gen 3 backend
```

- **One API, two runtimes.** The Hono app in `src/worker/` was written for a
  Worker with D1. It still runs there. For Amplify it runs inside an Astro
  server route, and `src/worker/pg.ts` gives it a D1-shaped surface over
  Postgres: `prepare`, `bind`, `first`, `all`, `run`, `batch`, with `?`
  placeholders translated to `$1..$n` and millisecond timestamp columns stored
  as `BIGINT`.
- **Credentials without a database URL.** `@aws-amplifygen3/db-js` asks the
  branch for short-lived Postgres credentials, so no password sits in an
  environment variable.
- **A private workspace per browser.** With no sign-in, the Astro page gives
  each visitor a random workspace id in an HMAC-signed, `httpOnly` cookie. The
  API route verifies the signature, drops any incoming `x-pitlane-ws` header and
  sets its own, so a caller cannot name someone else's workspace. The signing
  secret is an Amplify environment variable, not a value in the repo.
- **Schema is a migration.** `migrations/` holds the tables, generated from the
  list in `src/worker/db.ts` by `scripts/generate-migration.mjs` and applied by
  `aws amplifygen3 deploy`. `bun run check:schema` fails when the two differ, so
  a schema edit cannot ship without its migration. Row level security is on with
  no policies or grants, so the public Data API can read nothing; the app
  reaches the data through its own connection.
- **Sample data on first open.** The first request for a new workspace seeds
  the sample dealership, so the dashboard, pipeline, auction loans and vendor
  jobs all have something in them.

## Run it locally

```sh
bun install
bun run dev        # http://127.0.0.1:59160, Vite + Cloudflare with local D1 and R2
bun run typecheck
```

On localhost without a `FREEBUFF_CLIENT_ID`, the app signs you in as a local
development user, so everything works before auth is provisioned. A new
workspace is seeded with sample dealership data; Settings can restore or clear
it.

The Amplify build is separate, because it needs the managed Postgres backend:

```sh
bun run build:astro       # .amplify/ (static assets + compute bundle)
aws amplifygen3 deploy    # preview environment
```

On Windows that build can stop while the adapter copies dependencies, because it
reads from the drive root and hits `C:\\swapfile.sys`. The Linux build in
Amplify is the one that ships; run the same commands from Linux or WSL if you
need the bundle locally.

The SSR paths need `PITLANE_SECRET` (16 or more characters). There is no
default: without it the page fails with a clear message instead of signing
cookies with a value from the repo.

`amplify.jsonc` holds the app name, the build commands and the backend switch.
`amplify.local.json` and `.secrets/` are local-only and ignored by git.

## Cost to run

The demo runs on the Amplify free plan with one backend capacity unit and a
one-day backup window. The backend pauses after seven days without traffic and
resumes on the next request, so an idle demo costs nothing to keep. The sample
data is a few hundred rows; if the app outgrew the free tier, the next step is
one capacity unit, not a bigger server.

## Where things are

- `src/worker/` is the Hono API. `db.ts` owns the schema and the sample-data
  hooks, `seed.ts` the dealership sample, `auth.ts` the Freebuff integration
  and the demo workspace user, `pg.ts` the Postgres driver, `routes/*` the
  endpoints, with `dealer.ts` holding inbox, inventory, appointments,
  automations and reviews, `marketplace.ts` the vendor network and work orders,
  and `auctions.ts` the purchases and their loans.
- `src/app/` is the React app. `components/ui.tsx` holds the primitives
  (buttons, inputs, dialogs, drawer, menus, toasts); `pages/*` the screens;
  `lib/api.ts` the data hooks (TanStack Query).
- `src/pages/` is the Astro entry: one page for the app shell, one route for the
  API.
- `src/shared/` is the contract between the two, plus the workspace cookie
  signing.
- `src/styles.css` holds the design tokens. Everything rounded is a squircle
  via `corner-shape`; true circles use the `round` class.
- `scripts/generate-migration.mjs` turns the Worker schema into the Postgres
  migration, so the two cannot drift.

## Other hosts

The same code still deploys to Freebuff Sites with Sign in with Freebuff, D1
for data and R2 for files (`bun run build`, then `sites_deploy` with
`deploy.json`). That path keeps the original per-user scoping and file uploads;
the Amplify path trades sign-in for a private workspace per browser so the demo
opens with no account.

## Security notes

Every `/api/*` route needs a workspace. Requests without a valid signed cookie
get `401`, and every query is scoped by `owner_sub`. Mutations must be
same-origin. Files are addressed by database row, never by storage key, so one
workspace cannot read another's. Personalised responses are
`Cache-Control: private, no-store`.
