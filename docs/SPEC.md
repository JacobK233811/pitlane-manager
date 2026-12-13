# Pitlane CRM — what it does today

This is the working spec for the person who keeps Pitlane running. It
describes the product as the code behaves now, not as it should behave later.
Each area has the same four parts: what the owner does, what the system does,
what can go wrong, and the rule the code follows.

If this file and the code disagree, the code is right. Update this file after a
change. Last reviewed: 13 December 2026.

## The shared model

- One login is one workspace. Every table row has `owner_sub`, and every
  private query binds the session user's id. A row from another workspace is
  invisible and looks missing (`404` or an empty list).
- Roles are `admin`, `owner` and `demo`. Only `admin` reaches `/api/admin/*`.
  The server checks the role; the hidden sidebar link is not the guard.
- Every `/api/*` route needs a session, except `/api/auth/*`, `/api/health`,
  the keyed widget (`/api/widget/*`) and the keyed booking page
  (`/api/public/booking/*`).
- The app is an Astro page plus a React app. All data goes through `/api/*`.
  The Worker (local D1) and the Amplify path (Postgres through
  `src/worker/pg.ts`) use the same Hono app and the same SQL shape.
- The schema lives in `src/worker/db.ts`. `migrations/` holds the Postgres
  copy, and `bun run check:schema` fails when the two drift.

## 1. Contacts (the Leads screen)

**Where:** page `src/app/pages/Contacts.tsx`, detail
`src/app/pages/ContactDetail.tsx`, form in `src/app/components/forms.tsx`
(`ContactForm`). Route `src/worker/routes/contacts.ts`, mounted at
`/api/contacts` in `src/worker/index.ts`.

**What the owner does:** searches by name, email or company, filters by
status, sorts by activity or name, and moves through pages of 25. The owner
adds a lead, edits it, opens the detail page (activities, deals, files), and
can delete the lead.

**What the system does:** requires a first name. Trims and caps the fields
(80 for names and title, 160 for email, 40 for phone, 120 for interest and
trade-in). Accepts only the eight known sources; any other value becomes
empty. Accepts only the four known statuses; any other value becomes `lead`.
Writes a `created` activity when the lead is added. Search removes `%` and `_`
so a search cannot act as a wildcard. Delete removes the file rows and the
stored files, the activities and the contact, cancels pending reminders, and
sets `contact_id` to null on the lead's deals and tasks.

**What can go wrong:**

- An empty first name returns `400 First name is required.`
- Two leads can share an email or phone. There is no unique check and no merge.
- Deleting a lead keeps its appointments. The appointment keeps the old
  contact id, the join finds nothing, and the row shows `No customer`.
- A wrong or foreign `companyId` is stored as sent. The company join then
  shows no company; no other workspace's data is exposed.
- Paging is fixed at 25. A very large list is slow to search because the count
  query runs on every page.

**Rule the code follows:** every read and write is scoped by `owner_sub`; a
first name is required; deleting a lead detaches its deals and tasks and keeps
its appointments.

## 2. Deals (the Pipeline screen)

**Where:** page `src/app/pages/Deals.tsx`, form in
`src/app/components/forms.tsx` (`DealForm`). Route
`src/worker/routes/deals.ts` at `/api/deals`.

**What the owner does:** switches between the board and the list, drags a card
between stages, adds a deal in a column, edits a deal, opens the drawer for
notes and files, and deletes a deal.

**What the system does:** uses the seven stages in `src/shared/types.ts`
(New lead, Contacted, Appointment set, Showed, Negotiation, Sold, Lost).
Requires a title (120 characters). Rounds `value` and `tradeInValue` to a whole
number of dollars and stops them below zero. An unknown stage becomes `new` on
create; on edit the current stage is kept. Stores a `position` for board order.
Writes a `created` activity on create and a `stage` activity on a stage change
("Moved from X to Y"). Delete removes the deal's files and activities and sets
`deal_id` to null on its tasks.

**What can go wrong:**

- An empty title returns `400 Title is required.`
- Two deals can have the same title. There is no unique check.
- A card dragged to Sold does not set `close_date` and does not change a
  vehicle's status. The dashboard counts sold money by `close_date`, so a sold
  card without a close date is missing from the monthly total.
- Deleting a lead leaves the deal on the board with no contact. The card keeps
  its title and value.
- Values are whole dollars. There is no cents field and no currency field.

**Rule the code follows:** a deal must have a known stage and a title; every
stage move writes an activity; the board order is stored, not computed from
the title.

## 3. Inbox

