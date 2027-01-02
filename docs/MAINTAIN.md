# Keeping Pitlane CRM running

This is the working guide for one person who maintains Pitlane. It assumes
Windows, Git Bash, and Bun. It does not assume a second engineer.

Read `docs/SPEC.md` for what the product does. Read this file for what to type
when something breaks. Last reviewed: 13 December 2026.

## 1. Start it on this machine

Open Git Bash in the project folder.

```sh
bun install                 # once, or after package.json changes
bun run dev -- --host 127.0.0.1 --port 5180
```

- The default port in `vite.config.ts` is 5173. Port 5180 is used for the demo
  recordings, so the scripts and the README agree.
- The first start on this Windows machine can take about 45 seconds. Wait for
  a line like `VITE v8.3.4 ready` and the local URL. Do not assume the server
  failed because nothing appears for 20 seconds.
- If the port is busy, Vite picks the next free port (`strictPort: false`).
  Read the URL it prints instead of guessing.
- Keep the terminal open. `Ctrl+C` stops the server.

Check that it answers:

```sh
curl http://127.0.0.1:5180/api/health
# {"ok":true}
```

Open <http://127.0.0.1:5180>. On a fresh local database, the first-run form
creates the admin. On this workspace the demo login already exists:
`demo@pitlane.app` / `demo1234`.

### Where the local data lives

- Local D1 is a SQLite file under
  `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/`. The file name is a hash.
  Read it only while the dev server is stopped, or use a read-only connection.
- Local file storage for the `FILES` binding is under `.wrangler/state/v3/`.
- To start from nothing, stop the server and delete `.wrangler/state`. This
  deletes every local account and every local row. It cannot be undone. Then
  start the server and use the setup form again.
- Settings can load the sample data. Do not use it as a backup: it replaces
  the workspace and cannot be undone.   The sample includes one pending reminder
  on the test drive three days out at the workspace's lead time, so the demo
  and a new owner see the feature before making a booking; with reminders off,
  there is none. Clear leaves the workspace empty, deletes the stored
  files (including contact avatars) and AI records, and does not seed again.
  The booking link stays live. Press Load sample data when you want the sample
  back.

### Preview sessions

Use the normal preview tab for a signed-in check. If the preview drops a
session, sign in again or open the app in a normal Edge window. The app keeps a
30-day cookie there, and with that session Load sample data and Clear keep the
owner signed in; Delete user ends that user's session. The original preview
loss was not reproduced, so treat the incognito tab as the likely cause, not a
confirmed app bug.

### If `bun` is not found

The Freebuff desktop Bun is at the path printed by `which bun`. If a new shell
does not have it, run:

```sh
"$FREEBUFF_BUN" --version
"$FREEBUFF_BUN" run dev -- --host 127.0.0.1 --port 5180
```

`bunx` is **not** installed on this machine. Use `bun x <tool>` or
`bun run <script>`.

## 2. Run the checks

Run all three before a commit:

```sh
bun run typecheck
bun test tests
bun run check:schema
```

What good looks like:

- `bun run typecheck` prints `$ tsc --noEmit` and nothing else. Exit code 0.
- `bun test tests` prints 36 passing tests, 0 failing, and exits 0. Bun writes
  test output to stderr. A clean exit code is the signal, not an empty screen.
- `bun run check:schema` prints
  `Schema matches 6 migration file(s).` The number grows when you add a
  migration.

The tests cover the booking slot math and time zones, the reminder plan and
labels, the reminder lifecycle against real SQLite, the workspace clear/reload
rule, the clear and user-delete cleanup of rows and R2 objects, and the
missed-call calculator. The route handlers and pages have no automated tests;
after a route or page change, open the page and use it once.

## 3. Add a migration

The schema is in `src/worker/db.ts`. `migrations/` holds the Postgres copy.
`scripts/generate-migration.mjs --check` reads the `CREATE TABLE` and
`CREATE INDEX` statements in `SCHEMA`, converts them to Postgres, and checks
that every one appears in a file under `migrations/`. It also checks the
`ALTER TABLE ... ENABLE ROW LEVEL SECURITY` line for each table.

The initial migration is frozen. Add a new file; do not edit an applied one.

### A new table

1. Append the table and its indexes to the end of `SCHEMA` in
   `src/worker/db.ts`.
2. Create `migrations/YYYYMMDDHHMMSS_short_name.sql` with the Postgres version:

   ```sql
   create table if not exists public.my_table (
     id text primary key,
     owner_sub text not null,
     created_at bigint not null
   );

   create index if not exists my_table_owner on public.my_table(owner_sub);
   alter table public.my_table enable row level security;
   ```

   Change every `INTEGER` to `bigint`, and qualify the table with `public.`.
3. Run the check:

   ```sh
   bun run check:schema
   ```

   If a statement is missing it prints
   `Schema drift: 1 statement(s) in src/worker/db.ts have no migration.` and
   the first line of the missing statement. Add that statement to the new
   migration and run it again.

