# Entry article — Pitlane CRM

> **Superseded 30 December 2026.** The ready-to-submit article is `docs/ENTRY-ARTICLE.md`.
> This older draft is kept for history only. Do not publish this one.

**Editor note for Jacob (not part of the article):** Three sections below are marked
`DRAFT FOR JACOB`. They are suggested personal answers, not facts from the repo. Edit
them or approve them, then delete the marker line in each section. If you replace a
section, write your own words, keep it about the same length, and keep the whole
article between 600 and 900 words. Add the public video link in the Links section
before you publish. I did not publish or submit anything.

---

# Pitlane CRM: one desk for a small car lot

Small independent car dealers run the store from a phone and a notebook. A buyer texts at 9pm. A car needs tires before the weekend. The auction invoice has a loan on it. None of that lives in one system.

Pitlane CRM puts it in one place. It is a web app for independent dealers: an inbox for buyer texts and emails, leads, a deal pipeline, inventory, auction buys with loan schedules, appointments, a public booking link with reminders, automations, an AI receptionist called Jupiter, reviews, and a marketplace of vendors who do lot work. The live app is at <https://preview-ohvl--pitlane.amplify.app>. Sign in with the demo account shown on the page, or use the one-click demo button.

## Why it matters

A small dealer does not have a back office. The same person answers the phone, buys cars at auction, and books test drives. When a lead sits unseen, or a buyer forgets a test drive, the sale goes to the lot that answered first. Pitlane gives that person one desk for the conversations, the cars, the money and the people who do the work.

The booking link shows the idea. The dealer sets open days and hours. The buyer sees only real open times and needs no account. The booking becomes a lead, a deal at Appointment set, and a task to confirm. A reminder is queued before the drive and lands in the buyer's thread when it is due. If another buyer takes the slot first, the page asks them to pick a new time.

## How it runs on AWS Amplify

Pitlane is an Astro page with a React app and one Hono API. It runs on AWS Amplify Gen 3 with a managed PostgreSQL backend in the `preview` environment.

The same Hono API also runs locally on Cloudflare Workers with D1. A small adapter in `src/worker/pg.ts` gives the Worker code a D1-shaped surface over Postgres, so the SQL and routes stay the same on both runtimes. `@aws-amplifygen3/db-js` asks the branch for short-lived database credentials, so no database password sits in an environment variable.

The schema lives in `src/worker/db.ts`, and `migrations/` holds the Postgres copy. The check `bun run check:schema` fails when the two differ, so a schema edit cannot ship without its migration. Row level security is on with no public grants, so the Data API can read nothing. Login uses PBKDF2-SHA-256 password hashes and session tokens stored only as a SHA-256 hash.

I also used the `aws-amplify` skill from the AWS Agent Toolkit. Its security notes say to send security headers from the app's framework. That led to `src/middleware.ts` in commit `8615027`, which sends a Content-Security-Policy, HSTS, X-Frame-Options, Referrer-Policy and Permissions-Policy on every page and API response. I deployed it and checked the headers with `curl` on the live URL. The exact commands and output are in `docs/agent-toolkit-proof.md`.

## The aha moment

> **DRAFT FOR JACOB — edit or approve before publishing.** If you replace this paragraph, write three to five sentences about a real moment in your own words and delete this marker.

The idea that stayed with me is that the booking reminders need no scheduler. A reminder is queued with a due time and released when the inbox or dashboard is next opened. At first that felt like a missing piece. Then I saw it fits a small lot: the desk is the trigger, and there is no cron job to run or pay for.

## A tip for other builders

> **DRAFT FOR JACOB — edit or approve before publishing.** Replace it with a different resource if you used one, and delete this marker.

Install the `aws-amplify` skill from the AWS Agent Toolkit before you touch the deployment: `aws agent-toolkit add-skill --skill-name aws-amplify`. Then ask it what it says about security for a web surface. For Pitlane, that one section pointed to framework headers, which became `src/middleware.ts`. After you deploy, do not trust the build alone: run one `curl` against the live URL and read the response headers.

## What I learned and would do differently

> **DRAFT FOR JACOB — edit or approve before publishing.** Replace these lessons with your own if they are not yours, and delete this marker.

I would add the security headers and the live checks earlier, not after the first deploy. I would also write the migration check before the first schema change, to catch differences between the Worker schema and the Postgres migrations on day one. Keeping one API over two runtimes worked because the adapter that translates the SQL is small.

## What it costs to run

The demo runs on the Amplify free plan with one backend capacity unit and a one-day backup window. I expect the cost to stay at $0. The backend pauses after seven days without traffic and resumes on the next request, so an idle demo costs nothing to keep. If the app grows past the free tier, the next step is one more capacity unit, not a bigger server, at about $15 a month. The AI receptionist answers from the owner's facts with no model key. If an owner adds a model key, AI tokens cost extra only when the agent is used.

## Links

- Live app: <https://preview-ohvl--pitlane.amplify.app>
- GitHub repo: <https://github.com/JacobK233811/pitlane-manager>
- Demo video: [PASTE THE PUBLIC VIDEO LINK HERE BEFORE PUBLISHING]
- Agent Toolkit proof: <https://github.com/JacobK233811/pitlane-manager/blob/main/docs/agent-toolkit-proof.md>