**Where:** page `src/app/pages/Inbox.tsx`. Routes in
`src/worker/routes/dealer.ts`: `GET/POST /api/inbox`, `GET/PATCH
/api/inbox/:id`, `POST /api/inbox/:id/messages`.

**What the owner does:** searches threads, opens a thread, reads the history,
sends a reply, and starts a new message to a lead.

**What the system does:** opening a thread sends `PATCH /api/inbox/:id` and
sets `unread = 0`. A reply inserts an outbound message, sets the conversation
to read, updates the contact's last activity, and writes an activity. A new
message creates a conversation, a message and an activity. The channel is
`sms` or `email`. The inbox list and thread reads call
`releaseDueReminders` before they return, so a due reminder appears on the
first look.

**What can go wrong:**

- **Nothing leaves Pitlane.** A sent message is a database row. There is no
  SMS or email carrier and no delivery status. A person must still send the
  message from a phone or mail client.
- Starting a new message always creates a new conversation. The same buyer and
  channel can have two threads.
- An empty body returns `400 Write a message.` A missing contact returns
  `400 Choose a lead.` A thread from another workspace returns `404 Not found.`
- The unread badge is per conversation. A reminder released into a thread does
  not change the unread count.
- Search removes `%` and `_`, so a literal wildcard cannot be searched.
- The list returns at most 100 threads. There is no pagination.

**Rule the code follows:** every read and write is scoped by `owner_sub`; an
outgoing message only writes local rows; opening a thread marks it read.

## 4. Appointments

**Where:** page `src/app/pages/Appointments.tsx`. Routes in
`src/worker/routes/dealer.ts`: `GET/POST /api/appointments`,
`PATCH/DELETE /api/appointments/:id`. The reminder hooks live in
`src/worker/reminders.ts`.

**What the owner does:** sees today's count, the next seven days and the
no-shows, then a day group for each upcoming appointment. The owner creates a
test drive, delivery, service visit or call; edits it; marks it confirmed,
showed, no-show or canceled; deletes it; and opens the booking link dialog.

**What the system does:** requires a start time in milliseconds. Clamps the
duration to 15–480 minutes (the form offers 15–90). Accepts the four kinds and
five statuses; an unknown kind becomes `test_drive`, an unknown status becomes
`scheduled`. Edit keeps every field that the request leaves out. Create and
edit queue a reminder. Delete removes the appointment's reminders. The form
sends the browser's time zone so a hand-made reminder can name the right local
time.

**What can go wrong:**

- A hand-made appointment does not check for an overlap. Two drives can sit on
  the same time. Only the public booking guards the slot.
- The form builds the instant from the browser's date and time. A user in a
  different zone enters their own local time. The reminder uses the booking
  page's zone; without a booking page it uses the browser hint, or leaves the
  clock time out.
- Editing a future drive cancels and queues its reminder again. If the drive is
  already inside the reminder window, the new reminder can become due at once.
- A bogus `contactId` is stored and shows as `No customer`; there is no check
  that the contact belongs to the workspace.
- Status changes and deletes do not write an activity.
- There is no calendar sync. An appointment exists only in Pitlane.

**Rule the code follows:** kind and status come from fixed lists; every
appointment has a start and a length; one reminder waits per appointment and
start time; delete cleans the reminders.

## 5. Booking link

**Where:** the dialog in `src/app/pages/Appointments.tsx`, the public page
`src/app/pages/Booking.tsx`, the math in `src/shared/booking.ts`, and the routes
in `src/worker/routes/booking.ts`. Endpoints: `GET/PUT /api/booking` for the
owner and `GET/POST /api/public/booking/:token` for the public. The app path is
`/book/:token`.

**What the owner does:** creates one link per workspace. Sets whether the page
takes bookings, the open weekdays, open and close times, slot length, how many
days ahead to show, how much notice is needed, and the lot's time zone. Copies
or opens the link. The reminder lead time is a workspace setting, set in
Settings at any time, before or after the link exists. The dialog shows the
value and does not save it.

**What the system does:** makes a random UUID token. Validates the IANA time
zone, requires at least one weekday, and requires the closing time to leave
room for one slot. Clamps the other values. The public page builds each open
slot in the lot's zone, removes slots that overlap an appointment or fall
inside the notice time, and returns the next days. A booking must be exactly
one of those slots. The insert is guarded with `NOT EXISTS` against an
overlapping appointment, so two buyers cannot take one slot. The booking
matches a lead by email or phone. It creates a lead if none exists, opens a deal
at Appointment set (or moves a new/contacted deal forward, or leaves a later
deal alone), writes an activity, adds a confirm task due in two hours, and
queues the reminder.

