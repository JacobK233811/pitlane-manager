# Amplify Your Ideas — entry checklist

Checked against the official hackathon page and rules on **26 December 2026**:
<https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas?tab=rules>

- **Hackathon:** Amplify Your Ideas (AWS Builder Center)
- **Deadline:** 15 January 2027, 11:59 PM PST
- **Prizes:** $100,000 cash plus $50,000 AWS Promotional Credits
- **Who can enter:** builders 18 or older with a builder.aws.com profile; not Amazon or
  AWS employees; some countries are excluded (see the rules page)
- **Judging (25% each):** technical innovation and originality; craft and execution;
  usefulness and impact; creativity and storytelling
- **Category chosen for Pitlane:** `#commercial-potential` (apps built with a business
  in mind)

I did not submit anything. Jacob submits the entry himself.

## The 8 entry rules

| # | Rule | Status | Proof or file |
| --- | --- | --- | --- |
| 1 | **Agent Toolkit:** proof the Amplify skill was installed in the AWS Agent Toolkit and used to build the app | **Done** | `docs/agent-toolkit-proof.md`. Installed skill `aws-amplify` v3 in `~/.agents/skills` and `~/.cursor/skills`; install command and output recorded. First recorded use: Security Considerations > Web surface rule led to `src/middleware.ts` in commit `8615027`; deployed as `zaznfgit9k` on 25 Dec 2026. Live headers checked 26 Dec 2026 with `curl` (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, nosniff all present). Note: proof says plainly the skill files pre-date the first deploy (8 Dec vs 11 Dec) and this job is the first recorded use. System AWS CLI is 2.24.19; the portable 2.43.5 CLI was used. |
| 2 | **Amplify deployment:** web app deployed on AWS Amplify, built on the free tier | **Done** | Amplify Gen 3 app `pitlane`, environment `preview`, managed PostgreSQL backend, deployment `zaznfgit9k` (25 Dec 2026, site 200, backend READY). `amplify.jsonc` builds `bun run build:astro` to `.amplify`. Free plan, one backend capacity unit, one-day backup window, expected $0. `production` environment is not deployed; the entry uses the preview URL. |
| 3 | **Live app:** working app anyone can reach at a public URL during judging | **Done — checked 26 Dec 2026** | <https://preview-ohvl--pitlane.amplify.app> returns 200. `/api/auth/status` returns 200 with `setup:false`; `/calculator` returns 200; demo login `demo@pitlane.app` / `demo1234` returns 200; `/api/me` returns 200 with the demo workspace. Keep it live through judging; backend pauses after 7 days without traffic and resumes on the next request. |
| 4 | **GitHub repo:** link to the repo with app code and a README | **Done** | <https://github.com/JacobK233811/pitlane-manager> is public (checked 26 Dec 2026, HTTP 200), and `README.md` is public with the live URL, features, architecture, local run steps and security notes. The repo has a `LICENSE` file (GNU AGPL, version 3, AGPL-3.0-only, an OSI open-source license). `COMMERCIAL.md` gives commercial terms from Automa Corp. The rules page only says "repo with your app code and a README"; several third-party summaries of the Terms say the repo must be public under an OSI license, and the repo now meets that. |
| 5 | **Demo video:** under 3 minutes, showing the app in action | **Recorded — not uploaded** | `docs/demo/amplify-entry-demo.mp4`: **2:37.6** (2:30–2:50 target, under 3:00), 1920x1080, 25 fps, MP4, speech plus burned-in captions. Recorded 26 Dec 2026 from the live app by `docs/demo/record-amplify-entry.mjs`. Script, timings and upload steps: `docs/demo/amplify-entry-demo-script.md`. Shows demo login, dashboard, Inbox, Leads, Pipeline, Inventory and an auction buy with payment schedule, Jupiter, Vendors, Settings reminders (2 days before), the booking link, a public booking at `/book/<token>`, the appointment, the reminder in Inbox, the new lead, deal and task, the `aws-amplify` skill proof card, and the live URL card. Says "AWS Amplify Your Ideas Competition" at 0:01. Terms require: verbal mention of the competition; description **starts with** `#AWSAmplifyCompetition`; uploaded publicly to YouTube, Vimeo, Facebook Video or Youku; no third-party trademarks or copyrighted music. |
| 6 | **Article:** 500+ words covering overview, why it matters, aha moment, a tip or resource, what you learned and would do differently, and what the app costs to run | **Open — draft ready** | `docs/hackathon/article.md` (full draft; 821 words with the three draft markers removed, 899 with them). All required topics are covered with facts from the repo. Three personal sections are marked `DRAFT FOR JACOB` and need Jacob to edit or approve. The video link is a placeholder. Publish it on Builder Center and paste the link in the submission. |
| 7 | **Category tag:** one category tag on the project in Builder Center | **Open — set on submission** | Use `#commercial-potential` (Pitlane is built with a car dealership business in mind). Add only this one tag; the other choices are `#workplace-efficiency`, `#daily-life-enhancement`, `#social-good`, `#personal-expression`. |
| 8 | **Original work:** an app that has not been published before | **Confirm — evidence is good** | First commit `c93278e` on 8 Dec 2026; Amplify deploy started 11 Dec 2026; hackathon launched 7 Dec 2026. The app was built after the hackathon opened. Jacob must confirm he has not published Pitlane on another platform, store, or earlier contest before this entry. |

