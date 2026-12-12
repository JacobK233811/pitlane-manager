-- AI receptionist: the agent, its knowledge base and its website conversations.
-- Generated from the statements added to src/worker/db.ts.

create table if not exists public.ai_agents (
  id text primary key,
  owner_sub text not null,
  widget_key text not null unique,
  name text not null default 'Receptionist',
  business_name text not null default '',
  mode text not null default 'autopilot',
  active bigint not null default 0,
  greeting text not null default '',
  personality text not null default '',
  goal text not null default '',
  extra_info text not null default '',
  hours text not null default '',
  response_delay_sec bigint not null default 8,
  max_messages bigint not null default 15,
  stop_phrases text not null default '[]',
  handover_phrases text not null default '[]',
  follow_up_enabled bigint not null default 1,
  follow_ups text not null default '[]',
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists ai_agents_owner on public.ai_agents(owner_sub);

create table if not exists public.ai_knowledge (
  id text primary key,
  owner_sub text not null,
  kind text not null default 'text',
  title text not null,
  question text,
  body text not null,
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists ai_knowledge_owner on public.ai_knowledge(owner_sub, created_at);

create table if not exists public.ai_sessions (
  id text primary key,
  owner_sub text not null,
  agent_id text not null,
  visitor_name text,
  visitor_phone text,
  visitor_email text,
  contact_id text,
  deal_id text,
  page_url text,
  status text not null default 'bot',
  turns bigint not null default 0,
  follow_ups_sent bigint not null default 0,
  last_message text not null default '',
  last_message_at bigint not null,
  last_visitor_at bigint,
  last_bot_at bigint,
  created_at bigint not null
);

create index if not exists ai_sessions_owner on public.ai_sessions(owner_sub, last_message_at desc);

create table if not exists public.ai_messages (
  id text primary key,
  owner_sub text not null,
  session_id text not null,
  role text not null,
  body text not null,
  created_at bigint not null
);

create index if not exists ai_messages_session on public.ai_messages(owner_sub, session_id, created_at);

alter table public.ai_agents enable row level security;
alter table public.ai_knowledge enable row level security;
alter table public.ai_sessions enable row level security;
alter table public.ai_messages enable row level security;