The table is created in local D1 by `ensureSchema` on the next request. If the
dev server was already running, restart it so the new isolate runs the schema.
The Postgres table is created by the migration when the backend is deployed.

### A new column on a table that has already shipped

Do not edit the old `CREATE TABLE` in `SCHEMA`. Deployed databases already have
that table, and the check would demand the whole new table in a migration.

1. Add the line to `MIGRATIONS` in `src/worker/db.ts`:

   ```ts
   `ALTER TABLE my_table ADD COLUMN my_flag INTEGER NOT NULL DEFAULT 0`,
   ```

   The runtime runs every line and ignores "column already exists".
2. Add the Postgres line to a new migration:

   ```sql
   alter table public.my_table add column if not exists my_flag bigint not null default 0;
   ```
3. Run `bun run check:schema` and restart the dev server. Local D1 gets the
   column from `MIGRATIONS`; Postgres gets it from the migration.

The reminders table is an example: it was new in the same release, so its
column is in the table definition and its local database got the column from
`MIGRATIONS` too.

## 4. Add a route

The API is a Hono app in `src/worker/`. Private routes are mounted under `/api`
after `requireDb` and `requireUser`.

1. Make `src/worker/routes/my-thing.ts`:

   ```ts
   import { Hono } from 'hono'
   import { privateJson } from '../auth'
   import type { AppContext } from '../env'

   export const myThing = new Hono<AppContext>()

   myThing.get('/', async (c) => {
     const owner = c.get('user').sub
     const rows = await c.get('db').prepare(
       `SELECT * FROM my_table WHERE owner_sub = ?`
     ).bind(owner).all()
     return privateJson(c, { items: rows.results })
   })
   ```

2. Mount it in `src/worker/index.ts` inside the private `api` group:

   ```ts
   api.route('/my-thing', myThing)
   ```

   A public route goes before the private group, like `publicBooking`. A public
   route must prove itself with a key and scope every query to that key.
3. Add the types to `src/shared/types.ts`, the fetch hook to
   `src/app/lib/api.ts`, the page to `src/app/pages/`, and the page route to
   `src/app/App.tsx`.
4. Add the link to `src/app/components/Shell.tsx` if the page is a new area.
5. Run the three checks. Use the page once. A new route does not need a
   migration unless it stores a new table or column.

Every private query must include `owner_sub = ?`. The `privateJson` helper sets
`Cache-Control: private, no-store`.

## 5. Change wording

Wording lives in these places:

- Page copy: `src/app/pages/*.tsx`.
- Forms and field labels: `src/app/components/forms.tsx`.
- Status, stage and source labels: `src/shared/types.ts`.
- Booking and reminder labels: `src/shared/booking.ts`.
- Dialogs and buttons: `src/app/components/ui.tsx` and the page that uses it.
- Docs: `README.md`, `docs/SPEC.md`, `docs/ghl-gap.md`, `docs/demo/README.md`.

Search for the exact string before you edit:

```sh
# In the editor, use the search tool. From the shell:
grep -rn "the old words" src README.md docs
```

Change every copy. If the wording is a label that a test checks (for example
`1 day before`, `No reminder`, or a slot label), run `bun test tests`. If you
change an exported type or a prop, run `bun run typecheck`.

Do not rename Jupiter without a product decision. The name is intentional.

## 6. Deploy

You do not need to deploy to maintain or to run the demo locally. When you do
deploy, the live path is AWS Amplify Gen 3 with Postgres:

```sh
bun run build:astro       # writes .amplify/
aws amplifygen3 deploy    # preview environment
```

The cloud build is on the Amplify side. On Windows, `build:astro` can stop
while the adapter copies dependencies because it reads from the drive root and
hits `C:\swapfile.sys`. The Linux build is the one that ships. Run the same
commands from Linux or WSL if you need the bundle locally, or let Amplify build
it.

The older Freebuff Sites path still works: `bun run build`, then
`sites_deploy` with `deploy.json`. It uses D1 and R2.

Before a deploy:

1. Run all three checks.
2. Add and test the migration.
3. Set the environment values the Amplify app needs with the Amplify CLI, not
   in `amplify.jsonc`. Set each secret by piping its value on stdin:
   `printf %s "$VALUE" | aws amplifygen3 var set <NAME> --secret`.
   The value stays out of the shell history, and it takes effect on the next
   deployment. The keys Pitlane reads are `PITLANE_SETUP_TOKEN`,
   `PITLANE_ADMIN_EMAIL`, `PITLANE_ADMIN_PASSWORD` and the `AI_*` values.
   Keep secrets in the host, never in the repo.
4. Run `git status` before `aws amplifygen3 deploy`. The deploy uploads the
   working tree as it is on disk, including uncommitted edits, and leaves out
   only paths matched by `.gitignore` or `.amplifyignore`. Confirm that no
   uncommitted secret or key file will ship.
