# Pitlane CRM — submission text for the AWS Amplify Your Ideas Competition

Deadline: **15 January 2027, 11:59 PM PST**. Jacob submits the entry by hand. Nothing here was submitted.

Entry rules used: `docs/hackathon/checklist.md` (checked against the hackathon rules page on 26 December 2026). Anything the repo cannot prove is marked **NEEDS JACOB**.

## Short description

Copy this into the project description field:

```text
Pitlane CRM is the operating desk for independent car dealers: inbox, leads, a deal pipeline, inventory, auction buys with loan schedules, appointments with a public booking link and reminders, a missed-call calculator, and an AI receptionist called Jupiter that answers from the dealer's own facts. Built with Freebuff AI coding agent, deployed on AWS Amplify Gen 3 with PostgreSQL, and shaped with the aws-amplify skill from the AWS Agent Toolkit. Demo login: demo@pitlane.app / demo1234, or the one-click demo workspace on the sign-in page.
```

## Category

- **Tag:** `#commercial-potential` (apps built with a business in mind). Add only this tag.
- Other tags on the form: `#workplace-efficiency`, `#daily-life-enhancement`, `#social-good`, `#personal-expression`.
- Source: `docs/hackathon/checklist.md` rule 7.

## Links

| Field | Value |
| --- | --- |
| Project name | Pitlane CRM |
| Live app URL | <https://preview-ohvl--pitlane.amplify.app> |
| GitHub repo URL | <https://github.com/JacobK233811/pitlane-manager> |
| Demo video URL | **NEEDS JACOB** — upload the video, then paste the public link |
| Article URL | **NEEDS JACOB** — publish `docs/ENTRY-ARTICLE.md` on Builder Center, then paste the public link |
| Agent Toolkit proof | <https://github.com/JacobK233811/pitlane-manager/blob/main/docs/agent-toolkit-proof.md> |
| Demo login | `demo@pitlane.app` / `demo1234`, or the **Open the demo workspace** button |
| Public calculator page | <https://preview-ohvl--pitlane.amplify.app/calculator> |

## What the demo shows

The script is `docs/DEMO-SCRIPT.md`: **2:45**, under the 3:00 limit, one browser window, spoken competition name in the first 5 seconds.

1. **Sign-in page** — one-click demo workspace, `demo@pitlane.app` / `demo1234`.
2. **Lot dashboard** — New leads today, Appointments today, Sold this month $145,500, Speed to lead 8m, Sold revenue chart, Pipeline $472,800 by stage, Today at the store, Inbox, Up next, and the full sidebar.
3. **New lead** — Leads → New lead dialog with source and vehicle of interest; the saved lead page with its activity timeline and Details.
4. **Jupiter, seeded AI receptionist** — "Live on your site" badge, counters, Setup form, **Try it** panel. "What are your hours?" answers "We are open Monday to Saturday, 9:00 to 18:00. The lot is closed on Sunday." "Do you take trade-ins?" answers "Yes. We take trade-ins. Send the year, make, model and mileage, and the team will give you a number within the hour." Knowledge tab shows the four seeded facts: Hours, Trade-ins, Test drives, Cars on the lot.
5. **Auction buy form** — choose 2024 Ford F-150 · STK-4101; title and hammer price fill from the stock record; auction fees $850, down payment $5,000, lender NextGear Capital, 36 months at 8.5%; the estimate shows "$43,750 financed · 8.5% · 36 months" and "$1,381.08/mo".
6. **Auction payment schedule** — the purchase drawer with Amount financed, Monthly payment, Rate and term, Payoff, Balance now, Interest left, and the full 36-row amortization schedule.
7. **Public missed-call calculator** (`/calculator`) — "What do the calls you miss cost the lot?"; defaults show $9,075 a month, about $108,900 a year, $4,538 recovered and a 9.1x return on a $497 fee; change Calls a day from 10 to 15 and the numbers update (to $13,613 a month).
8. **Closing** — the live URL said aloud, and "AWS Amplify Your Ideas Competition".

