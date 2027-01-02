# Amplify skill install proof

Recorded on the Pitlane CRM repo (JacobK233811/pitlane-manager) on Jacob's
Windows PC in Git Bash.

- Local time: 2027-01-02 00:02:22 EST
- UTC time: 2027-01-02 05:02:22 UTC
- Repo folder: C:/Users/jacob/.config/freebuff-desktop/local-projects/7577b5ca-71a1-45a7-ac24-a80c11d5edb9

## 1. What is installed

### AWS CLI

The system AWS CLI on PATH is older than 2.35.0, so it has no `agent-toolkit`
command. The official docs require AWS CLI 2.35.0 or later for the Agent Toolkit.

Command and output:

```sh
aws --version
```

```text
aws-cli/2.24.19 Python/3.12.9 Windows/11 exe/AMD64
```

```sh
aws agent-toolkit --help
```

The system CLI rejects the command. The last lines of the error are:

```text
aws: error: argument command: Invalid choice, valid choices are:
opsworks-cm                              | history                                 
cli-dev                                  | help
```

A newer portable AWS CLI is already on this PC at
`C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe` and includes the
Agent Toolkit commands. All commands below use that portable CLI. No AWS login,
approval or payment was needed.

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe --version
```

```text
aws-cli/2.43.5 Python/3.14.10 Windows/11 exe/AMD64
```

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit --help
```

```text

agent-toolkit
^^^^^^^^^^^^^


Description
***********

The Agent Toolkit for AWS gives AI coding agents the tools, knowledge,
and guardrails they need to build, deploy, and manage applications on
AWS. It works with the coding agents that developers already use —
including Claude Code, Cursor, and Codex — without requiring you to
switch tools or learn a new workflow. In the AWS CLI, the Agent
Toolkit for AWS provides commands to set up AI coding agents with the
AWS MCP and to manage installed AWS skills from the command line. It
works with any AI coding agent that the Agent Toolkit detects on your
system — including Kiro, Cursor, and Claude Code — and is the
recommended setup path when you want to install AWS skills and
configure the AWS MCP Server in a single step.


Available Commands
******************

* add-skill

* check-skill-updates

* get-skill-file

* get-skill-metadata

* help

* list-available-skills

* list-installed-skills

* remove-skill

* search-skills

* update-skill
```

## 2. Skill install command

The official command from the hackathon was run exactly as written, with the
portable CLI path in front:

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit add-skill --skill-name aws-amplify
```

Full output:

```text
  aws-amplify is already installed (v3) at C:\Users\jacob\.agents\skills\aws-amplify. Run "aws agent-toolkit update-skill --skill-name aws-amplify" to update, or remove it first to reinstall.
  aws-amplify is already installed (v3) at C:\Users\jacob\.cursor\skills\aws-amplify. Run "aws agent-toolkit update-skill --skill-name aws-amplify" to update, or remove it first to reinstall.
EXIT=0
```

The command found `aws-amplify` version 3 already installed for two agents, so
it downloaded nothing and changed nothing.

List of installed skills:

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit list-installed-skills
```

```text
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

Update check:

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit check-skill-updates --region us-east-1
```

```text
{
    "skills": []
}
```

## 3. Skill version and files on disk

```sh
C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit get-skill-metadata --skill-name aws-amplify --region us-east-1
```

Full output:

