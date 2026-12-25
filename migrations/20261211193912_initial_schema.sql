-- Initial Pitlane schema: 17 tables, generated from
-- src/worker/db.ts by scripts/generate-migration.mjs.

create table if not exists public.workspaces (
    owner_sub TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    seeded_at bigint,
    created_at bigint NOT NULL
  );
create table if not exists public.companies (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    domain TEXT,
    industry TEXT,
    size TEXT,
    location TEXT,
    hue bigint NOT NULL DEFAULT 220,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists companies_owner on public.companies(owner_sub, name);
create table if not exists public.contacts (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    company_id TEXT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL DEFAULT '',
    email TEXT,
    phone TEXT,
    title TEXT,
    status TEXT NOT NULL DEFAULT 'lead',
    avatar_key TEXT,
    hue bigint NOT NULL DEFAULT 220,
    last_activity_at bigint NOT NULL,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists contacts_owner on public.contacts(owner_sub, last_activity_at DESC);
create index if not exists contacts_company on public.contacts(owner_sub, company_id);
create table if not exists public.deals (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    title TEXT NOT NULL,
    company_id TEXT,
    contact_id TEXT,
    value bigint NOT NULL DEFAULT 0,
    stage TEXT NOT NULL DEFAULT 'lead',
    position double precision NOT NULL DEFAULT 0,
    close_date TEXT,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists deals_owner on public.deals(owner_sub, stage, position);
create table if not exists public.activities (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    kind TEXT NOT NULL,
    body TEXT NOT NULL,
    contact_id TEXT,
    deal_id TEXT,
    company_id TEXT,
    created_at bigint NOT NULL
  );
create index if not exists activities_owner on public.activities(owner_sub, created_at DESC);
create index if not exists activities_contact on public.activities(owner_sub, contact_id, created_at DESC);
create index if not exists activities_deal on public.activities(owner_sub, deal_id, created_at DESC);
create table if not exists public.tasks (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    title TEXT NOT NULL,
    due_at bigint,
    done_at bigint,
    contact_id TEXT,
    deal_id TEXT,
    created_at bigint NOT NULL
  );
create index if not exists tasks_owner on public.tasks(owner_sub, done_at, due_at);
create table if not exists public.files (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    key TEXT NOT NULL,
    name TEXT NOT NULL,
    size bigint NOT NULL,
    mime TEXT NOT NULL,
    contact_id TEXT,
    deal_id TEXT,
    company_id TEXT,
    created_at bigint NOT NULL
  );
create index if not exists files_owner on public.files(owner_sub, created_at DESC);
create table if not exists public.vehicles (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    stock_no TEXT NOT NULL,
    vin TEXT,
    year bigint NOT NULL,
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    trim TEXT,
    body TEXT,
    color TEXT,
    price bigint NOT NULL DEFAULT 0,
    cost bigint NOT NULL DEFAULT 0,
    mileage bigint NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'available',
    location TEXT,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists vehicles_owner on public.vehicles(owner_sub, status, created_at DESC);
create table if not exists public.conversations (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'sms',
    subject TEXT,
    unread bigint NOT NULL DEFAULT 0,
    last_message TEXT NOT NULL DEFAULT '',
    last_message_at bigint NOT NULL,
    created_at bigint NOT NULL
  );
create index if not exists conversations_owner on public.conversations(owner_sub, last_message_at DESC);
create table if not exists public.messages (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    conversation_id TEXT NOT NULL,
    direction TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at bigint NOT NULL
  );
create index if not exists messages_conversation on public.messages(owner_sub, conversation_id, created_at);
create table if not exists public.appointments (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    contact_id TEXT,
    vehicle_id TEXT,
    kind TEXT NOT NULL DEFAULT 'test_drive',
    starts_at bigint NOT NULL,
    duration_min bigint NOT NULL DEFAULT 45,
    status TEXT NOT NULL DEFAULT 'scheduled',
    notes TEXT,
    created_at bigint NOT NULL
  );
create index if not exists appointments_owner on public.appointments(owner_sub, starts_at);
create table if not exists public.automations (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    trigger TEXT NOT NULL,
    active bigint NOT NULL DEFAULT 1,
    runs bigint NOT NULL DEFAULT 0,
    replies bigint NOT NULL DEFAULT 0,
    steps TEXT NOT NULL,
    created_at bigint NOT NULL
  );
create index if not exists automations_owner on public.automations(owner_sub, created_at DESC);
create table if not exists public.reviews (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    contact_id TEXT,
    rating bigint NOT NULL DEFAULT 0,
    body TEXT,
    reply TEXT,
    source TEXT NOT NULL DEFAULT 'google',
    status TEXT NOT NULL DEFAULT 'requested',
    created_at bigint NOT NULL,
    replied_at bigint
  );
create index if not exists reviews_owner on public.reviews(owner_sub, created_at DESC);
create table if not exists public.auction_purchases (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    vehicle_id TEXT,
    title TEXT NOT NULL,
    auction TEXT,
    lot_no TEXT,
    purchase_date TEXT NOT NULL,
    price bigint NOT NULL DEFAULT 0,
    fees bigint NOT NULL DEFAULT 0,
    down_payment bigint NOT NULL DEFAULT 0,
    financed bigint NOT NULL DEFAULT 0,
    lender TEXT,
    annual_rate double precision NOT NULL DEFAULT 0,
    term_months bigint NOT NULL DEFAULT 0,
    start_date TEXT,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists auction_purchases_owner on public.auction_purchases(owner_sub, purchase_date DESC);
create table if not exists public.vendors (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    business TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'tires',
    headline TEXT NOT NULL DEFAULT '',
    bio TEXT,
    phone TEXT,
    email TEXT,
    area TEXT,
    travel_radius bigint NOT NULL DEFAULT 20,
    hourly_rate bigint NOT NULL DEFAULT 0,
    min_hours bigint NOT NULL DEFAULT 1,
    available bigint NOT NULL DEFAULT 1,
    skills TEXT NOT NULL DEFAULT '[]',
    hue bigint NOT NULL DEFAULT 220,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists vendors_owner on public.vendors(owner_sub, category, name);
create table if not exists public.vendor_slots (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    vendor_id TEXT NOT NULL,
    starts_at bigint NOT NULL,
    duration_min bigint NOT NULL DEFAULT 120,
    note TEXT,
    created_at bigint NOT NULL
  );
create index if not exists vendor_slots_owner on public.vendor_slots(owner_sub, vendor_id, starts_at);
create table if not exists public.vendor_jobs (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    vendor_id TEXT NOT NULL,
    vehicle_id TEXT,
    service TEXT NOT NULL,
    starts_at bigint NOT NULL,
    duration_min bigint NOT NULL DEFAULT 120,
    rate bigint NOT NULL DEFAULT 0,
    total bigint NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'requested',
    notes TEXT,
    rating bigint,
    feedback TEXT,
    completed_at bigint,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL
  );
create index if not exists vendor_jobs_owner on public.vendor_jobs(owner_sub, status, starts_at);

alter table public.contacts add column if not exists source text;
alter table public.contacts add column if not exists interest text;
alter table public.contacts add column if not exists trade_in text;
alter table public.deals add column if not exists vehicle_id text;
alter table public.deals add column if not exists trade_in_value bigint not null default 0;

alter table public.workspaces enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.deals enable row level security;
alter table public.activities enable row level security;
alter table public.tasks enable row level security;
alter table public.files enable row level security;
alter table public.vehicles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.appointments enable row level security;
alter table public.automations enable row level security;
alter table public.reviews enable row level security;
alter table public.auction_purchases enable row level security;
alter table public.vendors enable row level security;
alter table public.vendor_slots enable row level security;
alter table public.vendor_jobs enable row level security;
