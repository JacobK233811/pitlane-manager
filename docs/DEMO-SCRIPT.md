# Pitlane CRM — demo script for the Amplify Your Ideas entry

- **Entry:** Pitlane CRM, AWS Amplify Your Ideas Competition (deadline 15 January 2027).
- **Target length:** **2:45** (165 s). Hard limit is 3:00, so there are 15 s of slack.
- **Format:** one browser window on the live app at <https://preview-ohvl--pitlane.amplify.app>, 1080p, 30 fps, one voice, screen + microphone. No music, no third-party logos.
- **Rule to keep:** say "AWS Amplify Your Ideas Competition" out loud in the first 10 seconds. Make the **first line** of the video description `#AWSAmplifyCompetition`.
- **Demo login:** click **Open the demo workspace** on the sign-in page, or use `demo@pitlane.app` / `demo1234`.

The script is five judge-facing flows, in this order: the lot dashboard, a new lead, Jupiter answering two questions from the seeded facts, an auction purchase with its payment schedule, and the public missed-call calculator.

## Timing at a glance

| # | Step | Starts | Ends | Length |
| --- | --- | --- | --- | --- |
| 1 | Opening line | 0:00 | 0:05 | 5 s |
| 2 | Lot dashboard | 0:05 | 0:25 | 20 s |
| 3 | New lead | 0:25 | 0:50 | 25 s |
| 4 | Jupiter: hours | 0:50 | 1:08 | 18 s |
| 5 | Jupiter: trade-ins | 1:08 | 1:25 | 17 s |
| 6 | Auction purchase form | 1:25 | 1:50 | 25 s |
| 7 | Auction payment schedule | 1:50 | 2:10 | 20 s |
| 8 | Public missed-call calculator | 2:10 | 2:35 | 25 s |
| 9 | Closing line | 2:35 | 2:45 | 10 s |
| | **Total** | | | **2:45** |

If a step runs long, shorten the pause on the dashboard and the scroll in the schedule first. Keep the opening and closing lines whole.

## The script

### 1. Opening line

- **Timing:** 0:00–0:05 (5 s)
- **On screen:** the Pitlane CRM sign-in page: "Sign in to your desk", the Test login box, and "The whole lot on one desk."
- **Do:** start on the sign-in page. Click **Open the demo workspace** at about 0:02 and let the dashboard start to load.
- **Say:** "This is Pitlane CRM, my entry for the AWS Amplify Your Ideas Competition."
- **Shot:** full-window capture of the sign-in page; cursor rests on **Open the demo workspace** and clicks. No zoom.

### 2. Lot dashboard

- **Timing:** 0:05–0:25 (20 s)
- **On screen:** the Dashboard: "Good morning, Demo — Here is the lot today" (the greeting follows the time of day: morning, afternoon or evening), the four cards (New leads today, Appointments today, Sold this month $145,500, Speed to lead 8m), the Sold revenue chart, the Pipeline bars ($472,800), Today at the store, Inbox and Up next. The sidebar shows Dashboard, Inbox, Appointments, Tasks, Leads, Pipeline, Inventory, Auction buys, Vendors, Jupiter, Reviews, Settings.
- **Do:** move the cursor slowly across the four cards, then down the Pipeline panel. No clicks.
- **Say:** "One desk for the lot: leads, appointments, sold revenue and the pipeline at a glance."
- **Shot:** full-window capture of the dashboard; a slow left-to-right pass over the KPI cards, then a short pause on the Pipeline panel. Keep the sidebar in frame so the sections are readable.

### 3. New lead

- **Timing:** 0:25–0:50 (25 s)
- **On screen:** the Leads list, then the **New lead** dialog, then the new lead's page with the "Lead added" toast, the activity timeline and the Details panel.
- **Do:** click **Leads** in the sidebar, click **New lead**. In the dialog type:
  - First name: `Jordan`
  - Last name: `Blake`
  - Phone: `509-555-0142`
  - Source: `Website`
  - Vehicle of interest: `2023 Toyota RAV4 XLE`

  Click **Add lead**. Pause about 3 s on the lead page, then stop the shot before going back.