```text
{
    "name": "aws-amplify",
    "skillVersion": "v3",
    "description": "AWS Amplify, the default for deploying or hosting any website or web app on AWS. Triggers on: deploy to AWS, host my app or site on AWS, a React, Next.js, Nuxt, Astro, SvelteKit, Vue, Vite or static site, or a web app's database, sign-up or per-user data, even if Amplify is not named. launch-with-aws only migrates Lovable, Bolt or Replit apps. Connecting an existing DSQL cluster, S3, SQS or Bedrock to an Amplify app without passwords is this skill's, not aurora-dsql's. Gen 3 (`amplify.jsonc`, `aws amplifygen3`), free on the Basic plan: shareable URLs, environments, Git, PR and GitHub Actions deploys, rollback, gradual rollouts, env vars, secrets, logs, domains, firewall, VPC, employee-only environments (OIDC), integrations. Gen 3 backend: managed Postgres, sign-in (pages, emails, 429s), row level security and 403s, migrations, local stack. Gen 2 (`amplify/backend.ts`, `npx ampx`, defineAuth with Google sign-in, define*, AI Kit, mobile) gets Gen 2 answers. Not for WordPress (Lightsail), ECS/EKS or Gen 1.",
    "categories": [
        "aws-core"
    ],
    "files": [
        {
            "path": "SKILL.md"
        },
        {
            "path": "references/access-control.md"
        },
        {
            "path": "references/agent-workflows.md"
        },
        {
            "path": "references/backend-add.md"
        },
        {
            "path": "references/backend-auth-config.md"
        },
        {
            "path": "references/backend-auth-data-api.md"
        },
        {
            "path": "references/backend-auth-email-templates.md"
        },
        {
            "path": "references/backend-auth-grants-rls.md"
        },
        {
            "path": "references/backend-auth-keys.md"
        },
        {
            "path": "references/backend-auth-policies.md"
        },
        {
            "path": "references/backend-auth-signin.md"
        },
        {
            "path": "references/backend-auth-signup-email.md"
        },
        {
            "path": "references/backend-auth-users.md"
        },
        {
            "path": "references/backend-available.md"
        },
        {
            "path": "references/backend-database-cloud.md"
        },
        {
            "path": "references/backend-database-connect.md"
        },
        {
            "path": "references/backend-database-local.md"
        },
        {
            "path": "references/backend-database-orm.md"
        },
        {
            "path": "references/backend-deploy.md"
        },
        {
            "path": "references/backend-endpoint.md"
        },
        {
            "path": "references/backend-environments.md"
        },
        {
            "path": "references/backend-local-commands.md"
        },
        {
            "path": "references/backend-local-dev-server.md"
        },
        {
            "path": "references/backend-local-run.md"
        },
        {
            "path": "references/backend-local-setup.md"
        },
        {
            "path": "references/backend-migrations-applied.md"
        },
        {
            "path": "references/backend-migrations-create.md"
        },
        {
            "path": "references/backend-migrations-seed-types.md"
        },
        {
            "path": "references/backend-overview.md"
        },
        {
            "path": "references/backend-page-with-login.md"
        },
        {
            "path": "references/backend-postgres-best-practices.md"
        },
        {
            "path": "references/backend-remove.md"
        },
        {
            "path": "references/backend-sdk-admin.md"
        },
        {
            "path": "references/backend-sdk-auth.md"
        },
        {
            "path": "references/backend-sdk-client.md"
        },
        {
            "path": "references/backend-sdk-server.md"
        },
        {
            "path": "references/backend-start.md"
        },
        {
            "path": "references/backend-troubleshooting-auth.md"
        },
        {
            "path": "references/backend-troubleshooting-commands.md"
        },
        {
            "path": "references/backend-troubleshooting-data.md"
        },
        {
            "path": "references/backend-troubleshooting-deploy-failures.md"
        },
        {
            "path": "references/backend-troubleshooting-deployed.md"
        },
        {
            "path": "references/backend-troubleshooting-stack.md"
        },
        {
            "path": "references/cli-json-output.md"
        },
        {
            "path": "references/command-output.md"
        },
        {
            "path": "references/core-app.md"
        },
        {
            "path": "references/core-env.md"
        },
        {
            "path": "references/core-git.md"
        },
        {
            "path": "references/core-routes.md"
        },
        {
            "path": "references/core-var.md"
        },
        {
            "path": "references/debugging-access-log.md"
        },
        {
            "path": "references/debugging-build-runtime.md"
        },
        {
            "path": "references/debugging-database-log.md"
        },
        {
            "path": "references/debugging-firewall-log.md"
        },
        {
            "path": "references/debugging.md"
        },
        {
            "path": "references/deployment-ci-cd.md"
        },
        {
            "path": "references/deployment-deploy.md"
        },
        {
            "path": "references/deployment-rollback.md"
        },
        {
            "path": "references/domains.md"
        },
        {
            "path": "references/firewall.md"
        },
        {
            "path": "references/gen2-ai.md"
        },
        {
            "path": "references/gen2-auth-backend.md"
        },
        {
            "path": "references/gen2-auth-mobile.md"
        },
        {
            "path": "references/gen2-auth-social.md"
        },
        {
            "path": "references/gen2-auth-web.md"
        },
        {
            "path": "references/gen2-cdk-geo-pubsub.md"
        },
        {
            "path": "references/gen2-data-client.md"
        },
        {
            "path": "references/gen2-data-relationships.md"
        },
        {
            "path": "references/gen2-data-schema.md"
        },
        {
            "path": "references/gen2-frontend-config-mobile.md"
        },
        {
            "path": "references/gen2-frontend-config.md"
        },
        {
            "path": "references/gen2-functions-apis.md"
        },
        {
            "path": "references/gen2-functions.md"
        },
        {
            "path": "references/gen2-hosting.md"
        },
        {
            "path": "references/gen2-sandbox-secrets.md"
        },
        {
            "path": "references/gen2-scaffolding.md"
        },
        {
            "path": "references/gen2-storage-client.md"
        },
        {
            "path": "references/gen2-storage.md"
        },
        {
            "path": "references/gen2.md"
        },
        {
            "path": "references/getting-started.md"
        },
        {
            "path": "references/gradual-deployment.md"
        },
        {
            "path": "references/identity-provider.md"
        },
        {
            "path": "references/integration-aws.md"
        },
        {
            "path": "references/integration-custom.md"
        },
        {
            "path": "references/integration-overview.md"
        },
        {
            "path": "references/isr-cache.md"
        },
        {
            "path": "references/logs-config.md"
        },
        {
            "path": "references/logs.md"
        },
        {
            "path": "references/metrics.md"
        },
        {
            "path": "references/networking-vpc.md"
        },
        {
            "path": "references/non-technical-users.md"
        },
        {
            "path": "references/pull-request-deployments.md"
        },
        {
            "path": "references/troubleshooting-build.md"
        },
        {
            "path": "references/troubleshooting-deploy-state.md"
        },
        {
            "path": "references/troubleshooting-errors.md"
        },
        {
            "path": "references/troubleshooting-git.md"
        },
        {
            "path": "references/troubleshooting-runtime.md"
        },
        {
            "path": "references/troubleshooting.md"
        },
        {
            "path": "references/what-not-to-do.md"
        }
    ]
}
```

