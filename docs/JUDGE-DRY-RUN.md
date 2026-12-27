# Judge dry run — Pitlane CRM

- **Date:** 27 December 2026
- **App:** <https://preview-ohvl--pitlane.amplify.app>
- **How:** headless Microsoft Edge through Playwright, fresh browser profile (no cookies, no cache), 1440 × 900 window, signed in with `demo@pitlane.app` / `demo1234`.
- **Scope:** read-only checks. One test lead and one test auction purchase were created and then deleted. One deal was dragged to the next stage and then moved back. The final counts match the start: 18 contacts, 29 deals, 5 auction purchases, 14 vehicles. The one-click "Open the demo workspace" button also returned 200 in a fresh session.
- **Console:** 0 errors on the signed-in pages (not counting the normal `401` from `/api/me` before sign-in).

## Result in one line

All five main flows work today. No flow failed. Two things look unfinished to a judge: the Jupiter page has no agent in the demo workspace, and the Pipeline board hides the Sold and Lost columns behind a horizontal scroll. One real accessibility bug was found in field labels and fixed in the repo (not deployed yet).

## 1. Sign in

**PASS.** The sign-in page loads with the email and password form. `demo@pitlane.app` / `demo1234` gave `POST /api/auth/login -> 200` and landed on the dashboard. The one-click demo button also works.

Screenshot: `docs/judge-dry-run/01-signin.png`

## 2. Main flows

### Add a lead — PASS

- Leads → **New lead** opens a 480 px dialog with First name, Last name, Email, Phone, Source, Vehicle of interest, Trade-in, Fleet account and Status.
- **Add lead** returned 201, showed the toast "Lead added" and opened the new lead page with the name, vehicle and "New lead" badge. Back on the lead list the new row was there.
- Looked fine. One small thing: the lead page shows **Files — "Storage not connected"** (files are off on Amplify by design). It is truthful, but it reads like an unfinished feature.
- Bug found here: the Source select got the whole option list in its screen reader name ("Source Unknown Website Facebook Autotrader CarGurus Walk-in Referral Phone call Google"), and inputs with a hint got the hint inside their name. Cause: `Field` in `src/app/components/ui.tsx` wrapped the control inside `<label>`. Fixed (see "Changes made").

Screenshots: `docs/judge-dry-run/03-new-lead-dialog.png`, `docs/judge-dry-run/04-lead-added.png`

### Move a deal — PASS

- Pipeline opens the 7-column board: New lead, Contacted, Appointment set, Showed, Negotiation, Sold, Lost. **New deal** is top right.
- Dragging "2023 Jeep Wrangler" from New lead to Contacted worked with the mouse; the card moved and `GET /api/deals` confirmed the new stage after the drop. The board moved back to New lead / position 4 during cleanup.
- Confusing: at a 1440 px window the board is wider than the page, so **Sold** and **Lost** are off-screen and need a sideways scroll. There is no visible hint that the board scrolls. A judge on a laptop may think the pipeline stops at Negotiation.

Screenshots: `docs/judge-dry-run/05-pipeline-board.png`, `docs/judge-dry-run/06-pipeline-after-drag.png`

### Open an inventory item — PASS

- Inventory loads 14 vehicles with search, status filter and 4 KPI cards.
- Clicking the first row ("2024 Mazda CX-5 Carbon Edition") opened the **Edit vehicle** dialog (560 × 626, fits the window) with every field filled. Escape closed it.

Screenshots: `docs/judge-dry-run/07-inventory-list.png`, `docs/judge-dry-run/08-inventory-item-dialog.png`

### Start an auction purchase — PASS

- Auction buys loads 5 purchases, 4 financed, with KPI cards and All / Financed / Paid in full filters.
- **Add purchase** opens a 620 px dialog. It is taller than the window at 900 px, but the body scrolls inside and the footer buttons stay visible.
- Filled Title, Auction, Lot, Hammer price 12,000, fees 800, lender NextGear; the estimate showed "$12,800 financed · 8.5% · 36 months · $404.06/mo". **Add purchase** returned 201, the toast appeared, the row showed in the list, and clicking the row opened the drawer with the full 36-payment amortization schedule and payoff date. The test purchase was deleted afterwards.

Screenshots: `docs/judge-dry-run/09-auctions-list.png`, `docs/judge-dry-run/10-auction-form.png`, `docs/judge-dry-run/11-auction-schedule.png`

### Dashboard and report — PASS

- Dashboard shows: New leads today 0, Appointments today 2 (4 unread in the inbox), Sold this month $145,500 (5 vehicles delivered), Speed to lead 8m. Below: Sold revenue area chart (last 6 months), Pipeline bars ($472,800), Today at the store, Inbox, Up next.
- No console errors or broken widgets. The Sold revenue chart has no value labels on the vertical axis, so the line shows the shape but not the dollar amounts. Not a bug, but a judge cannot read a number from the chart.
- Public `/calculator` (missed call calculator) loads and shows "What do the calls you miss cost the lot?" with live numbers.