Not in the new script but verifiable: at 1440 px the Pipeline board shows the hint "Scroll sideways to see all 7 stages, including Sold and Lost."

## Video description (paste as line 1)

```text
#AWSAmplifyCompetition
Pitlane CRM is the operating desk for independent car dealers: leads, inventory, auction buys with loan schedules, appointments, a public booking link with reminders, a missed-call calculator, and an AI receptionist called Jupiter. Deployed on AWS Amplify Gen 3 with the aws-amplify skill from the AWS Agent Toolkit.
Live app: https://preview-ohvl--pitlane.amplify.app
Demo login: demo@pitlane.app / demo1234
Repo: https://github.com/JacobK233811/pitlane-manager
```

## Entry rules (from `docs/hackathon/checklist.md`)

| # | Rule | Status |
| --- | --- | --- |
| 1 | Agent Toolkit: proof the `aws-amplify` skill was installed and used | Done — `docs/agent-toolkit-proof.md`; commit `8615027`; deploy `zaznfgit9k`; live headers checked with `curl` |
| 2 | Amplify deployment on the free tier | Done — Gen 3 app `pitlane`, environment `preview` |
| 3 | Live app at a public URL during judging | Done — <https://preview-ohvl--pitlane.amplify.app>; keep it live through judging |
| 4 | Public GitHub repo with app code and a README | Done. Repo is public, has a README, and has a `LICENSE` file (GNU AGPL, version 3, AGPL-3.0-only). Commercial terms are in `COMMERCIAL.md`. **NEEDS JACOB**: Check the Terms wording for the license rule |
| 5 | Demo video under 3 minutes, public upload | **NEEDS JACOB**: record from the current live build after deploy and Reset demo, upload publicly to YouTube, Vimeo, Facebook Video or Youku, put `#AWSAmplifyCompetition` as the first description line. The older `docs/demo/amplify-entry-demo.mp4` (2:37.6, 26 Dec 2026) predates the Jupiter seed and the scroll hint |
| 6 | Article of 500+ words covering overview, why it matters, aha moment, tip, lessons, cost | Draft ready in `docs/ENTRY-ARTICLE.md`; **NEEDS JACOB**: read it, approve the first-person sections, publish on Builder Center, paste the public link here and in the video link field |
| 7 | One category tag on the project | `#commercial-potential` — **NEEDS JACOB**: select it on the form |
| 8 | Original work, not published before | Evidence in repo: first commit `c93278e` on 8 Dec 2026, after the hackathon opened on 7 Dec 2026. **NEEDS JACOB**: confirm the app was not published elsewhere first, and confirm eligibility (18+, builder.aws.com profile, not an AWS or Amazon employee, country allowed) |

Rules or form details the repo does not record:

- **NEEDS JACOB** — exact submission form field names and limits. The form is behind a Builder Center login, so `docs/hackathon/checklist.md` could only match the rules page.
- **CHECK** — the license rule. The repo now has a `LICENSE` file (GNU AGPL, version 3, AGPL-3.0-only), with commercial terms in `COMMERCIAL.md`. Only third-party summaries of the Terms mention that an OSI license is required; the rules tab only says "repo with your app code and a README".
- **NEEDS JACOB** — whether the article must be published on Builder Center or can be a public link elsewhere.
- **NEEDS JACOB** — join the hackathon on the hackathon page if not joined yet.

Hackathon page: <https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas>

## Facts checked for this package

- Live demo facts (dashboard numbers, Jupiter answers, auction estimate, calculator figures, scroll hint) were checked on the local build at 1440 × 900 on 30 December 2026, against `main` at `656fa36`, with no console errors.
- Test run on 30 December 2026: `bun test tests` — 52 pass, 0 fail.
- Not checked: the live site after deploy (the Jupiter seed and the scroll hint are on `main` but not deployed yet); the Builder Center form; the Terms text.
