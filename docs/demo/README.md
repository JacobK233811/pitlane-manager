# Onboarding demo

`onboarding.mp4` is a single screen recording of a new customer joining
Pitlane CRM: create the account, add the first lead, land on the dashboard.
It is 1280x720 and about a minute long. Captions run along the bottom, and a
title card says "Pitlane CRM — onboarding".

`record-onboarding.mjs` rebuilds the file with a real run of the app. Do not
hand-edit the video.

## Record it again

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

   Without the admin values, set a new `DEMO_EMAIL` for each run instead:

   ```sh
   DEMO_EMAIL=maya.chen+2@alderauto.example bun run demo:onboarding
   ```
5. Read the length and size in the output, then check the new
   `docs/demo/onboarding.mp4`.

The script drives Microsoft Edge through Playwright, which is installed on
Windows. Set `DEMO_BROWSER=chrome` to use Chrome instead. It writes
`docs/demo/onboarding.mp4` and prints the length and size.

## Test accounts

The video signs up with `maya.chen@alderauto.example` and the password
`demo-onboarding-1`. With the admin values above, the script deletes that
account before each run. All names, emails and phone numbers in the video are
made up.

## Settings

| Variable | Default | What it does |
| --- | --- | --- |
| `DEMO_BASE_URL` | `http://127.0.0.1:5180` | The app to record. |
| `DEMO_EMAIL` | `maya.chen@alderauto.example` | The signup email. |
| `DEMO_PASSWORD` | `demo-onboarding-1` | The signup password. |
| `DEMO_BROWSER` | `msedge` | `chrome` or `msedge`. |
| `PITLANE_ADMIN_EMAIL` | empty | Admin login for cleanup. |
| `PITLANE_ADMIN_PASSWORD` | empty | Admin password for cleanup. |

If the run fails, the script saves the last frame to a `failure.png` file in
the system temp folder and prints the path.
