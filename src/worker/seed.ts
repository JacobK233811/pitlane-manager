import { BOOKING_DEFAULTS } from '../shared/booking'
import type { ContactStatus, DealStage, VehicleStatus } from '../shared/types'
import { hueFor, id } from './db'

const DAY = 86_400_000
const HOUR = 3_600_000

// Sample data for a used and new car dealership: inventory, buyers, deals,
// conversations, appointments, follow-up sequences and reviews.

const companies = [
  { name: 'Lakeview Property Group', domain: 'lakeviewpg.com', industry: 'Fleet', size: '50 to 200', location: 'Spokane, WA' },
  { name: 'Cedar Ridge Plumbing', domain: 'cedarridgeplumbing.com', industry: 'Trades', size: '10 to 50', location: 'Boise, ID' },
  { name: 'Northside Dental Studio', domain: 'northsidedental.co', industry: 'Healthcare', size: '10 to 50', location: 'Portland, OR' },
]

type VehicleSeed = [string, number, string, string, string, string, string, number, number, number, VehicleStatus, string, number]
const vehicles: VehicleSeed[] = [
  // stock, year, make, model, trim, body, color, price, cost, mileage, status, location, daysOnLot
  ['STK-4101', 2024, 'Ford', 'F-150', 'XLT', 'Truck', 'Oxford White', 52480, 47900, 12, 'available', 'Front lot', 18],
  ['STK-4102', 2023, 'Toyota', 'RAV4', 'XLE', 'SUV', 'Blueprint', 31900, 28400, 21400, 'available', 'Front lot', 32],
  ['STK-4103', 2022, 'Honda', 'Civic', 'EX', 'Sedan', 'Sonic Gray', 24750, 21800, 28900, 'pending', 'Front lot', 41],
  ['STK-4104', 2024, 'Chevrolet', 'Silverado', 'LT', 'Truck', 'Summit White', 49995, 45600, 9, 'available', 'Front lot', 12],
  ['STK-4105', 2023, 'Jeep', 'Wrangler', 'Sport', 'SUV', 'Firecracker Red', 38400, 34600, 18500, 'available', 'Display', 54],
  ['STK-4106', 2021, 'Tesla', 'Model 3', 'Long Range', 'Sedan', 'Pearl White', 28900, 25400, 34700, 'available', 'Back lot', 26],
  ['STK-4107', 2023, 'Hyundai', 'Elantra', 'SEL', 'Sedan', 'Fluid Metal', 21450, 18800, 15200, 'sold', 'Delivery bay', 61],
  ['STK-4108', 2022, 'Ram', '1500', 'Big Horn', 'Truck', 'Diamond Black', 36200, 32800, 31200, 'available', 'Front lot', 78],
  ['STK-4109', 2024, 'Kia', 'Telluride', 'EX', 'SUV', 'Ebony Black', 42750, 38900, 6, 'pending', 'Showroom', 9],
  ['STK-4110', 2023, 'Subaru', 'Outback', 'Premium', 'Wagon', 'Autumn Green', 29300, 26100, 24100, 'available', 'Display', 37],
  ['STK-4111', 2022, 'BMW', 'X3', 'xDrive30i', 'SUV', 'Alpine White', 37850, 33900, 29800, 'in_service', 'Service bay', 66],
  ['STK-4112', 2024, 'Mazda', 'CX-5', 'Carbon Edition', 'SUV', 'Polymetal Gray', 33400, 29700, 11, 'available', 'Showroom', 7],
  ['STK-4113', 2021, 'Nissan', 'Altima', 'SV', 'Sedan', 'Gun Metallic', 18700, 15900, 41200, 'available', 'Back lot', 89],
  ['STK-4114', 2023, 'Volkswagen', 'Tiguan', 'SE', 'SUV', 'Deep Black', 27650, 24800, 19800, 'sold', 'Delivery bay', 70],
]

type PersonSeed = [string, string, string, string, string, ContactStatus, number]
const people: PersonSeed[] = [
  // first, last, source, vehicle of interest, trade-in, status, company index (-1 = none)
  ['Marcus', 'Whitfield', 'facebook', '2024 Ford F-150 XLT', '2016 Chevrolet Silverado', 'active', -1],
  ['Priya', 'Raman', 'website', '2023 Toyota RAV4 XLE', 'None', 'active', -1],
  ['Derek', 'Boyle', 'walk-in', '2022 Honda Civic EX', '2014 Toyota Corolla', 'customer', -1],
  ['Sasha', 'Kim', 'autotrader', '2024 Chevrolet Silverado LT', '2018 Ford F-150', 'active', -1],
  ['Luis', 'Ortega', 'cargurus', '2023 Jeep Wrangler Sport', 'None', 'lead', -1],
  ['Nadia', 'Haddad', 'referral', '2021 Tesla Model 3 Long Range', '2017 Nissan Leaf', 'customer', -1],
  ['Chris', 'Dalton', 'google', '2023 Hyundai Elantra SEL', 'None', 'customer', -1],
  ['Regina', 'Foster', 'phone', '2022 Ram 1500 Big Horn', '2013 Dodge Ram 1500', 'active', -1],
  ['Owen', 'Park', 'website', '2024 Kia Telluride EX', '2019 Honda Pilot', 'customer', -1],
  ['Hailey', 'Nguyen', 'facebook', '2023 Subaru Outback Premium', 'None', 'lead', -1],
  ['Trevor', 'Banks', 'walk-in', '2022 BMW X3 xDrive30i', '2018 Audi Q5', 'active', -1],
  ['Marta', 'Silva', 'autotrader', '2024 Mazda CX-5 Carbon Edition', 'None', 'active', -1],
  ['Dana', 'Whitmore', 'referral', '2021 Nissan Altima SV', 'None', 'churned', -1],
  ['Ellis', 'Gray', 'website', '2023 Volkswagen Tiguan SE', '2015 Subaru Forester', 'customer', -1],
  ['Rob', 'Sandoval', 'phone', '2024 Ford F-150 XLT', 'None', 'lead', 0],
  ['Tara', 'Lindqvist', 'facebook', '2023 Toyota RAV4 XLE', '2020 Toyota Camry', 'active', 1],
  ['Ben', 'Okafor', 'walk-in', '2024 Chevrolet Silverado LT', '2017 GMC Sierra', 'lead', 2],
  ['Whitney', 'Cole', 'google', '2021 Tesla Model 3 Long Range', 'None', 'lead', -1],
]