- **Say:** "A buyer goes in by hand with source and vehicle, and lands on a live lead page."
- **Shot:** start on the Leads list, follow the dialog as it opens; the cursor moves down the fields as they are filled, then clicks **Add lead**. Hold on the new lead page and the "Lead added" toast. (After recording, delete this test lead.)

### 4. Jupiter: hours

- **Timing:** 0:50–1:08 (18 s)
- **On screen:** the Jupiter page: the "Live on your site" badge, the four counters (Conversations, Messages, Leads captured, Handovers), the Setup form ("Agent setup") and the **Try it** panel on the right.
- **Do:** click **Jupiter** in the sidebar. In the **Try it** panel, click the message box ("Ask the agent…"), type `What are your hours?` and click the send button.
- **Say:** "Jupiter is the AI receptionist, live on the site, and it answers from the dealer's own facts."
- **Shot:** full-window capture of Jupiter. Start on the "Live on your site" badge and the Try it panel together; cursor types in the message box, sends, and holds on the reply: "We are open Monday to Saturday, 9:00 to 18:00. The lot is closed on Sunday."

### 5. Jupiter: trade-ins

- **Timing:** 1:08–1:25 (17 s)
- **On screen:** the same Jupiter page, now with two chat bubbles in **Try it**; then the Knowledge tab with four fact cards (Hours, Trade-ins, Test drives, Cars on the lot).
- **Do:** type `Do you take trade-ins?` in **Try it** and send. Hold on the reply: "Yes. We take trade-ins. Send the year, make, model and mileage, and the team will give you a number within the hour." Then click the **Knowledge** tab for about 4 s and move the cursor across the four cards.
- **Say:** "Hours, trade-ins and the cars on the lot come straight from the seeded knowledge base."
- **Shot:** stay on Jupiter; second question and reply in the Try it panel, then a cut or a quick click to Knowledge. No scrolling past the cards needed.

### 6. Auction purchase form

- **Timing:** 1:25–1:50 (25 s)
- **On screen:** Auction buys with 5 purchases and the four KPI cards, then the **Add auction purchase** dialog.
- **Do:** click **Auction buys** in the sidebar, click **Add purchase**. In the dialog:
  - Vehicle in inventory: choose `2024 Ford F-150 · STK-4101` (the list shows year, make, model and stock number, without the trim; this fills Title and Hammer price from the stock record)
  - Auction: `Manheim Spokane`
  - Lot number: `4412`
  - Auction fees: `850`
  - Down payment: `5000`
  - Lender: `NextGear Capital`

  Leave "Was it financed?" on **Yes, floorplan loan**, term 36 months and rate 8.5. Pause on the estimate line at the bottom of the form ("$43,750 financed · 8.5% · 36 months" and "$1,381.08/mo"), then click **Add purchase**.
- **Say:** "For a car bought at auction, the hammer price, fees and floorplan terms go in one form."
- **Shot:** start on the Auction buys list, then the dialog. Show the Vehicle in inventory pick first so Title and Hammer price fill themselves; type the fees, down payment and lender, pause on the monthly estimate, then click **Add purchase** and hold on the toast.

### 7. Auction payment schedule

- **Timing:** 1:50–2:10 (20 s)
- **On screen:** the Auction buys list with the new "2024 Ford F-150" row at the top, then the purchase drawer with Amount financed, Monthly payment, Rate and term, Payoff, Balance now, Interest left, and the 36-row amortization schedule.
- **Do:** click the new **2024 Ford F-150** row to open the drawer. Let it sit for a moment on the summary cards, then scroll down slowly through the first rows of the schedule (payment, interest, principal, balance).
- **Say:** "The page builds the full 36-payment schedule: payment, interest, principal and the balance left today."
- **Shot:** row click, then the drawer from top down: summary cards first, then the schedule table with the highlighted next payment and gray paid rows visible. Stop before the table ends.

### 8. Public missed-call calculator

