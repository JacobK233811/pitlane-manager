# AWS Agent Toolkit proof

Recorded 25 December 2026 for the Pitlane CRM app (Amplify Gen 3 app `pitlane`,
environment `preview`, <https://preview-ohvl--pitlane.amplify.app>).

## 1. AWS CLI

The AWS CLI must be 2.35 or later for `aws agent-toolkit`.

| CLI | Path | Version | Has `agent-toolkit` |
| --- | --- | --- | --- |
| Portable CLI used for this work | `C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe` | `aws-cli/2.43.5` | yes |
| System CLI on PATH | `C:\Program Files\Amazon\AWSCLIV2\aws.exe` | `aws-cli/2.24.19` | no |

The portable CLI 2.43.5 was already on this PC and is above 2.35, so no sign-in,
approval or payment was needed for this job. The system CLI at Program Files is
still 2.24.19; updating that copy needs an administrator install, which was not
done here. Use the portable path above, or update the system CLI as admin, before
running `aws agent-toolkit` in a new shell.

## 2. Skill install

Command run (from the Pitlane CRM repo folder):

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit add-skill --skill-name aws-amplify
```

Output (exit code 0):

```text
  aws-amplify is already installed (v3) at C:\Users\jacob\.agents\skills\aws-amplify. Run "aws agent-toolkit update-skill --skill-name aws-amplify" to update, or remove it first to reinstall.
  aws-amplify is already installed (v3) at C:\Users\jacob\.cursor\skills\aws-amplify. Run "aws agent-toolkit update-skill --skill-name aws-amplify" to update, or remove it first to reinstall.
```

The command found the skill already installed for two agents, so it downloaded
nothing and changed nothing. The skill was made available through the universal
agent folder `C:\Users\jacob\.agents\skills\aws-amplify`, which agents that read
`~/.agents/skills` can use, and also in `C:\Users\jacob\.cursor\skills\aws-amplify`
for Cursor.

Listing command:

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit list-installed-skills
```

Output (exit code 0):

```json
{
    "skills": [
        {
            "agent": "Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf)",
            "name": "aws-amplify",
            "path": "C:\\Users\\jacob/.agents\\skills\\aws-amplify\\SKILL.md"
        },
        {
            "agent": "Cursor",
            "name": "aws-amplify",
            "path": "C:\\Users\\jacob/.cursor/skills\\aws-amplify\\SKILL.md"
        }
    ]
}
```

## 3. Skill version

`C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit get-skill-metadata --skill-name aws-amplify --region us-east-1`
returned `"skillVersion": "v3"` (the command needs `--region us-east-1`; without
it the CLI answers `AgentToolkit is only available in us-east-1`).

- `.aws-skill-metadata`: `{"version": "v3"}`
- `SKILL.md` front matter: `version: 3`
- `check-skill-updates --region us-east-1`: `{"skills": []}` (no newer version)
- Installed files: `C:\Users\jacob\.agents\skills\aws-amplify\SKILL.md` and its
  `references/` folder (the Cursor copy has the same `SKILL.md` checksum).

## 4. When it was installed

The installed skill folders are dated 8 December 2026, and the first Amplify
deployment (`ojbgaenev6`) was created on 11 December 2026. So on the available
file timestamps the skill files were installed **before** the first deploy.
However, the skill was not read or used for that deploy or for the earlier
deployments on 25 December; those used `aws amplifygen3` directly and there is no
recorded install output from then. This job is the first recorded use of the
skill. The install command above only confirmed the existing installation.

## 5. Where the skill was applied

The skill's `SKILL.md`, section **Security Considerations > Web surface**, says:

> set security headers (CSP, HSTS, X-Frame-Options) from the app's framework
> (for example Next.js `headers()`): `amplify.jsonc` has no headers setting, and
> a CSP must allow the backend's URL in `connect-src`.

Pitlane serves its API on the same origin, so `connect-src 'self'` covers it.
The same skill section and `references/firewall.md` say every Amplify Gen 3 app
already has the managed "Secured by default" firewall; `aws amplifygen3 app get`
shows `Firewall: Secured by default`, so no WAF change was needed.

Before this change, the live app sent `X-Content-Type-Options: nosniff` and
`Strict-Transport-Security` from Amplify, but no CSP, frame protection, referrer
policy or permissions policy.

### Change

Commit `8615027` — "Send security headers from the Astro middleware".

- Added `src/middleware.ts`. Every Astro page and API response now sends:
  - `Content-Security-Policy`: `default-src 'self'`; scripts, styles, images,
    fonts and connections limited to this origin (inline script and style are
    allowed because Astro's hydration and React inline styles need them);
    `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`;
    `frame-ancestors 'none'`.
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` on HTTPS
  - `X-Content-Type-Options: nosniff`
- The CSP allows `img-src` from `self`, `data:`, `blob:` and `https:` for avatars.

Checks before commit: `bun run typecheck` passed, `bun test tests` passed (36
tests, 0 failed), `bun run check:schema` passed (`Schema matches 6 migration
file(s).`).

### Deployment and live check

Deployment `zaznfgit9k` to `preview` succeeded on 25 December 2026 (0 migrations
applied, 6 already applied; backend READY; site 200).

Verified live with `curl` against <https://preview-ohvl--pitlane.amplify.app>:

- `/` returns 200 with all headers listed above.
- `/api/auth/status` returns 200 with the same headers and
  `{"mode":"password","database":true,"setup":false,"signups":true,"demo":true}`.
- `/calculator` returns 200; the page CSS and JavaScript assets return 200.
- Demo login (`POST /api/auth/login` with the documented demo account) returns
  200, and `GET /api/me` with its cookie returns the demo workspace.

No new AWS resources were created. The app stays on the Amplify free plan with
one backend capacity unit. The setup token and demo workspace were not changed.

## 6. Still open for Jacob

- The system AWS CLI on PATH is still 2.24.19. Run
  `aws agent-toolkit` with the portable 2.43.5 CLI above, or update the system
  CLI as administrator.
- A browser check of the signed-in pages was not done here; verify one page in
  the browser to confirm the CSP does not block any asset or font.

## 7. Pre-deploy review with the skill (1 January 2027, US Eastern)

A second AI agent working for Jacob installed the skill on a separate Linux
machine, read it, and used it to review the app at commit `47fbf3f` before the
next deploy. That machine has no AWS credentials, so **nothing was deployed and
no `aws amplifygen3` command was run against the AWS account** in this pass.

### Install

AWS CLI `aws-cli/2.44.11` (Linux x86_64). The first attempt without `--agent`
stopped with `No supported AI coding agents found`. This one worked:

```sh
aws agent-toolkit add-skill --skill-name aws-amplify --agent universal --region us-east-1 --no-sign-request
```

```text
  Installed aws-amplify (v3) to Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf) — ~/.agents/skills.
```

`aws agent-toolkit list-installed-skills` then listed `aws-amplify` under the
Universal agent folder, and `get-skill-metadata` returned
`"skillVersion": "v3"`. SHA-256 of the installed `SKILL.md`:
`14ff3d0279a0b3cd783ef6f13881cd97fbfe05a9ff7fe2bf0679a6974cfff551`.

Files read: `SKILL.md`, `references/backend-postgres-best-practices.md`,
`backend-database-connect.md`, `backend-migrations-create.md`,
`backend-auth-grants-rls.md`, and parts of `core-app.md` and
`backend-database-orm.md`.

### Checks taken from the skill

| Skill guidance | Finding |
| --- | --- |
| Critical Rule 2: build locally before deploying | `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test` (52 pass, 0 fail), `bun run check:schema` (matches 6 migration files) and `bun run build:astro` all succeeded (Bun 1.5.0). |
| Backend Rule 4: tables have RLS, no open access to private data | The migrations enable row level security on the app tables and add no grants or policies for `anon` or `authenticated`, so the Data API has no access to them. Read from the SQL files, not checked on the live database. |
| `backend-database-orm.md`: the server connection skips RLS, so server code must filter rows | Searched the Worker's SQL for `SELECT`, `UPDATE` and `DELETE` statements without `owner_sub`. The literal matches are sign-in, session, admin, token-keyed booking and widget lookups and schema upgrades. Statements that build their `WHERE` clause from variables were not traced. This is a text search, not a full security audit. |
| Server connects with `@aws-amplifygen3/db-js` | `src/worker/pg.ts` uses `pgConfig()`. The installed package's password is a function, so the pool gets a fresh token as the old one expires. |
| Security: never commit `.secrets/` or `.env*` | **Gap found.** `.gitignore` covered `.secrets/` and `.dev.vars` but not `.env` files. No `.env` file is in the git history. |

### Change made

Commit `a2eebae`, "Ignore .env files so secrets stay out of git": adds `.env` and
`.env.*` to `.gitignore`, keeping `!.env.example`. Checked with
`git check-ignore -v .env .env.production`.

### Still to do with AWS access

- Deploy the current code to `preview` with the skill (`deployment-deploy.md`),
  then record the command output and deployment ID here. **Done on 2 January
  2027** — see "Deploy to preview" below.
- The skill also says to turn on access and firewall logs
  (`aws amplifygen3 logs-config edit`, `logs-config.md`). This was not checked.

### Deploy to preview (2 January 2027, US Eastern)

Done on Jacob's Windows PC with the portable CLI that carries the Agent Toolkit:
`C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe`
(`aws-cli/2.43.5 Python/3.14.10 Windows/11 exe/AMD64`).

#### Pull and skill reference

- 00:06 EST (05:06 UTC): `git pull --ff-only origin main` printed
  `Already up to date.` HEAD was `9e0c0b1` (the three proof commits from
  2 January were already local and on `origin/main`).
- Read `references/deployment-deploy.md` again. It says: `deploy` defaults to
  `preview`; a local build is recommended but not required because the build
  service runs `deploy.install` and `deploy.build`; check `git status` before a
  deploy; pass `--app <name>` when no prompt is possible; give the `Visit:` and
  `Monitor:` URLs; `deploy` waits for the result and its output is the check.

#### App list

Time: 00:06:33 EST (05:06:33 UTC)

```sh
aws amplifygen3 app list
```

```text
NAME     UPDATED AT
pitlane  2026-12-11 14:40 UTC-05:00
```

`aws amplifygen3 app get` showed app `pitlane`, backend `READY`, environment
`preview` at `https://preview-ohvl--pitlane.amplify.app`, `production` with no
URL, and firewall `Secured by default`.

#### Local build

Time: 00:06:54 EST (05:06:54 UTC)

```sh
bun run build:astro
```

Astro built the client and server output, then the
`@aws-amplifygen3/adapter-astro` hook printed `Generating compute bundle...` and
did not finish within about 5 minutes on this Windows PC. The command was
stopped by its 289-second time limit with no exit code. `.amplify/` held
`compute/` and `static/` (1.8 MB). This is the Windows adapter stall already
noted in `README.md` and `docs/MAINTAIN.md`; the Linux build in Amplify is the
one that ships. Per the skill's pre-deploy checklist the local build is
recommended, not required, so the deploy went ahead and the build service built
it.

#### Deploy to preview

Time: started 00:12 EST, finished 00:13:04 EST (05:13:04 UTC)

Before the deploy, `git status --short` was empty: no uncommitted files shipped.

```sh
aws amplifygen3 deploy -e preview --app pitlane
```

Full output (exit code 0):

```text
Deploying to App "pitlane"
-> Uploading files
OK Files uploaded in 4.1s

DeploymentID mge1v8dlhz created in Environment preview!
  Visit:    https://preview-ohvl--pitlane.amplify.app
  Monitor:  https://us-east-2.console.aws.amazon.com/amplifygen3/apps/pitlane/deployments/preview/mge1v8dlhz
  -> Queued...
  -> In progress...
  OK Migrations applied in 7.7s (0 applied, 6 skipped)
  OK Built in 19s
  OK Deployed in 5.7s
  OK Deployment succeeded! (34s)
OK Backend READY on branch source-upload: no new migrations, 6 already applied; /health answers 200
OK https://preview-ohvl--pitlane.amplify.app answers 200 after 2s
The change reaches all visitors in about 5 to 10 seconds.
```

- Deployment ID: `mge1v8dlhz`
- Environment: `preview` (not `production`)
- Deployment URL: `https://mge1v8dlhz--pitlane.amplify.app`
- Preview URL: `https://preview-ohvl--pitlane.amplify.app`
- `aws amplifygen3 deployment get --id mge1v8dlhz -e preview` shows
  `Status: SUCCEEDED`, created `2027-01-02 00:12 UTC-05:00`, branch
  `source-upload`, migrations skipped (6 already applied).
- No production deploy, no domain or URL change, no Amplify setting change.

#### Preview URL check

Time: 00:13:23 EST (05:13:23 UTC)

```sh
curl -s -o /dev/null -w "GET / -> %{http_code}\n" https://preview-ohvl--pitlane.amplify.app/
curl -s https://preview-ohvl--pitlane.amplify.app/api/auth/status
```

```text
GET / -> 200
{"mode":"password","database":true,"setup":false,"signups":true,"demo":true}
```

#### Demo data reset

The demo reset uses the demo account and the workspace reset route, the same
call the demo recorder uses (`docs/demo/record-amplify-entry.mjs`,
`restoreDemoWorkspace`).

Time: 00:13:23 EST (05:13:23 UTC)

```sh
curl -s -c cookies.txt -X POST https://preview-ohvl--pitlane.amplify.app/api/auth/login \
  -H "Content-Type: application/json" \
  -H "Origin: https://preview-ohvl--pitlane.amplify.app" \
  -d '{"email":"demo@pitlane.app","password":"demo1234"}'
curl -s -b cookies.txt -X POST https://preview-ohvl--pitlane.amplify.app/api/workspace/reset \
  -H "Origin: https://preview-ohvl--pitlane.amplify.app"
```

```text
POST /api/auth/login -> 200
{"ok":true,"user":{"id":"demo-user","email":"demo@pitlane.app","name":"Demo Dealer","role":"demo"}}
POST /api/workspace/reset -> 200
{"ok":true}
```

Before the reset, `GET /api/ai/agent` returned `{"agent":null,"knowledge":[]}`.
After the reset, `GET /api/ai/agent` returned the seeded agent: name `Jupiter`,
business `Pitlane Motors`, `active: true`, hours `Mon-Sat 9:00-18:00`, and four
knowledge facts: `Hours` (FAQ), `Trade-ins` (FAQ), `Test drives` (FAQ) and
`Cars on the lot` (note). `GET /api/overview` with the same session returned
200 with `kpis`, `soldSeries`, `stageTotals`, `recentActivity`,
`upcomingTasks`, `todayAppointments` and `recentConversations`.

#### Jupiter page check

Time: 00:14 EST (05:14 UTC)

A headless Microsoft Edge window (playwright-core) opened the preview URL,
clicked "Open the demo workspace", opened `/jupiter`, and read the page:

- The badge reads `Live on your site`, and the "Put Jupiter on the website" /
  "Create the agent" setup card is gone.
- Agent setup inputs hold `Jupiter`, `Pitlane Motors` and `Mon-Sat 9:00-18:00`.
- The Knowledge tab lists `Hours`, `Trade-ins`, `Test drives` and
  `Cars on the lot` with the seeded answers.

So the Jupiter page shows the seeded agent on the live preview.

#### Still open after this deploy

- `aws amplifygen3 logs-config edit` (access and firewall logs) was not run.
- The local `bun run build:astro` stall on Windows was not changed; the deploy's
  own build succeeds in the build service.
