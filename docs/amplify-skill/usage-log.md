# Amplify skill usage proof

Recorded on the Pitlane CRM repo (JacobK233811/pitlane-manager) on Jacob's
Windows PC in Git Bash.

- Skill: `aws-amplify` v3, installed at `C:\Users\jacob\.agents\skills\aws-amplify`
  and `C:\Users\jacob\.cursor\skills\aws-amplify`
- Use 1 (today): 2027-01-02, 00:02–00:04 EST (05:02–05:04 UTC)
- Change: `docs/MAINTAIN.md`, section "6. Deploy", the "Before a deploy" list

## Before the change

Time: 2027-01-02 00:03 EST (05:03 UTC)

I read the installed skill files before editing:

- `SKILL.md` — section "Security Considerations > Secrets" says to keep secrets
  in Amplify Gen 3 secrets, set with `var set <NAME> --secret`, read at runtime,
  and never in `amplify.jsonc`, code or committed files.
- `references/core-var.md` — says variables and secrets are set with the CLI,
  never in `amplify.jsonc`; a secret is piped on stdin to
  `var set <KEY> --secret` so it stays out of shell history; values take effect
  on the next deployment. Exact command shown in the reference:
  `printf %s "$DB_PASSWORD" | aws amplifygen3 var set DB_PASSWORD --secret`.
- `references/deployment-deploy.md` — pre-deploy checklist item 3 says the
  deploy uploads the working tree as it is on disk, including uncommitted
  edits, and leaves out only paths matched by `.gitignore` or `.amplifyignore`;
  check `git status` first so no secret or key file ships.

What the skill told me to do for this repo:

1. Document that Amplify environment values are set with the Amplify CLI, not
   in `amplify.jsonc`, using `printf %s "$VALUE" | aws amplifygen3 var set
   <NAME> --secret` for secrets.
2. Add a pre-deploy check to run `git status` and confirm that no uncommitted
   secret or key file will be uploaded.

What `docs/MAINTAIN.md` said before the change:

- Step 3 said only: "Set the environment values the host needs:
  `PITLANE_SETUP_TOKEN`, `PITLANE_ADMIN_EMAIL`, `PITLANE_ADMIN_PASSWORD`, and
  the AI values if used. Keep secrets in the host, never in the repo." It gave
  no Amplify command and did not say the values live in the Amplify app.
- The list did not mention that `aws amplifygen3 deploy` uploads the working
  tree including uncommitted files.
- The list had 5 steps.

No deploy, no AWS setting, no live app change and no data change were made for
this use.

## After the change

Time: 2027-01-02 00:04 EST (05:04 UTC)

Change made to `docs/MAINTAIN.md`:

- Step 3 now names the Amplify CLI command
  `printf %s "$VALUE" | aws amplifygen3 var set <NAME> --secret`, says the
  value stays out of the shell history and takes effect on the next deployment,
  and says the values are not set in `amplify.jsonc`.
- New step 4: run `git status` before `aws amplifygen3 deploy`, because the
  deploy uploads the working tree including uncommitted edits and leaves out
  only `.gitignore` / `.amplifyignore` paths.
- Later steps renumbered (the list now has 6 steps).

Commit that came out of this use: `109c0ff` —
"Record secret setup and pre-deploy upload check in the maintain guide"
(1 file changed, 12 insertions(+), 4 deletions(-)). The commit was rebased onto
the then-current `origin/main` before the push, so its final hash is
`109c0ff`.

Checks run before the commit:

- `bun run typecheck` — passed (exit 0)
- `bun test tests` — 52 passed, 0 failed (exit 0)
- `bun run check:schema` — `Schema matches 6 migration file(s).` (exit 0)

A second commit, `c534fca`, adds this usage log and
`docs/amplify-skill/install-log.md`. A later small commit corrects the change
commit hash in this file after the rebase.