Screenshots: `docs/judge-dry-run/02-dashboard.png`, `docs/judge-dry-run/12-dashboard-full.png`, `docs/judge-dry-run/13-calculator.png`

### Jupiter (bonus click a judge will make) — looks unfinished

- Jupiter opens on **Setup** with "Put Jupiter on the website" and a **Create the agent** button. The demo workspace has no agent and no knowledge facts, because the sample-data reset deletes `ai_agents` and `ai_knowledge` and does not seed any.
- The README and the demo video show Jupiter answering as a live receptionist, so this is the most visible gap for a judge who clicks Jupiter.

Screenshot: `docs/judge-dry-run/14-jupiter.png`

## 3. First screen

After sign-in the first screen shows the sidebar with the car-dealer sections (Dashboard, Inbox, Appointments, Leads, Pipeline, Inventory, Auction buys, Vendors, Jupiter) and the dashboard "Good morning, Demo — Here is the lot today" with today's leads, appointments, sold revenue, speed to lead, a 6-month sales chart, the pipeline by stage, today's appointments, inbox and tasks.

**One sentence:** It reads as a car dealership's daily sales and stock desk — leads, appointments, sold revenue, pipeline, inventory and auction buys in one place — and the sign-in page already says "Leads, inventory, auction buys and vendor work in one place." That is clear within five seconds.

## 4. Top three fixes, in order of harm

1. **Jupiter has no agent in the demo workspace (fixed in the seed, not deployed).** A judge who clicks Jupiter sees a setup screen, not the receptionist from the video. Now fixed: the sample-data seed adds a live Jupiter agent with four facts, so a reset brings it back. See "Jupiter seed" below. The live site gets it on the next reset after a deploy.
2. **Field labels put option text and hints into control names (fixed in code, not deployed).** Screen reader users hear a select as "Source Unknown Website Facebook Autotrader CarGurus Walk-in Referral Phone call Google" and inputs as "Password At least 8 characters." Fix: `Field` in `src/app/components/ui.tsx` now renders the label as a sibling linked by `htmlFor`, not as a wrapper, and only clones the id onto a real control. Covered by `tests/field.test.ts`.
3. **Pipeline board hides Sold and Lost at laptop width (not fixed — design).** At 1440 px the board is 1380 px wide inside a ~1150 px panel, so the last two columns need a sideways scroll with no hint. Fix options: fit the columns to the panel width, or show a scroll hint / fade on the right edge. Left alone because it is a design change.

Minor, not in the top three: "Storage not connected" under Files on a lead page; the Sold revenue chart has no dollar labels.

## 5. Changes made in the repo

- `src/app/components/ui.tsx`: `Field` label is now a sibling of the control, linked with `htmlFor`, so a select is named by its label only and hints stay out of the name. Also stops a wrapper `<span>` (Hammer price, Auction fees, Down payment, Annual rate, and others) from getting a duplicate id.
- `tests/field.test.ts`: 3 tests for the label behaviour above.
- `docs/JUDGE-DRY-RUN.md` and `docs/judge-dry-run/*.png`: this report and its 14 screenshots.

Checks: `bun run typecheck` clean; `bun test tests` 48 pass, 0 fail (45 before + 3 new). The live site was not deployed or changed. The fix is on local `main` and needs the next deploy to reach judges.

## Jupiter seed (second pass, 27 December 2026)

`src/worker/seed.ts` now seeds one live Jupiter agent for the sample dealership (name Jupiter, business name Pitlane Motors, one-line greeting, hours Mon–Sat 9:00–18:00) and four short facts: hours, trade-ins, test drives, and the cars on the lot. It sits in `seedWorkspace`, the same path as the rest of the sample data, so **Settings → Reset demo** (and the admin reset) creates it again. No existing demo rows were changed; the live workspace gets the agent on its next reset after a deploy.

To remove it: delete the `jupiterSeed` object and the `ai_agents` / `ai_knowledge` insert block in `seedWorkspace` in `src/worker/seed.ts`. In a running workspace, turn "Agent live" off and delete the four facts under Jupiter → Knowledge, or clear the sample data.

## Still needs Jacob

- Deploy the Jupiter seed and the board hint, then run **Reset demo** so the live demo workspace gets the agent; check the four facts read right to him.
- Decide on the Pipeline board width / scroll hint.
- Push and deploy the `Field` fix when convenient; until then the live app still has the long select names.
- Nothing was submitted; the demo login and demo data are back to their original state.
