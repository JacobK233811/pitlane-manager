# Amplify Your Ideas — entry demo video script

File: `docs/demo/amplify-entry-demo.mp4`
Length: **2 minutes 37.6 seconds** (157.6 s) — target 2:30–2:50, cap 3:00
Format: MP4, 1920x1080, 25 fps, H.264 video, AAC stereo 48 kHz audio
Voice: Windows text-to-speech (Microsoft Zira Desktop). Every line is also
burned in as a caption at the bottom, so the video works with sound off.
Source: recorded from the real live app at
<https://preview-ohvl--pitlane.amplify.app> on 26 Dec 2026 by
`docs/demo/record-amplify-entry.mjs`. No fake screens and no stock footage.
The two full-screen cards (Agent Toolkit proof, end card) are HTML cards with
real command output and the live URL; the rest is the live site.

## Lines and what is on screen

| Start | Beat | Spoken line (also the caption) | On screen |
| --- | --- | --- | --- |
| 0:01 | s01 | This is Pitlane CRM, built for the AWS Amplify Your Ideas Competition. | Sign-in page, one-click demo login |
| 0:09 | s02a | A small car lot runs from a phone and a notebook. | Dashboard |
| 0:16 | s02b | Pitlane puts the conversations, the cars, the money and the vendors on one desk. | Dashboard cards |
| 0:24 | s03 | Buyer texts and emails land in one thread list. The desk replies from the page. | Inbox |
| 0:32 | s04 | Leads keep the source and the trade-in. The pipeline moves each deal from new lead to sold. | Leads, Pipeline |
| 0:40 | s05 | Inventory, and auction buys with fees and floorplan loans. The page builds the full payment schedule. | Inventory, Auction buys, an open 2022 BMW X3 drawer with the payment schedule |
| 0:52 | s06 | Jupiter is the AI receptionist. It answers from the dealer's own facts, captures the lead, and hands the chat to a person. | Jupiter |
| 1:03 | s07 | A marketplace connects the lot to vendors for tires, glass, detail and repairs. | Vendors |
| 1:11 | s08a | The dealer sets the reminder lead time in Settings. | Settings > Reminders |
| 1:16 | s08b | This lot uses two days. | Lead time set to "2 days before", Save |
| 1:20 | s09a | The booking link offers only real open times from the lot's hours. | Appointments > Booking link dialog, open 10:00 AM, close 5:00 PM |
| 1:26 | s09b | The dialog shows the lead time from Settings. | Dialog, reminder line "2 days before" |
| 1:33 | s10a | A buyer picks a real open slot, enters a name and a phone, and books. | Public `/book/<token>` page, books Jordan Blake |
| 1:44 | s10b | No account, no login, no payment. | Public page, "You are booked" |
| 1:50 | s11a | The booking is on the calendar with a reminder queued. | Appointments, Jordan's new row with reminder bell |
| 1:55 | s11b | When due, the reminder lands in the buyer's thread. | Inbox, Jordan's reminder message |
| 2:00 | s12 | The buyer becomes a lead, a deal at Appointment set, and a task to confirm. | Leads, Pipeline, Tasks |
| 2:09 | s13a | I deployed Pitlane on AWS Amplify Gen 3 and used the aws-amplify skill from the AWS Agent Toolkit. | Agent Toolkit proof card (real `aws agent-toolkit add-skill` and `list-installed-skills` output) |
| 2:19 | s13b | It guided the security headers. The proof is in the repo. | Agent Toolkit proof card |
| 2:26 | s14 | Pitlane CRM is live at preview-ohvl--pitlane.amplify.app, on the Amplify free tier. Thanks for watching. | End card: live URL, demo login, free tier, skill v3 |

## Before uploading

1. Upload the MP4 publicly to YouTube, Vimeo, Facebook Video or Youku.
   Do not add third-party music or trademarks.
2. Make the **first line** of the description:
   `#AWSAmplifyCompetition`
3. Add the live URL `https://preview-ohvl--pitlane.amplify.app`, the demo login
   `demo@pitlane.app` / `demo1234`, and a short summary.
4. Open the video in a private browser window and confirm it plays with sound
   and captions and is public.
5. Check that the first 10 seconds say "AWS Amplify Your Ideas Competition"
   (the voice line and caption). Check the captions are readable on a phone.
6. Paste the public video link into the Builder Center submission and replace
   the placeholder in `docs/hackathon/article.md`.

## Record it again

```sh
node docs/demo/record-amplify-entry.mjs
```

Needs Node, Playwright with Microsoft Edge, ffmpeg (`@ffmpeg-installer/ffmpeg`)
and Windows text-to-speech. The script resets the shared demo workspace before
and after the run (reminder lead time back to 24 hours, sample data restored),
so the demo keeps a booking link that was created by the run. It writes the MP4
to `docs/demo/amplify-entry-demo.mp4` and prints the voice lines with times.