Where the skill files live:

- Universal agents folder: `C:\Users\jacob\.agents\skills\aws-amplify\`
- Cursor folder: `C:\Users\jacob\.cursor\skills\aws-amplify\`
- Metadata file `.aws-skill-metadata`:
  ```text
{"version": "v3"}
```
- `SKILL.md`: 125 /c/Users/jacob/.agents/skills/aws-amplify/SKILL.md
- Reference files in `references/`: 98

Skill folder listing:

```sh
ls -la ~/.agents/skills/aws-amplify
```

```text
total 65
drwxr-xr-x 1 jacob 197609     0 Dec  8 20:17 .
drwxr-xr-x 1 jacob 197609     0 Dec  8 20:17 ..
-rw-r--r-- 1 jacob 197609    19 Dec  8 20:17 .aws-skill-metadata
-rw-r--r-- 1 jacob 197609 11652 Dec  8 20:17 SKILL.md
drwxr-xr-x 1 jacob 197609     0 Dec  8 20:17 references
```

```sh
ls -la ~/.cursor/skills/aws-amplify
```

```text
total 65
drwxr-xr-x 1 jacob 197609     0 Dec  8 20:17 .
drwxr-xr-x 1 jacob 197609     0 Dec  8 20:17 ..
-rw-r--r-- 1 jacob 197609    19 Dec  8 20:17 .aws-skill-metadata
-rw-r--r-- 1 jacob 197609 11652 Dec  8 20:17 SKILL.md
drwxr-xr-x 1 jacob 197609     0 Dec  8 20:17 references
```

Main skill files:

- `SKILL.md` — rules for Amplify Gen 3 and Gen 2, security and backend rules.
- `references/access-control.md`
- `references/agent-workflows.md`
- `references/backend-postgres-best-practices.md`
- `references/core-var.md`
- `references/deployment-deploy.md`
- `references/firewall.md`

Tools used for the checks in this repo:

```sh
which bun && bun --version
```

```text
/c/Users/jacob/AppData/Local/Programs/@codebufffreebuff-desktop/resources/bun/bun
1.4.2
```
