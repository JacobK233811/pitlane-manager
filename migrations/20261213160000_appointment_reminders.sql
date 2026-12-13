-- Appointment reminders: a message queued before a test drive, released into
-- the buyer's thread when it is due. The booking page keeps the lead time next
-- to its other settings. Delivery outside Pitlane still needs a carrier.
create table if not exists public.appointment_reminders (
  id text primary key,
  owner_sub text not null,
  appointment_id text not null,
  contact_id text not null,
  starts_at bigint not null,
  channel text not null default 'sms',
  hours_before bigint not null default 24,
  body text not null,
  due_at bigint not null,
  sent_at bigint,
  canceled_at bigint,
  created_at bigint not null
);

create index if not exists appointment_reminders_owner on public.appointment_reminders(owner_sub, sent_at, canceled_at, due_at);
create index if not exists appointment_reminders_appointment on public.appointment_reminders(owner_sub, appointment_id);

alter table public.appointment_reminders enable row level security;

alter table public.booking_settings add column if not exists reminder_hours bigint not null default 24;