type DealSeed = [number, number, DealStage, number, number]
const dealSeeds: DealSeed[] = [
  // vehicle index, contact index, stage, trade value, close offset days
  [0, 0, 'contacted', 9500, 14],
  [1, 1, 'appointment', 0, 8],
  [2, 2, 'sold', 5200, -3],
  [3, 3, 'negotiation', 16000, 5],
  [4, 4, 'new', 0, 21],
  [5, 5, 'sold', 7200, -11],
  [6, 6, 'sold', 0, -19],
  [7, 7, 'showed', 6100, 6],
  [8, 8, 'sold', 14000, -6],
  [9, 9, 'new', 0, 24],
  [10, 10, 'showed', 12500, 10],
  [11, 11, 'contacted', 0, 16],
  [12, 12, 'lost', 0, -8],
  [13, 13, 'sold', 4800, -25],
  [0, 14, 'new', 0, 27],
  [1, 15, 'appointment', 8300, 3],
  [3, 16, 'contacted', 11500, 19],
  [5, 17, 'negotiation', 0, 7],
]

const noteBodies = [
  'Left a voicemail and sent the truck photos by text.',
  'Wants to see the RAV4 on Saturday morning. Confirmed 10:00.',
  'Trade appraisal came in lower than they hoped. Offered to split the gap.',
  'Test drive went well. They asked about the extended warranty.',
  'Credit application started. Waiting on proof of income.',
  'Out of town until next week. Follow up on Thursday.',
  'Financing approved at 5.9 percent for 60 months.',
  'Asked for the out-the-door price by email.',
  'Comparing us with the Toyota store across town.',
  'Delivery booked. Detail and full tank before pickup.',
  'Called about the recall on their current vehicle.',
  'Wants a tow package added before pickup.',
  'Sent a video walkaround of the Telluride.',
  'No answer on the second call. Try the SMS sequence.',
]

const taskTitles = [
  'Call Marcus about the F-150 trade number',
  'Send RAV4 out-the-door quote',
  'Confirm Saturday test drive',
  'Order tow package for the Silverado',
  'Chase proof of income from the Park deal',
  'Schedule detail for the Telluride delivery',
  'Follow up on the Wrangler lead',
  'Send review request after delivery',
]

const conversations: { contact: number; channel: 'sms' | 'email'; unread: number; offsetMin: number; subject?: string; messages: [('in' | 'out'), string][] }[] = [
  {
    contact: 0,
    channel: 'sms',
    unread: 2,
    offsetMin: 24,
    messages: [
      ['out', 'Hi Marcus, this is Alex at Pitlane Motors. The F-150 XLT you asked about is still available. Want to see it today?'],
      ['in', 'Possibly. What can you do on my Silverado trade?'],
      ['out', 'Send me the VIN and mileage and I will get you a number within the hour.'],
      ['in', 'Sent. It has 118k miles and new tires.'],
      ['in', 'Also, does it have the tow package?'],
    ],
  },
  {
    contact: 1,
    channel: 'sms',
    unread: 0,
    offsetMin: 95,
    messages: [
      ['out', 'Hi Priya, your RAV4 appointment is set for Saturday at 10. Reply YES to confirm.'],
      ['in', 'Yes, see you then.'],
      ['out', 'Great. Bring your licence and proof of insurance.'],
    ],
  },
  {
    contact: 3,
    channel: 'sms',
    unread: 1,
    offsetMin: 180,
    messages: [
      ['in', 'What is the best price on the Silverado LT?'],
      ['out', 'The listed price is 49,995. With your trade we can look at the payment too.'],
      ['in', 'I need to stay under 700 a month.'],
    ],
  },
  {
    contact: 8,
    channel: 'email',
    unread: 0,
    subject: 'Your Telluride delivery',
    offsetMin: 300,
    messages: [
      ['out', 'Hi Owen, your Telluride is detailed and ready for pickup on Friday at 4.'],
      ['in', 'Perfect. Can you send the final paperwork ahead of time?'],
      ['out', 'Attached. Sign at the desk on Friday and we are done.'],
    ],
  },
  {
    contact: 9,
    channel: 'sms',
    unread: 3,
    offsetMin: 55,
    messages: [
      ['in', 'Is the Outback still on the lot?'],
      ['in', 'And does it have heated seats?'],
      ['in', 'Hello?'],
    ],
  },
  {
    contact: 7,
    channel: 'sms',
    unread: 0,
    offsetMin: 1440,
    messages: [
      ['out', 'Hi Regina, did you get a chance to look at the Ram photos?'],
      ['in', 'Yes. I want to drive it tomorrow afternoon.'],
      ['out', 'Booked for 2 pm. See you then.'],
    ],
  },
]