5. Do not commit `amplify.local.json` or `.secrets/`.
6. Open the deployed site, sign in, and make one booking. A green build is not
   proof that the database and the routes agree.

This workspace was not deployed while writing this guide.

## 7. Record a demo

The scripts are in `docs/demo/`. Steps and settings are in
`docs/demo/README.md`. The short version:

```sh
bun run dev -- --host 127.0.0.1 --port 5180
PITLANE_ADMIN_EMAIL=you@example.com PITLANE_ADMIN_PASSWORD=... bun run demo:booking-reminders
```

The booking recorder creates a temporary workspace, records the reminder lead
time in Settings, creates the booking link, books on the public page, converts
with ffmpeg, and deletes the workspace. It sets the reminder lead time before
the link exists, which is the flow a new owner follows. The onboarding recorder
does the same for a new sign-up. The HUD, title card, cursor and input helpers
live in `docs/demo/hud.mjs`; both recorders import them.

## 8. Fault table

These are errors this project has produced, or errors the code and scripts
return when the named thing is wrong. The text is copied as it appears.

| Error text | Where | What to do |
| --- | --- | --- |
| `bunx: command not found` | Git Bash, when using `bunx` | Use `bun x <tool>` or `bun run <script>`. `bunx` is not on this machine's PATH. |
| `This step may have partly run on the user's computer before the computer went offline.` | The browser or preview tool | The step was cut off, not a code error. Check the open tabs and files, run `curl http://127.0.0.1:5180/api/health`, then repeat the step. |
| `The Workers runtime crashed unexpectedly and is being restarted (crash #1). Any additional runtime output above may indicate the cause.` | Dev server log after a Worker or schema edit | Wait for `[vite] server restarted`. If it loops, stop the server, start it again, and read the error above the crash line. |
| `Default inspector port 9229 not available, using 9234 instead` | Dev server log | Harmless. The debugger moved to 9234. No action. |
| `Schema drift: 1 statement(s) in src/worker/db.ts have no migration.` and `Add a new migration under migrations/; do not edit an applied one.` | `bun run check:schema` | Add the missing `CREATE TABLE`, index or RLS line to a new migration. Re-run the check. |
| The build stops while copying dependencies and names `C:\swapfile.sys` | `bun run build:astro` on Windows | Use WSL or Linux. The Linux build is the shipping one. Do not delete the swap file. |
| `No database is attached yet.` | `/api/*` returns 503 | The `DB` binding is missing. Check `wrangler.jsonc` and the host's database settings, then restart. |
| `Cross-origin request refused.` | `/api/auth/*` returns 403 | A manual POST needs `Origin: http://127.0.0.1:5180` (or the host's own origin). The app pages send it. |
| `Too many tries. Wait 10 minutes and try again.` | Login returns 429 | The ninth wrong password for one email and address in ten minutes is refused. Wait, or use another account. |
| `That email and password do not match.` | Login returns 401 | Check the password. An admin can set a new one in Admin, which signs out that user's sessions. |
| `That email already has an account.` | Sign-up or admin create returns 409 | Sign in instead, or delete the old account in Admin. |
| `Recording failed: ...` followed by `Last frame: ...` | A demo recorder | Open the last frame. It shows the screen where the step failed. Fix the selector or the data, then run it again. No MP4 is written. |
| `ffmpeg could not convert the recording to MP4.` | A demo recorder | Check that `@ffmpeg-installer/ffmpeg` is installed (`bun install`), then run it again. |
| `No browser found. Install Chrome or Microsoft Edge, or run: bun x playwright install chromium` | A demo recorder | Install Edge or Chrome, or run the suggested Playwright install. |
| `Admin login failed with 401. Check PITLANE_ADMIN_EMAIL and PITLANE_ADMIN_PASSWORD.` | A demo recorder | The admin values are missing or wrong. They are required for the booking demo. |
| `Could not read the booking token from "..."` | The booking recorder | The link text on the dialog changed. Update the `p.font-mono` selector in `record-booking-reminders.mjs`. |
| `Signup failed: ...` | The onboarding recorder | The alert text says why. The usual cause is an email that already has an account or a password under 8 characters. |

Two things that look like errors but are not:

- `bun test` writes its result to stderr. Check the exit code.
- `Default inspector port ...` is a warning about the debugger, not the app.

## 9. The smallest safe loop

For a small change:

1. `git pull`
2. `bun install` only if `package.json` or the lock file changed.
3. Start the dev server.
4. Make the change. Add a pure test if the logic is testable.
5. `bun run typecheck && bun test tests && bun run check:schema`
6. Use the changed screen once in the browser.
7. Commit only the files of the change. Push when the change is ready.

Do not run a broad test suite, an audit or a browser tour for a one-line text
change. Do run the three checks before a commit.
