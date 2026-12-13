// Types shared by the Worker (src/worker) and the app (src/app).

import type { AuthMode, UserRole } from './auth'

export type { AuthMode, UserRole }

export type ContactStatus = 'lead' | 'active' | 'customer' | 'churned'
export const CONTACT_STATUSES: ContactStatus[] = ['lead', 'active', 'customer', 'churned']

export const CONTACT_SOURCES = ['website', 'facebook', 'autotrader', 'cargurus', 'walk-in', 'referral', 'phone', 'google'] as const
export type ContactSource = (typeof CONTACT_SOURCES)[number]

// Dealership pipeline. The keys are stored, the labels are shown.
export type DealStage = 'new' | 'contacted' | 'appointment' | 'showed' | 'negotiation' | 'sold' | 'lost'
export const DEAL_STAGES: { key: DealStage; label: string }[] = [
  { key: 'new', label: 'New lead' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'appointment', label: 'Appointment set' },
  { key: 'showed', label: 'Showed' },
  { key: 'negotiation', label: 'Negotiation' },
  { key: 'sold', label: 'Sold' },
  { key: 'lost', label: 'Lost' },
]

export type ActivityKind = 'note' | 'call' | 'email' | 'sms' | 'meeting' | 'stage' | 'file' | 'created'

export interface Company {
  id: string
  name: string
  domain: string | null
  industry: string | null
  size: string | null
  location: string | null
  hue: number
  createdAt: number
  updatedAt: number
  contactCount?: number
  dealCount?: number
  openValue?: number
}

export interface Contact {
  id: string
  companyId: string | null
  companyName?: string | null
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  title: string | null
  status: ContactStatus
  source: ContactSource | string | null
  interest: string | null
  tradeIn: string | null
  avatarKey: string | null
  hue: number
  lastActivityAt: number
  createdAt: number
  updatedAt: number
}

export interface Deal {
  id: string
  title: string
  companyId: string | null
  companyName?: string | null
  contactId: string | null
  contactName?: string | null
  contactHue?: number | null
  vehicleId: string | null
  vehicleLabel?: string | null
  tradeInValue: number
  value: number
  stage: DealStage
  position: number
  closeDate: string | null
  createdAt: number
  updatedAt: number
}

export interface Activity {
  id: string
  kind: ActivityKind
  body: string
  contactId: string | null
  dealId: string | null
  companyId: string | null
  contactName?: string | null
  dealTitle?: string | null
  createdAt: number
}

export interface Task {
  id: string
  title: string
  dueAt: number | null
  doneAt: number | null
  contactId: string | null
  dealId: string | null
  contactName?: string | null
  dealTitle?: string | null
  createdAt: number
}

export interface StoredFile {
  id: string
  name: string
  size: number
  mime: string
  contactId: string | null
  dealId: string | null
  companyId: string | null
  createdAt: number
}

// Inventory

export type VehicleStatus = 'available' | 'pending' | 'sold' | 'in_service'
export const VEHICLE_STATUSES: { key: VehicleStatus; label: string }[] = [
  { key: 'available', label: 'Available' },
  { key: 'pending', label: 'Sale pending' },
  { key: 'sold', label: 'Sold' },
  { key: 'in_service', label: 'In service' },
]

export interface Vehicle {
  id: string
  stockNo: string
  vin: string | null
  year: number
  make: string
  model: string
  trim: string | null
  body: string | null
  color: string | null
  price: number
  cost: number
  mileage: number
  status: VehicleStatus
  location: string | null
  daysOnLot: number
  createdAt: number
  updatedAt: number
}

// Conversations

export type Channel = 'sms' | 'email'

export interface Conversation {
  id: string
  contactId: string
  contactName: string
  contactHue: number
  channel: Channel
  unread: number
  subject: string | null
  lastMessage: string
  lastMessageAt: number
  createdAt: number
}

export interface Message {
  id: string
  conversationId: string
  direction: 'in' | 'out'
  body: string
  createdAt: number
}

// Appointments

export type AppointmentKind = 'test_drive' | 'service' | 'delivery' | 'call'
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'showed' | 'no_show' | 'canceled'

export interface Appointment {
  id: string
  contactId: string | null
  contactName?: string | null
  contactHue?: number | null
  vehicleId: string | null
  vehicleLabel?: string | null
  kind: AppointmentKind
  startsAt: number
  durationMin: number
  status: AppointmentStatus
  notes: string | null
  /** When the queued reminder is due, or null when none is waiting. */
  reminderAt: number | null
  createdAt: number
}

