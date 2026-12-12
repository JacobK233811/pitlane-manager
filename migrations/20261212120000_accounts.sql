-- Password accounts and sessions, for a database that was created before the
-- login existed. Both tables are in the initial schema too, so this file is
-- idempotent and safe to run on a fresh database.
create table if not exists public.users (
  id text primary key,
  email text not null unique,
  name text not null default '',
  password_hash text not null,
  role text not null default 'owner',
  workspace_name text not null default '',
  created_at bigint not null,
  disabled_at bigint
);

create index if not exists users_email on public.users(email);

create table if not exists public.sessions (
  token_hash text primary key,
  user_id text not null,
  created_at bigint not null,
  expires_at bigint not null
);

create index if not exists sessions_user on public.sessions(user_id);

alter table public.users enable row level security;
alter table public.sessions enable row level security;
