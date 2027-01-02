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
  then record the command output and deployment ID here. The live site does not
  yet have the 27 December changes.
- The skill also says to turn on access and firewall logs
  (`aws amplifygen3 logs-config edit`, `logs-config.md`). This was not checked.
