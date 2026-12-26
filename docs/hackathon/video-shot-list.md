# Demo video shot list — Pitlane CRM

For the AWS Amplify Your Ideas hackathon. Target **2:40**. Hard limit is 3:00; judges
are not required to watch past three minutes.

This plan is for one take on Jacob's PC: one browser window on the live site, one
microphone, and one terminal tab ready with the AWS Agent Toolkit command. Do not
edit the take. You can trim the first and last second if needed.

## Rules this video must meet

From the Amplify Your Ideas Terms and Conditions:

- Less than 3 minutes.
- Say the competition name out loud. The opening line below does this.
- Video description must **start** with `#AWSAmplifyCompetition`.
- Upload it publicly to YouTube, Vimeo, Facebook Video or Youku, and put the link in
  the submission.
- No third-party trademarks and no copyrighted music or other material.

## Before you record (5 minutes)

1. Open a clean browser window (no personal bookmarks, no other tabs with logos) at
   <https://preview-ohvl--pitlane.amplify.app>.
2. Sign in with the demo button or `demo@pitlane.app` / `demo1234`. If the shared demo
   looks empty or messy, sign in as admin and reset the demo first, or use a fresh
   local workspace.
3. Click **Appointments → Booking link** and look once without recording:
   - If no link exists, the dialog shows the form. You will create the link in shot 8.
   - If a link already exists, the dialog shows the link. Copy the `/book/<token>` URL
     and open it in a second tab, ready for shot 9. Skip the create click.
4. Open a terminal and run the list command once so the output is ready on screen:
   `C:\Users\jacob\awscli-portable\Amazon\AWSCLIV2\aws.exe agent-toolkit list-installed-skills`
   (or keep `docs/agent-toolkit-proof.md` open in an editor tab).
5. Set browser zoom to 100%, screen recorder to 1280x720 or 1080p, 30 fps, mic tested.
   Turn off notifications. Do not play music.
6. Put notes with just the time marks from the table on a second screen or on paper.
   Do not read word for word; use the lines as prompts.

## The take

| Time | On screen | What you click | What you say |
| --- | --- | --- | --- |
| 0:00–0:08 | Sign-in page, or the signed-in Dashboard with the demo account | Nothing, or click the demo button just before if you start signed out | "This is Pitlane CRM, built for the AWS Amplify Your Ideas Competition." |
| 0:08–0:22 | Dashboard: stats for new leads, appointments, sold this month | Move the mouse slowly over the stat tiles and sidebar | "A small car lot runs from a phone and a notebook: buyer texts, auction invoices, test drives. Pitlane puts the conversations, the cars, the money and the vendors on one desk." |
| 0:22–0:34 | Inbox thread list, open one thread | Click **Inbox**, then the first conversation | "Buyer texts and emails land in one thread list, and the desk replies from the page." |
| 0:34–0:44 | Leads list, then Pipeline board | Click **Leads**, then **Pipeline** | "Leads keep the source and the trade-in. The pipeline moves each deal from new lead to sold." |
| 0:44–0:56 | Inventory list, then an auction purchase with its payment schedule | Click **Inventory**, then **Auction buys**, click one purchase or scroll to the loan table | "Inventory, and auction buys with fees and floorplan loans. The page builds the full payment schedule." |
| 0:56–1:08 | Jupiter page, Setup or chat panel | Click **Jupiter** | "Jupiter is the AI receptionist. It answers from the dealer's own facts, captures the lead, and hands the chat to a person when asked." |
| 1:08–1:18 | Vendors list with ratings | Click **Vendors** | "A marketplace connects the lot to vendors for tires, glass, detail and repairs." |
| 1:18–1:30 | Settings → Reminders | Click **Settings**, scroll to **Reminders**, choose `2 days before`, click **Save**, wait for "Reminder saved" | "The dealer sets the reminder lead time in Settings. This lot uses two days." |
| 1:30–1:42 | Appointments, then Booking link dialog | Click **Appointments**, click **Booking link**. If no link exists: set open from 10:00 AM, close at 5:00 PM, click **Create booking link**, wait for "Send this link to buyers" | "The booking link offers only real open times from the lot's hours. The dialog shows the lead time from Settings." |
| 1:42–1:58 | Public booking page `/book/<token>` | Switch tab or open the link. Pick the first open time, fill Name `Jordan Blake`, Phone `555-0134`, Email `jordan.blake@example.com`, pick the first car, click **Book ...**, wait for "You are booked" | "A buyer picks a real open slot, enters a name and a phone, and books. No account, no login, no payment." |
| 1:58–2:10 | Appointments with Jordan's new row and reminder bell, then Inbox showing Jordan's thread with the reminder message | Click **Appointments**, pause, then click **Inbox** and wait for the Jordan thread and "Reply here if you need a different time" | "The booking is on the calendar with a reminder queued. When due, the reminder lands in the buyer's thread." |
| 2:10–2:20 | Leads and Pipeline showing Jordan Blake, then Tasks | Click **Leads**, click **Pipeline**, click **Tasks**, pause on "Confirm the online test drive with Jordan Blake" | "The buyer becomes a lead, a deal at Appointment set, and a task to confirm." |
| 2:20–2:32 | Terminal with `aws agent-toolkit list-installed-skills` output, or `docs/agent-toolkit-proof.md` | Switch to terminal or editor tab; move the mouse over `aws-amplify` and `v3` | "I deployed Pitlane on AWS Amplify Gen 3 and used the aws-amplify skill from the AWS Agent Toolkit. It guided the security headers. The proof is in the repo." |
| 2:32–2:40 | Browser back on the live app with the address bar visible, or a plain end card | Focus the address bar or hold on the app | "Pitlane CRM is live at preview-ohvl--pitlane.amplify.app, on the Amplify free tier. Thanks for watching." |

That is 2:40 with a small buffer.

## If the shared demo is missing data

Do not stop the take to fix the demo. Use the admin reset before you record, or record
a local workspace with the demo scripts in `docs/demo/README.md`. The scripted
`docs/demo/booking-and-reminders.mp4` (1:32, captions, no voice) shows the same
booking flow and can be a fallback picture track, but it has no spoken competition
mention. If you use it, add your own voiceover that says the competition name, and add
a short spoken intro or end card showing the live URL and the AWS Amplify skill. It
must still be under 3:00.

## Upload and description

1. Upload the MP4 to YouTube (public, not unlisted), Vimeo, Facebook Video or Youku.
2. Set the title, for example: `Pitlane CRM — AWS Amplify Your Ideas Competition`.
3. Make the description start with the hashtag on line 1:

```text
#AWSAmplifyCompetition
Pitlane CRM is the operating desk for independent car dealers: leads, inventory, auction buys, appointments, a public booking link with reminders, and an AI receptionist. Deployed on AWS Amplify Gen 3 with the aws-amplify skill from the AWS Agent Toolkit.
Live app: https://preview-ohvl--pitlane.amplify.app
Repo: https://github.com/JacobK233811/pitlane-manager
```

4. Copy the public video URL into `docs/hackathon/article.md` (Links section) and into
   the submission form.

## One-take checklist

- [ ] Spoken: "AWS Amplify Your Ideas Competition" in the first 10 seconds
- [ ] Demo login works and the app answers
- [ ] Booking link exists or is created in shot 8
- [ ] Public booking submits and shows "You are booked"
- [ ] Terminal or proof doc shows `aws-amplify` installed
- [ ] Live URL shown and said at the end
- [ ] Length checked under 3:00
- [ ] Description line 1 is `#AWSAmplifyCompetition`
- [ ] Video is public and opens in a private window
