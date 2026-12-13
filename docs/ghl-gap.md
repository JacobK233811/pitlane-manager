# Farming the two videos: what GoHighLevel has, what Pitlane had, what is new

Three GHL Wizard videos:

1. [Set Up GoHighLevel AI Voice Agents That Actually Convert Leads](https://youtu.be/ws_izBf3HqY) (31:57)
2. [I Built a Human Like GoHighLevel AI Chatbot in 5 Minutes (2026 Tutorial)](https://youtu.be/G5XBmvvXB4k) (38:10)
3. [Stop Pitching - Let This AI Salesman Help You Close More Deals](https://youtu.be/e5s7_zTrR7A) (14:43)

Every feature the two videos show is listed below, with what Pitlane already
did and what this build adds. The last section says what still needs a paid
provider, so nobody cancels a plan and then finds the phone is dead.

## Feature matrix

| Video feature | Pitlane before | Now |
| --- | --- | --- |
| Website chat widget with an embed code for any site | none | built: `public/pitlane-widget.js`, one script tag |
| Talk to the widget with a microphone, hear the reply | none | built: browser speech, no phone line |
| Agent name, business name, greeting, persona, goal, extra rules | none | built |
| Autopilot / suggestive / off | none | built |
| Reply delay and maximum messages per chat | none | built |
| Stop phrases ("bye") and handover phrases ("human", "manager") | none | built |
| Knowledge base: rich text and FAQ entries | none | built (text and FAQ, per workspace) |
| Knowledge base from a URL crawl | none | not built; paste the text instead |
| Appointment booking on a calendar | appointments exist | built: a public page shows real open test-drive times, books the lead and the car, and leaves a confirm task |
| A reminder before the test drive | none | built: the owner picks 2 hours, 24 hours or 48 hours; the message is queued and lands in the buyer's thread when due |
| Trigger a workflow after booking | automations exist | booking request leaves a task; no automatic sequence fire |
| Update contact fields from the chat | contact fields exist | name, phone and email are captured into a new lead |
| Human handover: agent stops, a person takes the chat | none | built: status, task, human replies in the same chat |
| Send the chat to another bot | none | not built (one agent per workspace) |
| Create a task when the agent is stuck | tasks exist | built |
| Follow up when the visitor goes quiet (up to 5 nudges) | automations exist | built, up to 5, the agent writes the words |
| Follow-up active hours and channel switching | none | hours are in the prompt; one channel only (web) |
| Conversation list with status and last message | inbox exists | built: needs a person / person handling / closed |
| Dashboard counts (chats, turns, leads, handovers) | none | built |
| Test console before going live | none | built: same engine, nothing stored |
| Thumbs up/down training and auto FAQ | none | not built; edit the facts by hand |
| Put the bot on SMS, Instagram, Facebook, WhatsApp | SMS thread list only | not built; needs those channels' APIs |
| AI voice agent on a phone number, inbound | none | not built; needs a carrier |
| Outbound calling with a form trigger, consent and opt-out | none | not built; needs a carrier and consent records |
| Voice picker (11 Labs), background sound, interruption settings | none | not built; needs a voice provider |
| Sell agents on a marketplace | vendor marketplace exists | not built |
| Analytics on calls answered, duration, transcripts | none | not built; needs calls first |
| One bot answers a blast, not all of them | none | one agent per workspace, so this cannot happen |
| A calculator that asks the dealer about calls and job value, then shows the money missed | none | built: `/calculator`, public page, no sign-in |
| The calculator turns the numbers into an ROI against the fee | none | built: recovered money over the monthly fee |
| The dealer's numbers arrive as a lead with the figures | leads exist | built: the page posts the numbers, the lead and a call task |
| A shareable page with a click to call | none | built: the calculator link from the Install tab; the chat widget gives the call button in the page |
| Self-selling demo agent that runs the calculator on a phone call | none | not built; needs a carrier. The web calculator does the same math |
| Price the service at 3 to 4 times the money recovered | none | built into the page: enter the fee and see the multiple |

## What the new build does

- **One agent per workspace.** Settings live in `ai_agents`, facts in
  `ai_knowledge`. The agent is off until the owner turns it on.
- **Public widget API.** `/api/widget/*` proves itself with a widget key, not a
  session cookie. A key can read and write only its own conversations
  (`src/worker/routes/widget.ts`).
- **Two answer paths.** With `AI_API_KEY` set, the agent calls any
  OpenAI-compatible endpoint (`AI_BASE_URL`, `AI_MODEL`). Without a key it
  answers from the knowledge base with a keyword match, so the demo and a fresh
  install work with no bill. The prompt tells the model to use only the facts
  and never invent a price or a time.
- **Lead capture.** A phone number or an email in a chat opens a contact, a
  pipeline card at New and an activity. A booking request moves the card to
  Appointment and leaves a task to confirm the time.
- **Handover.** A handover phrase, the message limit, or suggestive mode stops
  the agent, sets the chat to Needs a person, adds a task, and lets anyone on
  the desk reply. The visitor sees the human reply on the next poll.
- **Follow-ups.** Up to five nudges with a delay each. They are sent when the
  conversation is read after the delay, so no scheduler is needed.
- **Test console.** `/api/ai/test` runs the same engine and stores nothing.
- **Online booking.** Each workspace has one public booking link. The owner
  sets the open days and hours in the lot's time zone. The page offers only
  slots that do not overlap an appointment, a booked slot is written with a
  guard against a double booking, and the buyer becomes a lead with a deal at
  Appointment set and a task to confirm. Nothing leaves Pitlane, so no calendar
  provider is needed.
- **Appointment reminders.** A booking, or a hand-made appointment, queues one
  message for the buyer before the drive. The owner sets the lead time (2, 24
  or 48 hours, or off). The first look at the inbox after the due time moves
  the message into the buyer's thread, so no scheduler is needed. Canceling or
  moving the appointment cancels or moves the reminder too, and turning the
  setting off cancels what is still waiting. The words stay in Pitlane; real SMS
  and email delivery is still the next gap below.

## What still needs a third party

These are real gaps. Do not cancel GHL for these until they are covered.

1. **Phone calls, inbound and outbound.** GHL charges about $0.137 a minute, or
   $97 a month for unlimited voice, and it owns the number, the speech-to-text,
   the voice and the consent checks. Pitlane has none of that. The next step is
   a carrier such as Twilio or Telnyx plus a speech provider, and a reviewer for
   the outbound rules (consent, opt-out, identity checks).
2. **Real SMS and email delivery.** Pitlane's inbox stores threads and shows
   what was sent; it does not hand a message to a carrier. Appointment
   reminders are queued and released into that thread, so a person still sends
   the last step.
3. **Instagram, Facebook and WhatsApp.** Each needs its own app review and
   token.
4. **Calendar sync and one calendar per salesperson.** Pitlane has its own live
   booking page and calendar. It does not read Google or Outlook free/busy, and
   it keeps one calendar per workspace, not one per salesperson.
5. **A crawl of a website URL.** Paste the text today; a crawler is a small
   job on top of the knowledge table.
6. **A phone agent that runs the calculator on a live call.** The third video
   is this, spoken. Pitlane runs the same arithmetic on a web page; a spoken
   version needs the carrier from point 1.

## Cost

- GHL: a monthly plan, plus AI usage, plus voice minutes ($0.137 a minute, or
  $97 a month unlimited on the video's numbers).
- Pitlane: the Amplify free plan holds a store of this size. The only new
  bill is AI tokens, and only when `AI_API_KEY` is set. Without a key the
  agent answers from the facts for nothing.

## To go live

1. Open **Jupiter**, create the agent, add the facts (stock, hours,
   financing, trade-ins), then switch **Agent live** on.
2. Copy the embed code from the **Install** tab and paste it before `</body>`
   on any site. The same tab has the **calculator link** to send a dealer.
3. Add `AI_API_KEY` (and `AI_BASE_URL`, `AI_MODEL` if not OpenAI) to the host
   to move from keyword answers to model answers.
4. Test in the panel on the Setup tab. Every weak answer is a missing fact.