const automations = [
  {
    name: 'Speed to lead',
    trigger: 'new_lead',
    active: true,
    runs: 412,
    replies: 168,
    steps: [
      { channel: 'sms' as const, delayHours: 0, body: 'Hi {{first_name}}, this is {{rep}} at Pitlane Motors. You asked about the {{vehicle}}. Is now a good time to chat?' },
      { channel: 'wait' as const, delayHours: 1, body: '' },
      { channel: 'sms' as const, delayHours: 1, body: 'Still interested in the {{vehicle}}? I can hold it for a test drive today.' },
      { channel: 'wait' as const, delayHours: 23, body: '' },
      { channel: 'email' as const, delayHours: 24, body: 'Here is the full listing, the CarFax and our current incentives for the {{vehicle}}.' },
    ],
  },
  {
    name: 'Appointment reminder',
    trigger: 'appointment_booked',
    active: true,
    runs: 187,
    replies: 121,
    steps: [
      { channel: 'sms' as const, delayHours: 0, body: 'You are booked for {{time}}. Reply YES to confirm your visit.' },
      { channel: 'wait' as const, delayHours: 20, body: '' },
      { channel: 'sms' as const, delayHours: 20, body: 'See you tomorrow at {{time}}. Bring your licence and insurance.' },
    ],
  },
  {
    name: 'No-show recovery',
    trigger: 'no_show',
    active: true,
    runs: 64,
    replies: 22,
    steps: [
      { channel: 'sms' as const, delayHours: 0, body: 'Sorry we missed you today. Want to pick another time this week?' },
      { channel: 'wait' as const, delayHours: 48, body: '' },
      { channel: 'sms' as const, delayHours: 48, body: 'The {{vehicle}} is still here. I can hold it until Friday.' },
    ],
  },
  {
    name: 'Review request',
    trigger: 'vehicle_delivered',
    active: true,
    runs: 96,
    replies: 58,
    steps: [
      { channel: 'wait' as const, delayHours: 2, body: '' },
      { channel: 'sms' as const, delayHours: 2, body: 'Thanks for buying from Pitlane. If the delivery was smooth, a quick Google review helps our team a lot: {{review_link}}' },
    ],
  },
  {
    name: 'Service reminder',
    trigger: 'service_due',
    active: false,
    runs: 0,
    replies: 0,
    steps: [
      { channel: 'email' as const, delayHours: 0, body: 'Your first service is due. Book online and we will have it ready in an hour.' },
      { channel: 'wait' as const, delayHours: 72, body: '' },
      { channel: 'sms' as const, delayHours: 72, body: 'Reminder: your service is due. Want me to book you in this week?' },
    ],
  },
]

const reviews = [
  { contact: 5, rating: 5, body: 'Alex made the Model 3 handover easy. No pressure, fair trade number.', source: 'google' as const, status: 'replied' as const, daysAgo: 4 },
  { contact: 8, rating: 5, body: 'Second car from this store. The Telluride was ready early.', source: 'google' as const, status: 'received' as const, daysAgo: 1 },
  { contact: 6, rating: 4, body: 'Good deal on the Elantra. Paperwork took longer than expected.', source: 'facebook' as const, status: 'received' as const, daysAgo: 6 },
  { contact: 2, rating: 5, body: 'Straight answers on my trade. I would come back.', source: 'google' as const, status: 'replied' as const, daysAgo: 13 },
  { contact: 13, rating: 5, body: 'The Tiguan was spotless and the finance office was quick.', source: 'yelp' as const, status: 'replied' as const, daysAgo: 21 },
  { contact: 12, rating: 2, body: 'Nobody called me back after my test drive.', source: 'google' as const, status: 'received' as const, daysAgo: 9 },
]

// Jupiter, the AI receptionist, is part of the sample dealership. The agent is
// live and has a few facts from the Pitlane Motors story, so a reset brings it
// back and the Jupiter page works before anyone clicks "Create the agent".
// To remove it, delete this object and the ai_agents / ai_knowledge inserts in
// seedWorkspace below.
export const jupiterSeed: {
  name: string
  businessName: string
  greeting: string
  personality: string
  goal: string
  extraInfo: string
  hours: string
  responseDelaySec: number
  maxMessages: number
  stopPhrases: string[]
  handoverPhrases: string[]
  followUps: { delayMinutes: number; body: string }[]
  facts: { kind: 'faq' | 'text'; title: string; question: string | null; body: string }[]
} = {
  name: 'Jupiter',
  businessName: 'Pitlane Motors',
  greeting: 'Hi, this is Jupiter at Pitlane Motors. Looking for a car, or do you have a question?',
  personality: 'Friendly, direct and patient. Short replies, no pushy sales talk.',
  goal: 'Book test drives and answer questions about the cars on the lot.',
  extraInfo: 'Never quote a payment or a final price. Ask for a name and a phone number before a visit.',
  hours: 'Mon-Sat 9:00-18:00',
  responseDelaySec: 8,
  maxMessages: 15,
  stopPhrases: ['bye', 'goodbye', 'have a nice day'],
  handoverPhrases: ['human', 'person', 'manager', 'call me'],
  followUps: [{ delayMinutes: 60, body: '' }],
  facts: [
    {
      kind: 'faq',
      title: 'Hours',
      question: 'What are your hours?',
      body: 'We are open Monday to Saturday, 9:00 to 18:00. The lot is closed on Sunday.',
    },
    {
      kind: 'faq',
      title: 'Trade-ins',
      question: 'Do you take trade-ins?',
      body: 'Yes. We take trade-ins. Send the year, make, model and mileage, and the team will give you a number within the hour.',
    },
    {
      kind: 'faq',
      title: 'Test drives',
      question: 'Can I book a test drive?',
      body: 'Yes. Tell us which car you want to drive and a day and time that works for you, and we will hold the car for you.',
    },
    {
      kind: 'text',
      title: 'Cars on the lot',
      question: 'What cars do you have on the lot?',
      body: 'We stock trucks, SUVs and sedans at our Spokane lot, including the 2024 Ford F-150 XLT, the 2023 Toyota RAV4 XLE and the 2023 Jeep Wrangler Sport. Ask about any car on the lot and we will check that it is still available.',
    },
  ],
}

