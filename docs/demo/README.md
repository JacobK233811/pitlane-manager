# Demo videos

The entry video for the AWS Amplify Your Ideas hackathon is
`amplify-entry-demo.mp4` (**2:37.6**, 1920x1080, voice plus burned-in captions).
Script, timings and upload steps: `amplify-entry-demo-script.md`. Rebuild it with
`node docs/demo/record-amplify-entry.mjs`; it records the live site and resets the
shared demo workspace before and after.

The two older videos below are real runs of the app. Both are 1280x720, have a title card and captions,
and are built by the scripts in this folder. Do not hand-edit the videos. The
HUD, title card, cursor and input helpers are in `hud.mjs`; both scripts import
them.

## Booking and reminders

`booking-and-reminders.mp4` is **1 minute 32 seconds** (92.1 s, 1.15 MB).

What it shows:

1. A dealer signs in to a fresh workspace with the sample dealership loaded.
2. **Settings → Reminders.** The lead time is `24 hours (default)`. The dealer
   changes it to 2 days before and saves. No booking link exists yet.
3. **Appointments → Booking link.** The dialog shows the 2-day lead time from
   Settings. The dealer sets open from 10:00 AM, close at 5:00 PM, and creates
   the link.
4. **The public page** opens at `/book/<token>`. The dealer picks the first open
   slot, enters Jordan Blake with a phone and email, and books. The page says
   "You are booked".
5. **Appointments.** Jordan's new row shows Test drive and a reminder bell. The
   sample appointments also carry bells, including Ben Okafor's drive three
   days out, which is the seeded reminder. The reminders wait in the app.
6. **Inbox.** The first look at the inbox releases the new booking's reminder.
   The Jordan thread shows the message about the test drive and how to ask for
   a different time.
7. **Leads** shows Jordan Blake as a new lead. **Pipeline** shows the deal at
   Appointment set. **Tasks** shows "Confirm the online test drive with Jordan
   Blake."
8. It ends on the calendar with the new appointment.

The new booking is inside the two-day window, so its reminder is due at once.
The sample drive is three days out, so its two-day reminder stays queued. That
is the same path a booking gets when it is made inside the lead time.

### Record it again

1. Start the app on port 5180:
   `bun run dev -- --host 127.0.0.1 --port 5180`
2. Run the recorder with the admin login. The script uses the admin to create a
   temporary workspace, records, and deletes the workspace again:

   ```sh
   PITLANE_ADMIN_EMAIL=you@example.com PITLANE_ADMIN_PASSWORD=... bun run demo:booking-reminders
   ```

3. Read the length and size in the output, then check
   `docs/demo/booking-and-reminders.mp4`.

The script drives Microsoft Edge through Playwright. Set
`DEMO_BROWSER=chrome` to use Chrome. It uses a temporary workspace and loads
the sample dealership before it records, so the shared sample workspace is
untouched and the seeded reminder is part of the run.

| Variable | Default | What it does |
| --- | --- | --- |
| `DEMO_BASE_URL` | `http://127.0.0.1:5180` | The app to record. |
| `DEMO_EMAIL` | `booking-demo@example.com` | The temporary account. |
| `DEMO_PASSWORD` | `demo-booking-1` | Its password. |
| `DEMO_BROWSER` | `msedge` | `chrome` or `msedge`. |
| `PITLANE_ADMIN_EMAIL` | empty | Admin login for setup and cleanup. Required. |
| `PITLANE_ADMIN_PASSWORD` | empty | Admin password. Required. |

If the run fails, the script prints `Recording failed: ...` and
`Last frame: <path>`. No MP4 is written. Open the frame, fix the step, and run
it again. The temporary account is removed in the same run.

## Onboarding

`onboarding.mp4` is a single screen recording of a new customer joining
Pitlane CRM: create the account, add the first lead, land on the dashboard.
It is about a minute long. A title card says "Pitlane CRM — onboarding".

`record-onboarding.mjs` rebuilds the file with a real run of the app.

### Record it again

1. Install the tools once: `bun install`.
2. Start the app on port 5180: `bun run dev -- --port 5180`.
3. Check that the host has an admin account and that sign-ups are open. On a
   fresh local database, open <http://127.0.0.1:5180> and use the setup form to
   create the admin. On a public host, set `PITLANE_SETUP_TOKEN` before you open
   it.
4. Record with the admin cleanup, so the same email works on every run:

   ```sh
   PITLANE_ADMIN_EMAIL=you@example.com PITLANE_ADMIN_PASSWORD=... bun run demo:onboarding
   ```

   Without the admin values, set a new `DEMO_EMAIL` for each run:

   ```sh
   DEMO_EMAIL=maya.chen+2@alderauto.example bun run demo:onboarding
   ```
5. Read the length and size in the output, then check
   `docs/demo/onboarding.mp4`.

The onboarding script uses `maya.chen@alderauto.example` and the password
`demo-onboarding-1`. With the admin values, it deletes that account before each
run. All names, emails and phone numbers in both videos are made up.

| Variable | Default | What it does |
| --- | --- | --- |
| `DEMO_BASE_URL` | `http://127.0.0.1:5180` | The app to record. |
| `DEMO_EMAIL` | `maya.chen@alderauto.example` | The signup email. |
| `DEMO_PASSWORD` | `demo-onboarding-1` | The signup password. |
| `DEMO_BROWSER` | `msedge` | `chrome` or `msedge`. |
| `PITLANE_ADMIN_EMAIL` | empty | Admin login for cleanup. |
| `PITLANE_ADMIN_PASSWORD` | empty | Admin password. |

If the run fails, the script saves the last frame to a `failure.png` file in
the system temp folder and prints the path.