// Online booking: a public page that shows real open test-drive times.

export interface BookingPage {
  token: string
  active: boolean
  timezone: string
  weekdays: number[]
  startMin: number
  endMin: number
  slotMin: number
  leadMin: number
  daysAhead: number
  reminderHours: number
  updatedAt: number
}

export interface BookingDay {
  /** YYYY-MM-DD in the booking page's time zone. */
  date: string
  slots: number[]
}

export interface BookingVehicle {
  id: string
  label: string
  price: number
}

export interface PublicBookingPage {
  businessName: string
  timezone: string
  slotMin: number
  days: BookingDay[]
  vehicles: BookingVehicle[]
}

// Automations

export type AutomationTrigger =
  | 'new_lead'
  | 'appointment_booked'
  | 'no_show'
  | 'vehicle_delivered'
  | 'service_due'
  | 'unsold_quote'

export const AUTOMATION_TRIGGERS: { key: AutomationTrigger; label: string }[] = [
  { key: 'new_lead', label: 'New lead arrives' },
  { key: 'appointment_booked', label: 'Appointment booked' },
  { key: 'no_show', label: 'Customer does not show' },
  { key: 'vehicle_delivered', label: 'Vehicle delivered' },
  { key: 'service_due', label: 'Service is due' },
  { key: 'unsold_quote', label: 'Quote goes cold' },
]

export interface AutomationStep {
  channel: 'sms' | 'email' | 'wait'
  delayHours: number
  body: string
}

export interface Automation {
  id: string
  name: string
  trigger: AutomationTrigger | string
  active: boolean
  runs: number
  replies: number
  steps: AutomationStep[]
  createdAt: number
}

// Reputation

export type ReviewSource = 'google' | 'facebook' | 'yelp'
export type ReviewStatus = 'requested' | 'received' | 'replied'

export interface Review {
  id: string
  contactId: string | null
  contactName?: string | null
  contactHue?: number | null
  rating: number
  body: string | null
  reply: string | null
  source: ReviewSource
  status: ReviewStatus
  createdAt: number
  repliedAt: number | null
}

// Marketplace: independent vendors that dealers book for lot work.

export type VendorCategory =
  | 'tires'
  | 'headlight'
  | 'body_detail'
  | 'glass'
  | 'pdr'
  | 'upholstery'
  | 'mobile_mechanic'
  | 'keys'

export const VENDOR_CATEGORIES: { key: VendorCategory; label: string; blurb: string }[] = [
  { key: 'tires', label: 'Tires and rims', blurb: 'Mount, balance, repair' },
  { key: 'headlight', label: 'Headlight repair', blurb: 'Restore, replace, aim' },
  { key: 'body_detail', label: 'Body and detail', blurb: 'Paint, polish, clean' },
  { key: 'glass', label: 'Glass and chips', blurb: 'Chips, cracks, glass' },
  { key: 'pdr', label: 'Dent removal', blurb: 'Hail and door dings' },
  { key: 'upholstery', label: 'Upholstery', blurb: 'Seats, leather, liners' },
  { key: 'mobile_mechanic', label: 'Mobile mechanic', blurb: 'Checks and repairs' },
  { key: 'keys', label: 'Keys and locks', blurb: 'Keys, remotes, locks' },
]

export type JobStatus = 'requested' | 'accepted' | 'in_progress' | 'completed' | 'canceled'

export const JOB_STATUSES: { key: JobStatus; label: string }[] = [
  { key: 'requested', label: 'Requested' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'canceled', label: 'Canceled' },
]

export interface Vendor {
  id: string
  name: string
  business: string
  category: VendorCategory
  headline: string
  bio: string | null
  phone: string | null
  email: string | null
  area: string | null
  travelRadius: number
  hourlyRate: number
  minHours: number
  available: boolean
  skills: string[]
  hue: number
  jobsDone: number
  rating: number | null
  ratingCount: number
  nextAvailable: number | null
  createdAt: number
  updatedAt: number
}

export interface VendorSlot {
  id: string
  vendorId: string
  startsAt: number
  durationMin: number
  note: string | null
  booked: boolean
  createdAt: number
}