- **Timing:** 2:10–2:35 (25 s)
- **On screen:** the public page at <https://preview-ohvl--pitlane.amplify.app/calculator>: "What do the calls you miss cost the lot?", the Your numbers form (Calls a day 10, Share you answer 45%, Missed calls that are buyers 25%, Who would have bought 20%, Profit on one sale $1,500, The receptionist answers 50%, Your monthly fee $497), the black **Walking away** card showing $9,075 a month, about $108,900 a year, and the $4,538 recovered / 9.1x return block.
- **Do:** open the URL in a new tab (or click **Value calculator** in the Tools section of the sidebar). Click **Calls a day**, change `10` to `15`, and pause as the black card updates. Do not submit the lead form at the bottom.
- **Say:** "A public page turns missed calls into lost sales, and the numbers update as a dealer types."
- **Shot:** start on the headline and the two-column layout; type the new number so the change on the black card is on screen; finish on the "Want the desk to call you about these numbers?" section without typing in it.

### 9. Closing line

- **Timing:** 2:35–2:45 (10 s)
- **On screen:** the calculator page with the address bar visible, or the dashboard, then a plain end card (optional) with the live URL and demo login.
- **Do:** switch to the address bar or hold on the app. No clicks.
- **Say:** "Pitlane CRM is live at preview-ohvl--pitlane.amplify.app. This is my entry for the AWS Amplify Your Ideas Competition."
- **Shot:** steady full-window hold on the live URL in the address bar; if an end card is used, keep it to the URL `https://preview-ohvl--pitlane.amplify.app`, the demo login `demo@pitlane.app` / `demo1234`, and the words "AWS Amplify Your Ideas Competition". No music.

## If Jupiter is not seeded in the live workspace yet

The seed with the Jupiter agent and its four facts was committed on 27 December 2026 (`618761c`) and is **not deployed yet**. Until Jacob deploys and runs **Reset demo**, the live Jupiter page shows the "Put Jupiter on the website" card with **Create the agent** instead of a live agent. Pick one of these, in order:

1. **Best: deploy, then reset the demo.** After the deploy, sign in as admin (or open **Settings → Reset demo**) and reset the sample data. Jupiter then opens with the "Live on your site" badge, the four facts under **Knowledge**, and both questions answered as written in steps 4 and 5. Nothing else in this script changes.
2. **If the recording has to happen before the deploy:** fix it on camera before the Jupiter step, off the clock. Record the take in two parts: stop recording, open **Jupiter → Create the agent → Create agent** (the form is prefilled with the name, greeting and hours `Mon-Sat 9:00-18:00`), then open **Knowledge → Add fact** and add the hours and trade-in facts twice (Type: **Question and answer**; enter the Question and the Answer as written in steps 4 and 5; click **Add fact** each time). Start recording again at the Jupiter step. **Try it** then answers both questions from the facts, and the Knowledge tab shows the cards. Do not leave the "Create the agent" card in the Jupiter shot, and do not type a reply by hand.
3. **If only one quick answer is possible on the live site:** with the agent created (one click), **Try it** answers "What are your hours?" from the hours field on the Setup form even with no facts: "We are open Mon-Sat 9:00-18:00. Would you like me to pass your details to the team?" Show that as the one Jupiter answer and cut step 5; without the seeded facts, do not ask the trade-in question, because the local answer engine sends it to the booking reply until the trade-in fact exists.

The script and the totals stay the same; only the Jupiter set-up time changes, and it sits outside the recorded take.

## Before and after you record

1. Use a clean browser window with no other tabs. Set zoom to 100%, screen recorder to 1080p at 30 fps, and test the microphone. Turn off notifications. No music.
2. Open the live app once and click every step without recording: Leads → New lead, Jupiter → Try it with both questions, Auction buys → Add purchase, and `/calculator`.
3. After recording, remove the two test records so the demo stays tidy: Leads → the Jordan Blake row's `…` menu → **Delete**; Auction buys → the new 2024 Ford F-150 row's `…` menu → **Delete**. Do not submit the calculator lead form.
4. Check the length is under 3:00 and that "AWS Amplify Your Ideas Competition" is spoken in the first 10 seconds.
5. Upload publicly (YouTube, Vimeo, Facebook Video or Youku). Make the first line of the description `#AWSAmplifyCompetition`, add the live URL and the demo login. Paste the link into the submission and into `docs/hackathon/article.md`.
