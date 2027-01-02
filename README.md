# Pitlane CRM

The operating desk for independent car dealers: leads, inventory, auction buys
and the vendors who get lot work done, in one place.

Small dealers run their store from a phone and a notebook. A buyer texts at
9pm, the car needs tires before the weekend, the auction invoice has a floorplan
loan on it, and none of that lives in the same system. Pitlane puts those on one
desk: the conversations, the cars, the money and the people who do the work.

**Live demo:** <https://preview-ohvl--pitlane.amplify.app>

Three ways in:

- **Admin** — the operator account. It creates and disables customer accounts,
  changes roles and resets the demo. Only an admin sees the Admin page.
- **Demo** — `demo@pitlane.app` / `demo1234`, or one click on the sign-in page.
  A shared workspace seeded with a sample dealership. Anyone with the link can
  open it, and an admin can reset the data.
- **Customer** — self-service sign-up. A new customer gets an empty workspace of
  their own and can load sample data from Settings.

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
  by day, with a public booking link that offers only real open times, books
  the buyer and the car, and leaves a task to confirm. A reminder is queued
  before each drive — 2, 24 or 48 hours ahead, or off — and lands in the buyer's
  thread when due.
- **Automations** — speed-to-lead, reminders, no-show recovery, review
  requests and service reminders, with a visual step flow.
- **AI receptionist (Jupiter)** — Jupiter is the agent on the website chat. It
  answers from your own facts, captures the lead, books the appointment request,
  hands the chat to a person and follows up when the visitor goes quiet. One
  embed script puts it on any site. A public missed call calculator at
  `/calculator` shows a dealer what the calls it does not answer cost, and
  sends the numbers back as a lead. See `docs/ghl-gap.md`.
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
- **Email and password login.** `POST /api/auth/setup` creates the first admin,
  `/login`, `/signup` and `/demo` create a session, and `/logout` removes it. A
  session is a random 32-byte token in an `httpOnly`, `SameSite=Lax` cookie; the
  database stores only its SHA-256 hash, so a database leak cannot be replayed.
  Passwords use PBKDF2-SHA-256 with 100,000 iterations and a per-user salt. The
  session names the workspace, so a caller can never ask for someone else's.
- **Roles.** `admin` sees the Admin page, `owner` is a customer workspace and
  `demo` is the shared test login. The admin routes check the role on the server,
  not just in the sidebar.
- **Schema is a migration.** `migrations/` holds the tables, generated from the
  list in `src/worker/db.ts` by `scripts/generate-migration.mjs` and applied by
  `aws amplifygen3 deploy`. `bun run check:schema` fails when the two differ, so
  a schema edit cannot ship without its migration. Row level security is on with
  no policies or grants, so the public Data API can read nothing; the app
  reaches the data through its own connection.
- **Sample data in the demo.** The demo workspace is seeded with the sample
  dealership, so the dashboard, pipeline, auction loans and vendor jobs all
  have something in them. A new customer starts empty and can load sample data
  from Settings.

## Run it locally

```sh
bun install
bun run dev        # http://127.0.0.1:5173, Vite + Cloudflare with local D1 and R2
bun run typecheck
```

On a new local database, open the site and use the setup form to create the
first admin. The demo login is seeded with sample dealership data; a new
customer starts empty. Settings can restore or clear the sample data.

The Amplify build is separate, because it needs the managed Postgres backend:

```sh
bun run build:astro       # .amplify/ (static assets + compute bundle)
aws amplifygen3 deploy    # preview environment
```

On Windows that build can stop while the adapter copies dependencies, because it
reads from the drive root and hits `C:\\swapfile.sys`. The Linux build in
Amplify is the one that ships; run the same commands from Linux or WSL if you
need the bundle locally.

The first request to a fresh database creates the demo login. Open
<http://127.0.0.1:5173> and the setup form creates the first admin, because the
host is localhost. On a public host the setup form needs `PITLANE_SETUP_TOKEN`.