## What Jacob must do before he submits

1. **Check the license rule (rule 4).** The repo has `LICENSE` (GNU AGPL, version 3,
   AGPL-3.0-only) and `COMMERCIAL.md`. No file changes are needed. Open the Terms
   link on the hackathon page only if you want to confirm the license wording.
2. **Finish the article (rule 6).** Open `docs/hackathon/article.md`. For each of the
   three `DRAFT FOR JACOB` sections, edit the words to your own or approve them as
   written, then delete the marker line. Keep the article between 600 and 900 words.
   Replace the demo video placeholder with the real video URL. Publish the article on
   Builder Center and copy its public link.
3. **Upload the video (rule 5).** The video is recorded:
   `docs/demo/amplify-entry-demo.mp4` (2:37.6, 1920x1080). Watch it once, then
   upload it publicly to YouTube (or Vimeo, Facebook Video, Youku) with
   `#AWSAmplifyCompetition` as the first line of the description. Copy the public
   video URL. Check it opens in a private window. Details:
   `docs/demo/amplify-entry-demo-script.md`.
4. **Confirm original work (rule 8) and eligibility.** You are 18+, have a
   builder.aws.com profile, are not an Amazon or AWS employee, and your country is not
   excluded. The app has not been published elsewhere before the hackathon.
5. **Join the hackathon** on the hackathon page if you have not joined yet.
6. **Submit the entry** (see below) before 15 January 2027, 11:59 PM PST.
7. **Keep the app live through judging.** Winning projects are announced the week of
   22 February 2027. Do not delete the preview environment or close the repo.

## Exact steps to submit

The submission form is behind a Builder Center login, so I could not see its field
names. The list below matches the rules page; the labels may differ slightly.

1. Go to the hackathon page:
   <https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas>
2. Sign in, click **Join** if the page offers it, and open the submission or project
   form for the hackathon.
3. Create the project with the name **Pitlane CRM** and the category tag
   **`#commercial-potential`**.
4. Paste these links into the matching fields:

   ```text
   Live app URL:
   https://preview-ohvl--pitlane.amplify.app

   GitHub repo URL:
   https://github.com/JacobK233811/pitlane-manager

   Demo video URL:
   <your public YouTube / Vimeo / Facebook Video / Youku link>

   Article URL:
   <your published Builder Center article link>

   Agent Toolkit proof:
   https://github.com/JacobK233811/pitlane-manager/blob/main/docs/agent-toolkit-proof.md

   Category tag:
   #commercial-potential
   ```

5. In the short description, paste this (or write your own):

   ```text
   Pitlane CRM is the operating desk for independent car dealers: inbox, leads, pipeline, inventory, auction buys with loan schedules, a public booking link with reminders, and an AI receptionist. Built on AWS Amplify Gen 3 with PostgreSQL and the aws-amplify skill from the AWS Agent Toolkit. Demo login: demo@pitlane.app / demo1234, or the one-click demo on the sign-in page.
   ```

6. Confirm original work, attach or link `docs/agent-toolkit-proof.md`, and check that
   the category tag is the only one selected.
7. In a private browser window, open the live app, repo, video and article to confirm
   each is public.
8. Submit, then keep the app live through judging.

## What was checked for this package

- Live site on 26 Dec 2026: `/` 200, `/api/auth/status` 200 (`setup:false`), `/calculator`
  200, demo login 200, `/api/me` 200, security headers present.
- Repo on 26 Dec 2026: `main` at `367f43f`, working tree clean before this package;
  public repo HTTP 200; raw README HTTP 200. `LICENSE` (AGPL-3.0-only) and
  `COMMERCIAL.md` were added later, in commit `9674b57`.
- Git history: 26 commits, first `c93278e` on 8 Dec 2026, latest before this package
  `367f43f` on 25 Dec 2026.
- Not checked: the logged-in Builder Center submission form; the full Terms and
  Conditions text (read through the rules tab and third-party quotes of the Terms);
  the video is not uploaded (recorded 26 Dec 2026, 2:37.6, 1920x1080, voice and
  captions, checked by frame review and ffmpeg); the article is not published.
