-- Public booking page per workspace: one link, the lot's open hours, and the
-- slot length. Booked time stays in public.appointments.
create table if not exists public.booking_settings (
  owner_sub text primary key,
  token text not null unique,
  active bigint not null default 1,
  timezone text not null default 'America/New_York',
  weekdays text not null default '[1,2,3,4,5,6]',
  start_min bigint not null default 540,
  end_min bigint not null default 1080,
  slot_min bigint not null default 45,
  lead_min bigint not null default 120,
  days_ahead bigint not null default 14,
  created_at bigint not null,
  updated_at bigint not null
);

alter table public.booking_settings enable row level security;