| Variable | What it does |
| --- | --- |
| `PITLANE_ADMIN_EMAIL`, `PITLANE_ADMIN_PASSWORD` | Creates the first admin without the setup form. |
| `PITLANE_SETUP_TOKEN` | The value the setup form must show on a public host. |
| `PITLANE_SIGNUPS=closed` | Stops new customer sign-ups. |
| `DEMO_LOGIN=off` | Removes the demo login. |
| `AUTH_MODE=freebuff` | Switches to Sign in with Freebuff on Freebuff Sites. |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | Jupiter's model. Any OpenAI-compatible endpoint. Without a key it answers from the knowledge base. |

Keep the login in front of every host. `/api/*` answers `401` without a session,
and every query is scoped by the session's user id. Two routes are public by
design: the website widget (`/api/widget/*`, keyed) and the booking page
(`/api/public/booking/*`, keyed by a random token). Both write only inside the
workspace that the key names.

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
  hooks, `seed.ts` the dealership sample, `auth.ts` the sessions, roles and
  first-run setup, `pg.ts` the Postgres driver, `routes/*` the endpoints, with
  `auth.ts` and `admin.ts` holding login and the operator console, `dealer.ts`
  the inbox, inventory, appointments, automations and reviews, `booking.ts` the
  public booking page, `marketplace.ts` the vendor network and work orders, and
  `auctions.ts` the purchases and loans.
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
`deploy.json`). That path keeps per-user scoping and file uploads.

## Host it yourself

1. Deploy the Amplify path (`bun run build:astro`, then `aws amplifygen3 deploy`),
   or build for Freebuff Sites. Both give you a Postgres or D1 database and the
   same login.
2. Set `PITLANE_SETUP_TOKEN` to a long random value, then open the site. The setup
   form creates the admin account. Alternatively set `PITLANE_ADMIN_EMAIL` and
   `PITLANE_ADMIN_PASSWORD` before the first request.
3. Sign in as the admin and open **Admin**. Create customer accounts, or leave
   sign-ups open and share the sign-in page.
4. Give the demo link to anyone who should see the product: the demo login is on
   the sign-in page and needs no setup.

Nothing on the site is public without a key or a session: the Astro page only
ships the app shell, and every read and write goes through `/api/*`, which
checks the session cookie. The only keyed exceptions are the website widget and
the booking page, and each reaches one workspace only.

## Security notes

Every `/api/*` route needs a session, except `/api/auth/*`, the keyed widget at
`/api/widget/*` and the keyed booking page at `/api/public/booking/*`. Requests
without one get `401`, and every query is scoped by the session's user id or the
key. Mutations must be
same-origin, and the auth forms check the browser's `Origin` too, so another
site cannot create a session for you.

- Passwords are PBKDF2-SHA-256 with 100,000 iterations and a 16-byte salt. The
  plain password is never stored or logged.
- Session tokens are 32 random bytes. The database keeps only their SHA-256
  hash, so a copy of the database cannot be used to sign in.
- Eight wrong passwords for one email and address in ten minutes are refused
  with `429`.
- A disabled account is refused even with a valid session, and a password reset
  deletes every session for that user.
- Only `role = admin` reaches `/api/admin/*`; the page hides the link, but the
  check is on the server.
- The last admin cannot be deleted, disabled or demoted.
- Files are addressed by database row, never by storage key, so one workspace
  cannot read another's. Personalised responses are
  `Cache-Control: private, no-store`.

The demo login is shared by design. Anyone with the link can change its data,
and an admin can restore it with one button.

## License

Copyright (C) 2026 Jacob Kasner.

Pitlane CRM is dual-licensed. It is free under the
[GNU AGPL, version 3](LICENSE) (AGPL-3.0-only). Commercial terms, for use without
the AGPL's obligations, are available from Automa Corp: see
[COMMERCIAL.md](COMMERCIAL.md).