**What can go wrong:**

- No settings row: the public page returns `404 This booking page does not
  exist.` A closed page returns `404` on the read and `403` on the write.
- A slot taken between the page load and the submit returns `409 That time is
  no longer open. Pick another one.` or `That time was just taken. Pick another
  one.`
- An empty name, or no phone and no email, returns `400`.
- An unknown car returns `400 Pick a car from the list.`
- The lead match uses email **or** phone. A shared family phone can attach a
  booking to the wrong person.
- The rate limit is six bookings per IP per ten minutes, or thirty when the
  host gives no IP. It lives in memory per isolate, so a restart clears it and
  two instances count separately.
- Only the 50 newest available vehicles are offered. Older stock does not
  appear in the car list.
- There is no calendar provider. A booking is real only inside Pitlane.
- The token is the only key. Anyone with the link can read the open times and
  add a booking, but cannot read buyer data.

**Rule the code follows:** the public page can read availability and add one
booking, nothing else; every booking is checked twice (page and guarded
insert); every booking belongs to the token's workspace.

## 6. Reminders

**Where:** `src/worker/reminders.ts`, the plan and labels in
`src/shared/booking.ts` (`REMINDER_OPTIONS`, `planReminder`, `reminderLabel`),
the settings save in `src/worker/routes/workspace.ts`, the control in
`src/app/pages/Settings.tsx`, the hooks in `src/worker/routes/dealer.ts` and
`src/worker/routes/workspace.ts`, and the bell in
`src/app/pages/Appointments.tsx`.

**What the owner does:** picks No reminder, 2 hours, 1 day or 2 days before in
**Settings → Reminders**, including before a booking link exists. The Booking
link dialog shows the value read-only and does not save it. The owner sees
`Reminder <day> <time>` on the appointment row and reads the message in the
buyer's thread.

**What the system does:** stores the lead time in
`workspaces.reminder_hours`; a new workspace starts at 24 hours. Settings saves
it with `PATCH /api/workspace`, so no booking link is needed. The owner's
booking dialog reads that workspace value. A change cancels every pending
reminder and requeues future appointments, or cancels them when the value is
0. The reminder queue then reads the same workspace value. A reminder is queued
when an appointment is created or moved. Due time is `max(now, start - hours)`, so a drive inside the window gets
the message at once. Uses the phone for SMS, else the email. The body names the
buyer, the lot, the car, and the local date and time. The inbox and overview
release due rows: claim the row, find or create the conversation, insert the
message, and update the contact's last activity. The body names the buyer, the
lot, the car when one is chosen, and the local date and time. The row is sent
once per appointment and start time. Delete removes the row; cancel or a contact delete
cancels a pending row. Turning the setting off cancels every pending row.
Changing the lead time cancels and requeues every future appointment.

**What can go wrong:**

- **No message is delivered.** The reminder waits in the app for a person to
  send. There is no SMS or email provider.
- A lead with no phone and no email gets no reminder.
- The release happens on read. If nobody opens the inbox or the dashboard, the
  message waits past its due time.
- The row is claimed before the message is inserted. If the database write
  fails after the claim, the row looks sent but the thread has no message.
  There is no retry.
- The setting is one value for the workspace, not one per booking link. A new
  workspace starts at `24 hours (default)`, and Settings can change it before
  or after a link exists. The Booking link dialog only shows it.
- Loading the sample data seeds one pending reminder on the test drive three
  days out, using the workspace lead time. With reminders off, it seeds none.
- A drive that moves after its reminder went out gets a second reminder for the
  new time. That is correct for the buyer, but it is two messages.
- Canceled rows stay in the table. Nothing deletes them, so the table grows
  with every edit.
- A reminder body uses the booking page's zone. Without a booking page, the
  appointment's browser zone is used at queue time; without either, the clock
  time is left out instead of guessed.

**Rule the code follows:** one reminder per appointment per start time; a sent
reminder is not sent again; release only on read; no scheduler.

## 7. Settings and the Admin page

**Where:** page `src/app/pages/Settings.tsx` and `src/app/pages/Admin.tsx`.
Routes `src/worker/routes/workspace.ts` and `src/worker/routes/admin.ts`.
Endpoints: `PATCH /api/workspace`, `POST /api/workspace/reset`, `DELETE
/api/workspace/data`; admin `GET/POST /api/admin/users`, `PATCH/DELETE
/api/admin/users/:id`, `POST /api/admin/users/:id/password`, `POST
/api/admin/demo/reset`.