export interface MarketplaceJob {
  id: string
  vendorId: string
  vendorName: string
  vendorBusiness: string | null
  vendorCategory: VendorCategory
  vendorHue: number
  vehicleId: string | null
  vehicleLabel: string | null
  service: string
  startsAt: number
  durationMin: number
  rate: number
  total: number
  status: JobStatus
  notes: string | null
  rating: number | null
  feedback: string | null
  completedAt: number | null
  createdAt: number
  updatedAt: number
}

// Auction purchases: cars bought at auction, some with a floorplan loan.

export interface AuctionPurchase {
  id: string
  vehicleId: string | null
  vehicleLabel: string | null
  title: string
  auction: string | null
  lotNo: string | null
  purchaseDate: string
  price: number
  fees: number
  downPayment: number
  financed: boolean
  lender: string | null
  annualRate: number
  termMonths: number
  startDate: string | null
  amountFinanced: number
  monthlyPayment: number | null
  createdAt: number
  updatedAt: number
}

// AI receptionist: the agent that answers the website chat, its knowledge base
// and the conversations it holds.

export type AiMode = 'autopilot' | 'suggestive' | 'off'
export const AI_MODES: { key: AiMode; label: string; blurb: string }[] = [
  { key: 'autopilot', label: 'Autopilot', blurb: 'The agent replies on its own.' },
  { key: 'suggestive', label: 'Suggestive', blurb: 'The agent drafts a reply that a person sends.' },
  { key: 'off', label: 'Off', blurb: 'The agent stays quiet.' },
]

export type AiSessionStatus = 'bot' | 'needs_human' | 'human' | 'closed'
export const AI_SESSION_STATUSES: { key: AiSessionStatus; label: string }[] = [
  { key: 'bot', label: 'Agent' },
  { key: 'needs_human', label: 'Needs a person' },
  { key: 'human', label: 'Person handling' },
  { key: 'closed', label: 'Closed' },
]

export type AiRole = 'visitor' | 'bot' | 'human' | 'system'

/** One scheduled nudge. An empty body lets the agent write the words. */
export interface AiFollowUp {
  delayMinutes: number
  body: string
}

export interface AiAgent {
  id: string
  name: string
  businessName: string
  mode: AiMode
  active: boolean
  greeting: string
  personality: string
  goal: string
  extraInfo: string
  hours: string
  responseDelaySec: number
  maxMessages: number
  stopPhrases: string[]
  handoverPhrases: string[]
  followUpEnabled: boolean
  followUps: AiFollowUp[]
  widgetKey: string
  createdAt: number
  updatedAt: number
}

export type AiKnowledgeKind = 'text' | 'faq'

export interface AiKnowledge {
  id: string
  kind: AiKnowledgeKind
  title: string
  question: string | null
  body: string
  createdAt: number
  updatedAt: number
}

export interface AiSession {
  id: string
  visitorName: string | null
  visitorPhone: string | null
  visitorEmail: string | null
  contactId: string | null
  dealId: string | null
  pageUrl: string | null
  status: AiSessionStatus
  turns: number
  lastMessage: string
  lastMessageAt: number
  createdAt: number
}

export interface AiMessage {
  id: string
  sessionId: string
  role: AiRole
  body: string
  createdAt: number
}

export interface AiStats {
  sessions: number
  turns: number
  leads: number
  handovers: number
  today: number
}

export interface AiSetup {
  agent: AiAgent | null
  knowledge: AiKnowledge[]
  stats: AiStats
}

export interface Me {
  user: { sub: string; name?: string; email?: string; picture?: string; role: UserRole }
  workspace: { name: string; seededAt: number | null; reminderHours: number }
  capabilities: { database: boolean; files: boolean; auth: AuthMode }
}

export interface Overview {
  kpis: {
    leadsToday: number
    leadsYesterday: number
    appointmentsToday: number
    soldThisMonth: number
    soldLastMonth: number
    soldUnits: number
    pipelineValue: number
    openDeals: number
    unreadMessages: number
    reviewRating: number | null
    reviewCount: number
    tasksDue: number
    avgResponseMin: number | null
  }
  soldSeries: { label: string; value: number }[]
  stageTotals: { stage: DealStage; count: number; value: number }[]
  recentActivity: Activity[]
  upcomingTasks: Task[]
  todayAppointments: Appointment[]
  recentConversations: Conversation[]
}
