-- The reminder lead time belongs to the workspace, not to the booking link.
-- Copy a custom value from the old booking-page column once, then reset that
-- column so a later run cannot overwrite a setting changed in Settings.
alter table public.workspaces add column if not exists reminder_hours bigint not null default 24;

update public.workspaces set reminder_hours = coalesce((
  select bs.reminder_hours
  from public.booking_settings bs
  where bs.owner_sub = workspaces.owner_sub and bs.reminder_hours <> 24
), reminder_hours);

update public.booking_settings set reminder_hours = 24;