export async function seedWorkspace(db: D1Database, owner: string) {
  const t = Date.now()
  // Mark the workspace unseeded before the inserts. If a seed fails part-way,
  // the next open retries instead of showing a half-filled workspace.
  await db.prepare(`UPDATE workspaces SET seeded_at = NULL WHERE owner_sub = ?`).bind(owner).run()
  const workspace = await db
    .prepare(`SELECT reminder_hours FROM workspaces WHERE owner_sub = ?`)
    .bind(owner)
    .first<{ reminder_hours: number }>()
  const reminderSettingHours = Number(workspace?.reminder_hours ?? BOOKING_DEFAULTS.reminderHours)
  const statements: D1PreparedStatement[] = []

  const companyIds = companies.map(() => id())
  companies.forEach((c, i) => {
    statements.push(
      db
        .prepare(
          `INSERT INTO companies (id, owner_sub, name, domain, industry, size, location, hue, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(companyIds[i], owner, c.name, c.domain, c.industry, c.size, c.location, hueFor(c.name), t - (120 - i * 20) * DAY, t - i * DAY),
    )
  })

  const vehicleIds = vehicles.map(() => id())
  vehicles.forEach(([stock, year, make, model, trim, body, color, price, cost, mileage, status, location, daysOnLot], i) => {
    statements.push(
      db
        .prepare(
          `INSERT INTO vehicles (id, owner_sub, stock_no, vin, year, make, model, trim, body, color, price, cost, mileage, status, location, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          vehicleIds[i],
          owner,
          stock,
          `1FTFW1E5${String(200000 + i * 137).slice(-8)}`,
          year,
          make,
          model,
          trim,
          body,
          color,
          price,
          cost,
          mileage,
          status,
          location,
          t - daysOnLot * DAY,
          t - i * DAY,
        ),
    )
  })

  const contactIds = people.map(() => id())
  people.forEach(([first, last, source, interest, tradeIn, status, companyIndex], i) => {
    const domain = companyIndex >= 0 ? companies[companyIndex].domain : 'example.com'
    const email = `${first.toLowerCase()}.${last.toLowerCase()}@${domain}`
    const lastActivity = t - ((i * 5) % 22) * HOUR - (i % 3) * DAY
    // The first buyers arrived today and yesterday so the dashboard has fresh leads.
    const createdAt = i < 2 ? t - i * 2 * HOUR : t - (40 - i * 2) * DAY
    statements.push(
      db
        .prepare(
          `INSERT INTO contacts (id, owner_sub, company_id, first_name, last_name, email, phone, title, status, source, interest, trade_in, hue, last_activity_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          contactIds[i],
          owner,
          companyIndex >= 0 ? companyIds[companyIndex] : null,
          first,
          last,
          email,
          `+1 (509) 555-0${String(100 + i).slice(-3)}`,
          companyIndex >= 0 ? 'Fleet buyer' : null,
          status,
          source,
          interest,
          tradeIn === 'None' ? null : tradeIn,
          hueFor(first + last),
          lastActivity,
          createdAt,
          lastActivity,
        ),
    )
  })

  const dealIds = dealSeeds.map(() => id())
  dealSeeds.forEach(([vehicleIndex, contactIndex, stage, tradeInValue, closeOffset], i) => {
    const vehicle = vehicles[vehicleIndex]
    const title = `${vehicle[1]} ${vehicle[2]} ${vehicle[3]}`
    statements.push(
      db
        .prepare(
          `INSERT INTO deals (id, owner_sub, title, contact_id, vehicle_id, trade_in_value, value, stage, position, close_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          dealIds[i],
          owner,
          title,
          contactIds[contactIndex],
          vehicleIds[vehicleIndex],
          tradeInValue,
          vehicle[7],
          stage,
          i,
          new Date(t + closeOffset * DAY).toISOString().slice(0, 10),
          t - (35 - i) * DAY,
          t - (i % 5) * DAY,
        ),
    )
  })

  // Older sold deals keep the revenue chart and the month-over-month delta useful.
  const historic: [number, number, number, number][] = [
    [7, 1, 34500, 38],
    [6, 2, 20800, 51],
    [2, 3, 23200, 66],
    [13, 4, 26500, 79],
    [5, 5, 27400, 94],
    [0, 6, 48100, 108],
    [1, 7, 30500, 121],
    [9, 8, 28600, 140],
    [11, 9, 31900, 155],
    [4, 10, 36700, 172],
    [10, 11, 35400, 190],
  ]
  historic.forEach(([vehicleIndex, contactIndex, value, daysAgo], i) => {
    const vehicle = vehicles[vehicleIndex]
    statements.push(
      db
        .prepare(
          `INSERT INTO deals (id, owner_sub, title, contact_id, vehicle_id, value, stage, position, close_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'sold', ?, ?, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          `${vehicle[1]} ${vehicle[2]} ${vehicle[3]}`,
          contactIds[contactIndex],
          vehicleIds[vehicleIndex],
          value,
          100 + i,
          new Date(t - daysAgo * DAY).toISOString().slice(0, 10),
          t - (daysAgo + 18) * DAY,
          t - daysAgo * DAY,
        ),
    )
  })

  const kinds = ['note', 'call', 'sms', 'email', 'meeting'] as const
  for (let i = 0; i < 28; i++) {
    const contactIndex = (i * 5) % people.length
    const dealIndex = i % 3 === 0 ? (i * 7) % dealSeeds.length : -1
    statements.push(
      db
        .prepare(
          `INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, company_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          kinds[i % kinds.length],
          noteBodies[i % noteBodies.length],
          contactIds[contactIndex],
          dealIndex >= 0 ? dealIds[dealIndex] : null,
          people[contactIndex][6] >= 0 ? companyIds[people[contactIndex][6]] : null,
          t - i * 0.6 * DAY - (i % 7) * HOUR,
        ),
    )
  }

  conversations.forEach((convo, ci) => {
    const conversationId = id()
    let lastAt = t - convo.offsetMin * 60_000
    const contactId = contactIds[convo.contact]
    convo.messages.forEach(([direction, body], mi) => {
      const at = lastAt - (convo.messages.length - 1 - mi) * 9 * 60_000
      statements.push(
        db
          .prepare(`INSERT INTO messages (id, owner_sub, conversation_id, direction, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
          .bind(id(), owner, conversationId, direction, body, at),
      )
    })
    const lastBody = convo.messages[convo.messages.length - 1][1]
    statements.push(
      db
        .prepare(
          `INSERT INTO conversations (id, owner_sub, contact_id, channel, subject, unread, last_message, last_message_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(conversationId, owner, contactId, convo.channel, convo.subject ?? null, convo.unread, lastBody, lastAt, lastAt - DAY),
    )
    statements.push(
      db.prepare(`UPDATE contacts SET last_activity_at = ? WHERE owner_sub = ? AND id = ?`).bind(lastAt + ci, owner, contactId),
    )
  })

  const appointmentSeeds: [number, number, number, number, 'test_drive' | 'service' | 'delivery' | 'call', number, 'scheduled' | 'confirmed' | 'showed' | 'no_show'][] = [
    // contact, vehicle, day offset, hour of day, kind, duration, status
    [0, 0, 0, 10, 'test_drive', 45, 'confirmed'],
    [1, 1, 0, 14, 'test_drive', 45, 'scheduled'],
    [8, 8, 0, 16.5, 'delivery', 60, 'confirmed'],
    [3, 3, 1, 11, 'test_drive', 45, 'scheduled'],
    [7, 7, 1, 15, 'test_drive', 30, 'scheduled'],
    [16, 3, 3, 13, 'test_drive', 45, 'scheduled'],
    [11, 11, 3, 17, 'call', 20, 'scheduled'],
    [9, 9, -1, 13, 'test_drive', 45, 'no_show'],
    [13, 13, -3, 15, 'delivery', 60, 'showed'],
  ]
  const appointmentIds = appointmentSeeds.map(() => id())
  const appointmentStarts: number[] = []
  appointmentSeeds.forEach(([contactIndex, vehicleIndex, dayOffset, hour, kind, durationMin, status], index) => {
    const start = new Date(t)
    start.setHours(0, 0, 0, 0)
    const startsAt = start.getTime() + dayOffset * DAY + hour * HOUR
    appointmentStarts.push(startsAt)
    statements.push(
      db
        .prepare(
          `INSERT INTO appointments (id, owner_sub, contact_id, vehicle_id, kind, starts_at, duration_min, status, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          appointmentIds[index],
          owner,
          contactIds[contactIndex],
          vehicleIds[vehicleIndex],
          kind,
          startsAt,
          durationMin,
          status,
          kind === 'delivery' ? 'Bring the second key and the plate transfer form.' : null,
          t - DAY,
        ),
    )
  })

  // One pending reminder so the sample data shows the feature before a new
  // booking. Index 5 is the test drive three days out, which leaves the
  // two-day default pending. The reminder uses the workspace's lead time, and
  // no reminder exists when that setting is off.
  const reminderIndex = 5
  if (reminderSettingHours > 0) {
    const reminderStart = appointmentStarts[reminderIndex]
    const reminderContact = appointmentSeeds[reminderIndex][0]
    const reminderBody = `Reminder: test drive with ${people[reminderContact][0]} ${people[reminderContact][1]} is booked. Call to confirm.`
    statements.push(
      db
        .prepare(
          `INSERT INTO appointment_reminders (id, owner_sub, appointment_id, contact_id, starts_at, channel, hours_before, body, due_at, created_at)
           VALUES (?, ?, ?, ?, ?, 'sms', ?, ?, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          appointmentIds[reminderIndex],
          contactIds[reminderContact],
          reminderStart,
          reminderSettingHours,
          reminderBody,
          reminderStart - reminderSettingHours * HOUR,
          t,
        ),
    )
  }

  automations.forEach((automation, i) => {
    statements.push(
      db
        .prepare(`INSERT INTO automations (id, owner_sub, name, trigger, active, runs, replies, steps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id(), owner, automation.name, automation.trigger, automation.active ? 1 : 0, automation.runs, automation.replies, JSON.stringify(automation.steps), t - (40 - i * 6) * DAY),
    )
  })

  reviews.forEach((review) => {
    const createdAt = t - review.daysAgo * DAY
    statements.push(
      db
        .prepare(`INSERT INTO reviews (id, owner_sub, contact_id, rating, body, reply, source, status, created_at, replied_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(
          id(),
          owner,
          contactIds[review.contact],
          review.rating,
          review.body,
          review.status === 'replied' ? 'Thank you for the feedback. We are glad the team took care of you.' : null,
          review.source,
          review.status,
          createdAt,
          review.status === 'replied' ? createdAt + DAY : null,
        ),
    )
  })

  taskTitles.forEach((title, i) => {
    const due = i < 3 ? t + (i + 1) * 2 * HOUR : t + (i - 2) * DAY + 9 * HOUR
    statements.push(
      db
        .prepare(
          `INSERT INTO tasks (id, owner_sub, title, due_at, done_at, contact_id, deal_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id(), owner, title, due, i === 6 ? t - DAY : null, contactIds[(i * 3) % people.length], i % 2 === 0 ? dealIds[i % dealSeeds.length] : null, t - i * DAY),
    )
  })

  // Auction buys, with floorplan loans on most of them.
  const auctionSeeds: [number, string, string, number, number, number, boolean, string | null, number, number, number, number | null][] = [
    // vehicle index, auction, lot, price, fees, down, financed, lender, rate, term months, bought days ago, start days ago
    [4, 'Manheim Spokane', '4412', 31500, 850, 5000, true, 'NextGear Capital', 8.9, 36, 40, 35],
    [7, 'ADESA Seattle', '2280', 28900, 700, 0, true, 'AFC', 9.4, 48, 95, 88],
    [5, 'Manheim Portland', '7731', 22400, 650, 2500, true, 'NextGear Capital', 7.75, 36, 150, 144],
    [10, 'ADESA Spokane', '1098', 30100, 900, 3000, true, 'Ally Floorplan', 6.5, 24, 22, 15],
    [12, 'Copart Spokane', '5510', 13900, 500, 14400, false, null, 0, 0, 70, null],
  ]
  auctionSeeds.forEach(([vehicleIndex, auction, lot, price, fees, downPayment, financed, lender, rate, termMonths, boughtDaysAgo, startDaysAgo]) => {
    const vehicle = vehicles[vehicleIndex]
    const purchaseDate = new Date(t - boughtDaysAgo * DAY).toISOString().slice(0, 10)
    const startDate = startDaysAgo === null ? null : new Date(t - startDaysAgo * DAY).toISOString().slice(0, 10)
    statements.push(
      db
        .prepare(
          `INSERT INTO auction_purchases (id, owner_sub, vehicle_id, title, auction, lot_no, purchase_date, price, fees, down_payment, financed, lender, annual_rate, term_months, start_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          vehicleIds[vehicleIndex],
          `${vehicle[1]} ${vehicle[2]} ${vehicle[3]}`,
          auction,
          lot,
          purchaseDate,
          price,
          fees,
          downPayment,
          financed ? 1 : 0,
          lender,
          rate,
          termMonths,
          startDate,
          t - boughtDaysAgo * DAY,
          t - boughtDaysAgo * DAY,
        ),
    )
  })

  // Marketplace: independent vendors, their posted times, and past plus booked jobs.
  const vendorSeeds = [
    { name: 'Marco Reyes', business: 'Reyes Wheel Works', category: 'tires', headline: 'Mobile tire and rim service for dealer lots', area: 'Spokane Valley', travel: 25, rate: 85, min: 1, available: true, phone: '+1 (509) 555-0210', skills: ['Mount and balance', 'Rim repair', 'TPMS reset', 'Road force balance'], bio: 'Twelve years on tire shop floors. I bring the balancer to your lot and leave the wheels torqued to spec.' },
    { name: 'Dana Whitlock', business: 'Inland Tire Crew', category: 'tires', headline: 'Used tire swaps and seasonal changeovers', area: 'Spokane', travel: 30, rate: 75, min: 1, available: true, phone: '+1 (509) 555-0211', skills: ['Tire swap', 'Seasonal changeover', 'Pressure check'], bio: 'Two vans, same-day service for lots inside the ring road.' },
    { name: 'Sofia Tran', business: 'Clearbeam Headlight Co.', category: 'headlight', headline: 'Lens restoration and housing replacement', area: 'Spokane Valley', travel: 20, rate: 65, min: 1, available: true, phone: '+1 (509) 555-0212', skills: ['Lens restoration', 'Housing replacement', 'Aim and calibrate', 'LED upgrade'], bio: 'Cloudy lenses cost a sale. I restore both sides in about an hour and show the before and after photos.' },
    { name: 'Ellis Grant', business: 'BrightLine Auto Lighting', category: 'headlight', headline: 'Headlight and tail light repair, mobile', area: 'Coeur d Alene', travel: 40, rate: 70, min: 1, available: false, phone: '+1 (208) 555-0213', skills: ['Wiring repair', 'Tail light', 'Sealed beam'], bio: 'Booked out this week. I take lot work every other Friday.' },
    { name: 'Nico Alvarez', business: 'Alvarez Detail Studio', category: 'body_detail', headline: 'Paint correction and full details before delivery', area: 'Spokane', travel: 15, rate: 60, min: 2, available: true, phone: '+1 (509) 555-0214', skills: ['Paint correction', 'Ceramic coat', 'Interior deep clean', 'Scratch removal'], bio: 'I work on one car at a time. Dealer deliveries get the same finish as a retail detail.' },
    { name: 'Kendra Boyd', business: 'Boyd Body and Buff', category: 'body_detail', headline: 'Buff, polish and small paint repair', area: 'Mead', travel: 25, rate: 72, min: 2, available: true, phone: '+1 (509) 555-0215', skills: ['Buff and polish', 'Scratch fill', 'Bumper scuff'], bio: 'Small cosmetic fixes that stop a customer from walking. Photo quote before I start.' },
    { name: 'Hector Salas', business: 'QuickGlass Mobile', category: 'glass', headline: 'Windshield chips and full glass replacement', area: 'Spokane', travel: 35, rate: 95, min: 1, available: true, phone: '+1 (509) 555-0216', skills: ['Chip repair', 'Windshield replacement', 'ADAS recalibration'], bio: 'Insurance billing handled. Most replacements take two hours on site.' },
    { name: 'Jonah Pike', business: 'Dent Whisperer PDR', category: 'pdr', headline: 'Hail and door ding removal without paint', area: 'Post Falls', travel: 30, rate: 110, min: 2, available: false, phone: '+1 (208) 555-0217', skills: ['Hail repair', 'Door dings', 'Crease push'], bio: 'Paintless dent work for hail lots. I bring my own light board and glue pullers.' },
    { name: 'Amara Diallo', business: 'Stitchline Interiors', category: 'upholstery', headline: 'Seat repair, leather and headliners', area: 'Spokane', travel: 25, rate: 80, min: 2, available: true, phone: '+1 (509) 555-0218', skills: ['Leather repair', 'Seat covers', 'Headliner', 'Burn repair'], bio: 'I match factory materials from a photo. Most repairs are done the same day.' },
    { name: 'Wes Carter', business: 'Carter Mobile Wrench', category: 'mobile_mechanic', headline: 'Pre-purchase checks and lot repairs', area: 'Spokane Valley', travel: 40, rate: 90, min: 1, available: true, phone: '+1 (509) 555-0219', skills: ['Pre-purchase check', 'Brakes', 'Battery and alternator', 'Diagnostics'], bio: 'ASE certified, 20 years in shops. I come to the lot with a scanner and a lift jack.' },
    { name: 'Bianca Moretti', business: 'KeySmith Mobile', category: 'keys', headline: 'Keys, remotes and lock work on site', area: 'Spokane', travel: 30, rate: 120, min: 1, available: true, phone: '+1 (509) 555-0220', skills: ['Key cutting', 'Remote pairing', 'Lock repair', 'Ignition'], bio: 'One key cars cost dealers money. I cut and program a spare before delivery.' },
    { name: 'Owen Marsh', business: 'Marsh Lot Services', category: 'mobile_mechanic', headline: 'Lot checks, jumps and tire pressures', area: 'Airway Heights', travel: 20, rate: 55, min: 1, available: true, phone: '+1 (509) 555-0221', skills: ['Battery service', 'Fluid top off', 'Tire pressure', 'Lot walks'], bio: 'I keep the front line ready. Weekly lot walks or one-off visits.' },
  ] as const

  const vendorIds = vendorSeeds.map(() => id())
  vendorSeeds.forEach((vendor, i) => {
    statements.push(
      db
        .prepare(
          `INSERT INTO vendors (id, owner_sub, name, business, category, headline, bio, phone, email, area, travel_radius, hourly_rate, min_hours, available, skills, hue, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          vendorIds[i],
          owner,
          vendor.name,
          vendor.business,
          vendor.category,
          vendor.headline,
          vendor.bio,
          vendor.phone,
          `${vendor.name.toLowerCase().replace(/[^a-z]+/g, '.')}@${vendor.business.toLowerCase().replace(/[^a-z]+/g, '')}.com`,
          vendor.area,
          vendor.travel,
          vendor.rate,
          vendor.min,
          vendor.available ? 1 : 0,
          JSON.stringify(vendor.skills),
          hueFor(vendor.name),
          t - (150 - i * 6) * DAY,
          t - i * DAY,
        ),
    )
  })

  // Posted availability: mornings and afternoons over the next few days.
  vendorSeeds.forEach((vendor, i) => {
    if (!vendor.available) return
    ;[1, 2, 4].forEach((dayOffset) => {
      ;[9, 13].forEach((hour) => {
        const start = new Date(t)
        start.setHours(0, 0, 0, 0)
        statements.push(
          db
            .prepare(`INSERT INTO vendor_slots (id, owner_sub, vendor_id, starts_at, duration_min, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
            .bind(id(), owner, vendorIds[i], start.getTime() + dayOffset * DAY + hour * HOUR, 120, null, t - (i + dayOffset) * DAY),
        )
      })
    })
  })

  // Completed jobs carry the satisfaction score.
  const completedJobs: [number, string, number, number, string][] = [
    // vendor index, service, stars, days ago, feedback
    [0, 'Mount and balance four tires', 5, 6, 'Fast, clean, and the wheels were torqued to spec.'],
    [0, 'Rim repair on a curb rash', 4, 19, 'Good repair. A little later than promised.'],
    [0, 'Swap winter tires on three units', 5, 33, 'Handled three cars before noon. No issues.'],
    [1, 'Seasonal tire changeover', 4, 11, 'Fair price and the lot was left clean.'],
    [1, 'Mount two used tires', 5, 27, 'Quick visit, no upselling.'],
    [2, 'Restore both headlights', 5, 3, 'The before and after photos sold the car for us.'],
    [2, 'Aim and calibrate headlights', 5, 15, 'Done in an hour and the beam pattern is correct.'],
    [2, 'Replace a cracked housing', 5, 30, 'Matched the factory part. Good work.'],
    [3, 'Fix tail light wiring', 3, 22, 'Repair held, but the invoice came in high.'],
    [3, 'Replace a sealed beam', 4, 40, 'Did the job on short notice.'],
    [4, 'Full detail before delivery', 5, 2, 'The Telluride looked better than new.'],
    [4, 'Paint correction on a black truck', 4, 17, 'Good correction. One panel needed a second pass.'],
    [4, 'Interior deep clean', 5, 35, 'Removed a coffee stain the sales team gave up on.'],
    [5, 'Buff and polish a scuffed bumper', 4, 9, 'Scuff is gone. Took the full two hours.'],
    [6, 'Repair a windshield chip', 5, 4, 'Came to the lot and the chip disappeared.'],
    [6, 'Replace a windshield with recalibration', 5, 21, 'Paperwork was handled for us.'],
    [7, 'Pull two door dings', 2, 12, 'One ding came back after a week.'],
    [8, 'Repair a leather seat bolster', 5, 8, 'You cannot tell it was torn.'],
    [9, 'Pre-purchase check on a trade-in', 4, 5, 'Thorough report. Gave us a reason to reprice.'],
    [9, 'Brake pads on a used truck', 5, 24, 'Honest about what the truck did and did not need.'],
    [10, 'Cut and program a spare key', 5, 7, 'Spare key ready before the customer arrived.'],
    [11, 'Weekly lot walk', 4, 1, 'Report came in late, but the findings were useful.'],
    [11, 'Battery service on two units', 4, 14, 'Saved us two no-starts.'],
  ]
  completedJobs.forEach(([vendorIndex, service, rating, daysAgo, feedback], i) => {
    const vendor = vendorSeeds[vendorIndex]
    const startsAt = t - daysAgo * DAY + (9 + (i % 2) * 4) * HOUR
    statements.push(
      db
        .prepare(
          `INSERT INTO vendor_jobs (id, owner_sub, vendor_id, vehicle_id, service, starts_at, duration_min, rate, total, status, notes, rating, feedback, completed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 120, ?, ?, 'completed', NULL, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          vendorIds[vendorIndex],
          vehicleIds[(vendorIndex * 3 + i) % vehicles.length],
          service,
          startsAt,
          vendor.rate,
          Math.round(vendor.rate * Math.max(vendor.min, 2)),
          rating,
          feedback,
          startsAt + 2 * HOUR,
          startsAt - 2 * DAY,
          startsAt + 3 * HOUR,
        ),
    )
  })

  const activeJobs: [number, string, number, number, 'requested' | 'accepted' | 'in_progress', string][] = [
    [0, 'Mount and balance four tires on the Silverado', 2, 9, 'requested', 'Customer picks up on Friday, so the truck needs to be ready by noon.'],
    [4, 'Full detail before delivery', 1, 13, 'accepted', 'Black Telluride. The customer is fussy about swirl marks.'],
    [2, 'Restore both headlights on the Altima', 0, 8, 'in_progress', 'Front line unit. The lenses are badly yellowed.'],
  ]
  activeJobs.forEach(([vendorIndex, service, dayOffset, hour, status, notes]) => {
    const vendor = vendorSeeds[vendorIndex]
    const start = new Date(t)
    start.setHours(0, 0, 0, 0)
    const startsAt = start.getTime() + dayOffset * DAY + hour * HOUR
    statements.push(
      db
        .prepare(
          `INSERT INTO vendor_jobs (id, owner_sub, vendor_id, vehicle_id, service, starts_at, duration_min, rate, total, status, notes, rating, feedback, completed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 120, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          vendorIds[vendorIndex],
          vehicleIds[(vendorIndex + 4) % vehicles.length],
          service,
          startsAt,
          vendor.rate,
          Math.round(vendor.rate * Math.max(vendor.min, 2)),
          status,
          notes,
          t - DAY,
          t - (status === 'in_progress' ? 0 : 1) * DAY,
        ),
    )
  })

  // Jupiter: one live agent and its knowledge facts. Reset brings them back.
  const agentId = id()
  statements.push(
    db
      .prepare(
        `INSERT INTO ai_agents (id, owner_sub, widget_key, name, business_name, mode, active, greeting, personality, goal, extra_info, hours,
           response_delay_sec, max_messages, stop_phrases, handover_phrases, follow_up_enabled, follow_ups, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'autopilot', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .bind(
        agentId,
        owner,
        crypto.randomUUID().replace(/-/g, ''),
        jupiterSeed.name,
        jupiterSeed.businessName,
        jupiterSeed.greeting,
        jupiterSeed.personality,
        jupiterSeed.goal,
        jupiterSeed.extraInfo,
        jupiterSeed.hours,
        jupiterSeed.responseDelaySec,
        jupiterSeed.maxMessages,
        JSON.stringify(jupiterSeed.stopPhrases),
        JSON.stringify(jupiterSeed.handoverPhrases),
        JSON.stringify(jupiterSeed.followUps),
        t - 30 * DAY,
        t,
      ),
  )
  jupiterSeed.facts.forEach((fact, index) => {
    const at = t - (jupiterSeed.facts.length - index) * 60_000
    statements.push(
      db
        .prepare(`INSERT INTO ai_knowledge (id, owner_sub, kind, title, question, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id(), owner, fact.kind, fact.title, fact.question, fact.body, at, at),
    )
  })

  statements.push(db.prepare(`UPDATE workspaces SET seeded_at = ? WHERE owner_sub = ?`).bind(t, owner))
  // D1 batches are limited in size; chunk to stay well under the limit.
  for (let i = 0; i < statements.length; i += 40) await db.batch(statements.slice(i, i + 40))
}

/**
 * Empties one workspace. The rows, the stored files and the AI records go.
 * The workspace stays empty: seeded_at gets a time, so the next /api/me does
 * not seed the sample data. The booking settings stay, so the public link
 * keeps working.
 */
// Every table that belongs to one workspace. The test uses this list too, so a
// new table cannot be added to the schema and silently skipped by the clear.
export const WORKSPACE_TABLES = [
  'ai_messages',
  'ai_sessions',
  'ai_knowledge',
  'ai_agents',
  'vendor_jobs',
  'vendor_slots',
  'vendors',
  'auction_purchases',
  'reviews',
  'automations',
  'appointment_reminders',
  'appointments',
  'messages',
  'conversations',
  'vehicles',
  'activities',
  'tasks',
  'files',
  'deals',
  'contacts',
  'companies',
] as const

async function deleteOwnerFiles(files: R2Bucket, owner: string) {
  let cursor: string | undefined
  do {
    const page = await files.list({ prefix: `${owner}/`, cursor })
    if (page.objects.length) await files.delete(page.objects.map((object) => object.key))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
}

export async function clearWorkspace(db: D1Database, owner: string, files?: R2Bucket) {
  // Every object under the owner's prefix: attachments with a files row, contact
  // avatars named only by contacts.avatar_key, and uploads that failed before a
  // row was written. The DB rows do not name all of them.
  if (files) await deleteOwnerFiles(files, owner)
  await db.batch(WORKSPACE_TABLES.map((table) => db.prepare(`DELETE FROM ${table} WHERE owner_sub = ?`).bind(owner)))
  // Clear must stay clear. A non-null seeded_at tells the next /api/me that this
  // workspace was already seeded, so it does not load the sample data again.
  await db.prepare(`UPDATE workspaces SET seeded_at = ? WHERE owner_sub = ?`).bind(Date.now(), owner).run()
}

/** Deletes an account and every row and stored file that belongs to it. */
export async function deleteUserAccount(db: D1Database, userId: string, files?: R2Bucket) {
  await clearWorkspace(db, userId, files)
  await db.batch([
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId),
    db.prepare(`DELETE FROM booking_settings WHERE owner_sub = ?`).bind(userId),
    db.prepare(`DELETE FROM workspaces WHERE owner_sub = ?`).bind(userId),
    db.prepare(`DELETE FROM users WHERE id = ?`).bind(userId),
  ])
}
