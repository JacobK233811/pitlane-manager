# Pitlane CRM: one desk for a small car lot

**Entry for the AWS Amplify Your Ideas Competition. Category: `#commercial-potential`.**

Small independent car dealers run the store from a phone and a notebook. A buyer texts at 9pm about the truck in the photos; the auction invoice has a floorplan loan on it. A spreadsheet holds names but cannot answer the buyer or track the loan. A generic CRM holds contacts but knows nothing about stock numbers or auction fees.

Pitlane CRM puts it in one place. It is a web app for independent dealers: an inbox, leads, a seven-stage pipeline, inventory, auction buys with loan schedules, appointments with a public booking link and reminders, automations, a missed-call calculator, an AI receptionist called Jupiter, reviews, and a vendor marketplace. Open the live demo at <https://preview-ohvl--pitlane.amplify.app> with one click, or sign in with `demo@pitlane.app` / `demo1234`.

## Why it matters

A small dealer has no back office. When a lead sits unseen, or a buyer forgets a test drive, the sale goes to the lot that answered first. Pitlane gives that person one desk for the conversations, the cars, the money and the vendors. The public booking link shows the idea: the buyer picks a real open time and becomes a lead, a deal and a task to confirm.

## A walkthrough of the demo data

The demo workspace holds a sample dealership: 18 leads, 14 vehicles, deals, appointments, reviews, vendors and auction buys.

**Jupiter, the AI receptionist.** The sample data includes a live agent with four facts. The page shows the "Live on your site" badge and a **Try it** panel. Ask "What are your hours?" and it replies: "We are open Monday to Saturday, 9:00 to 18:00. The lot is closed on Sunday." Ask "Do you take trade-ins?" and it replies: "Yes. We take trade-ins. Send the year, make, model and mileage, and the team will give you a number within the hour." The **Knowledge** tab shows the four fact cards.

**The auction schedule calculator.** Pick a car in inventory, for example the 2024 Ford F-150, STK-4101, and the title and hammer price fill from the stock record. Enter the auction, fees, down payment and loan terms. The form shows the estimate before you save: $43,750 financed at 8.5% for 36 months comes to $1,381.08 a month. The purchase page then builds the full 36-payment schedule with payment, interest, principal and balance for every month.

**The pipeline.** Deals sit in seven stages, from new lead to sold and lost. At 1440 px the board is wider than the panel, so the app shows a scroll hint when columns overflow. The demo pipeline totals $472,800 across the stages.

## What was built with AI, and how

I built Pitlane with Freebuff, an AI coding agent that reads, edits, runs and tests code. The later commits carry its co-author line; the tests and docs were written the same way.

Two AI uses matter for this entry. First, the app is built with the **`aws-amplify` skill from the AWS Agent Toolkit** (v3, installed with `aws agent-toolkit add-skill --skill-name aws-amplify`). Its Web surface security note says to send security headers from the app's framework. That became `src/middleware.ts` in commit `8615027`, which sends Content-Security-Policy, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy and nosniff on every page and API response. I deployed it and checked the live headers with `curl` (`docs/agent-toolkit-proof.md`). Second, the agent did QA: a headless-browser dry run found a screen-reader bug in field labels, fixed with tests in commit `baee7ab`.

Jupiter answers from the owner's facts with no model key. If an owner adds an OpenAI-compatible key, the model answers with those facts as its only source.

## Aha moment and a tip for other builders

Booking reminders need no scheduler. A reminder is queued with a due time and released into the buyer's thread the next time the inbox or dashboard opens. The desk is the trigger; there is no cron job to run.

My tip: before you deploy, install the agent skill and ask what it says about security. After you deploy, run one `curl` against the live URL and read the response headers.

## What I learned and would do differently

I would add the security headers and the live header check earlier. I would write the schema check before the first schema change: `bun run check:schema` compares the Worker schema with the Postgres migrations, so the two cannot drift. And a dry run in a fresh browser found the field-label bug and showed the Jupiter page looked unfinished, which led to seeding the agent.

## What is real today, and what it costs

The app is live on AWS Amplify Gen 3 with a managed PostgreSQL backend in the `preview` environment, on the free plan with one backend capacity unit. It pauses after seven days without traffic and resumes on the next request; the README expects the cost to stay at $0.

Some things are not done. Reminders land in the buyer's thread for the desk to send; real SMS and email delivery is still open. File storage is off in the Amplify build. Only the `preview` environment is deployed. The demo login is shared, and an admin can restore the sample data with one button.

- Live app: <https://preview-ohvl--pitlane.amplify.app>
- GitHub repo: <https://github.com/JacobK233811/pitlane-manager>
- Agent Toolkit proof: <https://github.com/JacobK233811/pitlane-manager/blob/main/docs/agent-toolkit-proof.md>
- Demo video: [NEEDS JACOB: paste the public video link here]
