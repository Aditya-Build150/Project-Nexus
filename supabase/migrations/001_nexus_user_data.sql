-- Project Nexus: per-user data model
-- Run this migration in Supabase SQL Editor before enabling persistent chat storage.
create extension if not exists pgcrypto;

create table if not exists public.nexus_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.nexus_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) <= 20000),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id)
    references public.nexus_conversations(id, user_id) on delete cascade
);

create table if not exists public.nexus_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_theme text not null default 'midnight' check (chat_theme in ('midnight','ocean','light')),
  updated_at timestamptz not null default now()
);

create table if not exists public.nexus_ai_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nexus_conversations enable row level security;
alter table public.nexus_messages enable row level security;
alter table public.nexus_preferences enable row level security;
alter table public.nexus_ai_memories enable row level security;

drop policy if exists "Users manage their conversations" on public.nexus_conversations;
create policy "Users manage their conversations" on public.nexus_conversations
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their messages" on public.nexus_messages;
create policy "Users manage their messages" on public.nexus_messages
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their preferences" on public.nexus_preferences;
create policy "Users manage their preferences" on public.nexus_preferences
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their AI memories" on public.nexus_ai_memories;
create policy "Users manage their AI memories" on public.nexus_ai_memories
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.nexus_conversations to authenticated;
grant select, insert, update, delete on public.nexus_messages to authenticated;
grant select, insert, update, delete on public.nexus_preferences to authenticated;
grant select, insert, update, delete on public.nexus_ai_memories to authenticated;