**What the owner does:** renames the workspace, changes the password, sets
the reminder lead time at any time, signs out, loads the sample data, or clears
the workspace. An admin creates
accounts, disables or enables them, changes roles, sets a password, deletes an
account, and resets the shared demo.

**What the system does:** requires a workspace name of 1–60 characters.
`PATCH /api/workspace` accepts a name, a reminder lead time, or both. The lead
time must be one of 0, 2, 24 or 48 hours; 0 cancels waiting reminders, and any
other change requeues future appointments. `/api/me` returns the workspace lead
time. Load sample data clears the CRM rows and seeds the sample dealership,
including one pending reminder for the test drive three days out at the
workspace's lead time (none when it is off). Clear deletes
the CRM rows in `clearWorkspace` (companies, contacts, deals, tasks, activities,
files, vehicles, appointments, reminders, conversations, messages, reviews,
automations, auction purchases and vendor work) and sets `seeded_at` to the
current time, so the next `/api/me` leaves the workspace empty. It deletes the
AI records and every stored object under the workspace prefix in R2, including
attachments, contact avatars and orphaned uploads. It keeps the booking settings,
the reminder lead time and the workspace row, so the public booking link stays
live and the owner's setting is unchanged. Deleting a user
does the same, then deletes the booking settings, the sessions, the workspace
row and the user. A password change signs out the other sessions. An admin cannot
demote, disable or delete their own account, and the last active admin is
protected.

**What can go wrong:**

- Reset and clear cannot be undone. The confirmation says so.
- The shared demo has one workspace. Anyone with the demo login can change it,
  and only an admin can reset it.
- The Connections panel shows "File storage — Not part of this preview" even
  when the binding exists.

**Rule the code follows:** destructive actions ask for confirmation; every
workspace query is scoped by the session; admin actions are checked on the
server, not only in the UI.

## 8. Authentication

**Where:** pages `src/app/pages/SignIn.tsx` (sign in, sign up, first-run setup).
Routes `src/worker/routes/auth.ts`; the core is `src/worker/auth.ts`; shared
constants in `src/shared/auth.ts`; password rules in
`src/shared/password.ts`. Endpoints: `GET /api/auth/status`, `POST
/api/auth/setup`, `/login`, `/signup`, `/demo`, `/password`, `/logout`.

**What the owner does:** signs in with email and password, creates an account,
opens the one-click demo, or creates the first admin on a fresh host. In
Settings the owner changes the password or signs out.

**What the system does:** hashes passwords with PBKDF2-SHA-256, 100,000
iterations and a 16-byte salt. Makes a 32-byte random session token; the
database stores only its SHA-256 hash. Sets an `httpOnly`, `SameSite=Lax`
cookie for 30 days, with `Secure` on HTTPS. Refuses the ninth wrong password
for one email and address in ten minutes with `429`. Checks the `Origin` on
mutations. Refuses a disabled account even with a valid session. A password
change deletes every other session. Roles are `admin`, `owner` and `demo`.
Sign-ups can be closed with `PITLANE_SIGNUPS=closed`; the demo can be removed
with `DEMO_LOGIN=off`. A public host needs `PITLANE_SETUP_TOKEN` for the first
admin; localhost does not.

**What can go wrong:**

- There is no email reset. An admin must set a new password.
- There is no email verification. Any address can create an account.
- The demo login is shared by design. Anyone with the link sees and changes the
  same data.
- If the session cookie is lost, the user must sign in again.
- The login throttle is in memory per isolate. A restart clears it, and two
  instances count separately.
- A request with no `Origin` header (curl, a health check) passes the origin
  check. A request with a different `Origin` is refused.
- The first-run setup is open on localhost without a token. On a public host,
  it is closed until `PITLANE_SETUP_TOKEN` is set.
- There is no two-factor login.

**Rule the code follows:** every private route needs a session (`/api/health`
is the only public read); every query is scoped by the session's user id; the
server checks the admin role; the plain password is never stored or logged.

## Test coverage today

`bun test tests` runs 36 tests across five files: `tests/auth.test.ts`,
`tests/booking.test.ts`, `tests/calculator.test.ts`, `tests/reminders.test.ts`
and `tests/workspace.test.ts`. They cover the password hash and auth guard, the
booking slot math and time zones, the reminder plan and labels, the reminder
lifecycle against real SQLite (queue, release, no duplicate, reschedule,
unread, delete), the clear and reload rule, the clear and user-delete cleanup
of rows and R2 objects (attachments, avatars and orphaned uploads, plus the
booking settings that survive Clear), and the missed-call calculator. The route handlers and the
React pages have no automated tests. They are checked by typecheck, the schema
check and a manual run.
