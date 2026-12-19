-- Wedding album: Supabase setup
-- Run this once in your project: Dashboard > SQL Editor > New query > paste > Run.
-- Then copy your Project URL and anon / publishable key (Project Settings > API)
-- into CONFIG.supabase in index.html.

-- ============================================================
-- 1. Messages for the couple (public wall)
-- ============================================================
create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  message    text not null check (char_length(btrim(message)) between 1 and 500),
  approved   boolean not null default true
);

create index if not exists messages_created_at_idx on public.messages (created_at desc);

alter table public.messages enable row level security;

-- Guests can read approved notes.
drop policy if exists "Anyone can read approved messages" on public.messages;
create policy "Anyone can read approved messages"
  on public.messages for select
  to anon, authenticated
  using (approved = true);

-- Guests can add a note, but cannot add one that is already hidden.
drop policy if exists "Anyone can leave a message" on public.messages;
create policy "Anyone can leave a message"
  on public.messages for insert
  to anon, authenticated
  with check (approved = true);

grant select, insert on public.messages to anon, authenticated;

-- To hide a note: Table Editor > messages > set approved to false on that row.

-- ============================================================
-- 2. RSVPs (private: guests can send, only you can read)
-- ============================================================
create table if not exists public.rsvps (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  email       text check (email is null or char_length(email) <= 120),
  attending   boolean not null,
  guest_count integer not null default 1 check (guest_count between 0 and 10),
  guest_names text check (guest_names is null or char_length(guest_names) <= 300),
  dietary     text check (dietary is null or char_length(dietary) <= 200),
  song        text check (song is null or char_length(song) <= 120)
);

alter table public.rsvps enable row level security;

drop policy if exists "Anyone can send an RSVP" on public.rsvps;
create policy "Anyone can send an RSVP"
  on public.rsvps for insert
  to anon, authenticated
  with check (true);

-- No select policy on purpose: the public key cannot read RSVPs.
-- You read them in Table Editor, or with a query like the one below.
grant insert on public.rsvps to anon, authenticated;

-- Handy totals for the dashboard:
-- select
--   count(*) filter (where attending)                    as replies_yes,
--   count(*) filter (where not attending)                as replies_no,
--   coalesce(sum(guest_count) filter (where attending),0) as total_guests
-- from public.rsvps;
