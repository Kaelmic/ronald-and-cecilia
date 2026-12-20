-- =====================================================================
-- Wedding admin dashboard: migration 001
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to run again (idempotent). Run 000_schema_check.sql first.
--
-- What it does
--   * Adds an allow-list of administrators (wedding_admins). Signing in
--     alone grants nothing; a user must be listed here.
--   * Adds READ policies so listed administrators can read invitations,
--     RSVPs and messages (including hidden notes). Policies are additive:
--     the public site's existing policies and functions are not touched.
--   * Adds admin-only tables for phone numbers, "sent" tracking and
--     dashboard settings.
--   * Adds wedding_admin_* functions for every write. Each one re-checks
--     that the caller is an administrator and enforces the invitation
--     rules on the server.
--   * Adds messages and rsvps to the Realtime publication. Realtime
--     applies the same RLS policies, so only administrators receive
--     RSVP rows; the public could already read approved notes.
--
-- What it does NOT do
--   * It does not change, drop or replace any existing policy, function,
--     trigger, column or row.
--   * It does not create any administrator. See 010_add_administrator.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Preflight: stop early, with a readable message, if the schema is not
--    what this migration expects.
-- ---------------------------------------------------------------------
do $$
declare
  missing text;
  t record;
begin
  select string_agg(x.tbl || '.' || x.col, ', ') into missing
  from (values
    ('wedding_invitations','id'), ('wedding_invitations','token'),
    ('wedding_invitations','name'), ('wedding_invitations','max_guests'),
    ('wedding_invitations','active'), ('wedding_invitations','created_at'),
    ('rsvps','id'), ('rsvps','invitation_id'), ('rsvps','attending'),
    ('rsvps','guest_count'), ('rsvps','edit_count'),
    ('messages','id'), ('messages','invitation_id'), ('messages','approved'),
    ('messages','updated_at')
  ) as x(tbl, col)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = x.tbl and c.column_name = x.col
  );
  if missing is not null then
    raise exception 'Missing expected columns: %. Run 000_schema_check.sql and compare with the spec.', missing;
  end if;

  -- id columns must be uuid because the admin tables reference them.
  for t in
    select table_name, column_name, data_type
    from information_schema.columns
    where table_schema = 'public'
      and ((table_name = 'wedding_invitations' and column_name = 'id')
        or (table_name = 'rsvps'    and column_name in ('id', 'invitation_id'))
        or (table_name = 'messages' and column_name in ('id', 'invitation_id')))
      and data_type <> 'uuid'
  loop
    raise exception '%.% is % but this migration expects uuid.', t.table_name, t.column_name, t.data_type;
  end loop;

  -- Refuse to grant read access on a table that has row level security off,
  -- because the grant would then be visible to every signed-in user.
  for t in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('wedding_invitations', 'rsvps', 'messages')
      and not c.relrowsecurity
  loop
    raise exception 'Row level security is OFF on public.%. Turn it on (and confirm the public site still works) before running this migration.', t.relname;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 1. Administrators
-- ---------------------------------------------------------------------
create table if not exists public.wedding_admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  email    text,
  note     text,
  added_at timestamptz not null default now()
);

alter table public.wedding_admins enable row level security;
revoke all on public.wedding_admins from anon, authenticated;
grant select on public.wedding_admins to authenticated;

drop policy if exists "Admins read their own row" on public.wedding_admins;
create policy "Admins read their own row"
  on public.wedding_admins for select to authenticated
  using (user_id = auth.uid());

create or replace function public.wedding_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.wedding_admins a where a.user_id = auth.uid());
$$;

revoke all on function public.wedding_is_admin() from public, anon;
grant execute on function public.wedding_is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 2. Admin-only data kept OUT of the public tables
--    (phone numbers, delivery tracking, settings)
-- ---------------------------------------------------------------------
create table if not exists public.wedding_invitation_admin (
  invitation_id     uuid primary key references public.wedding_invitations (id) on delete cascade,
  phone             text check (phone is null or phone ~ '^[0-9]{7,15}$'),
  first_sent_at     timestamptz,
  sent_at           timestamptz,
  sent_channel      text check (sent_channel is null
                      or sent_channel in ('whatsapp', 'messenger', 'email', 'sms', 'in_person', 'other')),
  create_request_id uuid unique,
  created_by        uuid,
  updated_at        timestamptz not null default now()
);

alter table public.wedding_invitation_admin enable row level security;
revoke all on public.wedding_invitation_admin from anon, authenticated;
grant select on public.wedding_invitation_admin to authenticated;

drop policy if exists "Admins read invitation admin data" on public.wedding_invitation_admin;
create policy "Admins read invitation admin data"
  on public.wedding_invitation_admin for select to authenticated
  using (public.wedding_is_admin());

create table if not exists public.wedding_admin_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.wedding_admin_settings enable row level security;
revoke all on public.wedding_admin_settings from anon, authenticated;
grant select on public.wedding_admin_settings to authenticated;

drop policy if exists "Admins read settings" on public.wedding_admin_settings;
create policy "Admins read settings"
  on public.wedding_admin_settings for select to authenticated
  using (public.wedding_is_admin());

-- ---------------------------------------------------------------------
-- 3. Read access for administrators on the existing tables.
--    Policies are permissive, so they are OR-ed with the public ones.
--    Only SELECT is granted: every admin write goes through the
--    functions in section 4.
-- ---------------------------------------------------------------------
grant select on public.wedding_invitations to authenticated;
grant select on public.rsvps               to authenticated;
grant select on public.messages            to authenticated;

drop policy if exists "Admins read invitations" on public.wedding_invitations;
create policy "Admins read invitations"
  on public.wedding_invitations for select to authenticated
  using (public.wedding_is_admin());

drop policy if exists "Admins read rsvps" on public.rsvps;
create policy "Admins read rsvps"
  on public.rsvps for select to authenticated
  using (public.wedding_is_admin());

drop policy if exists "Admins read all messages" on public.messages;
create policy "Admins read all messages"
  on public.messages for select to authenticated
  using (public.wedding_is_admin());

-- ---------------------------------------------------------------------
-- 4. Admin functions. All are SECURITY DEFINER, pin search_path, check the
--    caller first, and are executable by signed-in users only (the check
--    inside is what actually decides).
-- ---------------------------------------------------------------------

-- Shared guard.
create or replace function public.wedding_require_admin()
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.wedding_is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.wedding_require_admin() from public, anon, authenticated;

-- Create an invitation. p_request_id makes retries safe: sending the same
-- request id twice returns the first invitation instead of making another.
create or replace function public.wedding_admin_create_invitation(
  p_name        text,
  p_max_guests  integer,
  p_phone       text default null,
  p_request_id  uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_existing uuid;
  v_inv public.wedding_invitations%rowtype;
begin
  perform public.wedding_require_admin();

  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Please enter a name (up to 80 characters).' using errcode = 'P0001';
  end if;
  if p_max_guests is null or p_max_guests < 1 or p_max_guests > 10 then
    raise exception 'The number of people invited must be between 1 and 10.' using errcode = 'P0001';
  end if;
  if v_phone is not null and v_phone !~ '^[0-9]{7,15}$' then
    raise exception 'Phone number must be 7 to 15 digits including the country code.' using errcode = 'P0001';
  end if;

  if p_request_id is not null then
    select a.invitation_id into v_existing
    from public.wedding_invitation_admin a
    where a.create_request_id = p_request_id;
    if v_existing is not null then
      select * into v_inv from public.wedding_invitations where id = v_existing;
      return jsonb_build_object('id', v_inv.id, 'token', v_inv.token, 'name', v_inv.name,
        'max_guests', v_inv.max_guests, 'active', v_inv.active, 'duplicate_request', true);
    end if;
  end if;

  insert into public.wedding_invitations (token, name, max_guests, active)
  values (gen_random_uuid(), v_name, p_max_guests, true)
  returning * into v_inv;

  insert into public.wedding_invitation_admin (invitation_id, phone, create_request_id, created_by)
  values (v_inv.id, v_phone, p_request_id, auth.uid());

  return jsonb_build_object('id', v_inv.id, 'token', v_inv.token, 'name', v_inv.name,
    'max_guests', v_inv.max_guests, 'active', v_inv.active, 'duplicate_request', false);
end;
$$;

-- Edit display name and allowance (and optionally the phone number).
-- Refuses to reduce the allowance below an already accepted party size.
-- It never edits the guest's RSVP.
create or replace function public.wedding_admin_update_invitation(
  p_id            uuid,
  p_name          text,
  p_max_guests    integer,
  p_phone         text default null,
  p_update_phone  boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_inv public.wedding_invitations%rowtype;
  v_accepted integer;
begin
  perform public.wedding_require_admin();

  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Please enter a name (up to 80 characters).' using errcode = 'P0001';
  end if;
  if p_max_guests is null or p_max_guests < 1 or p_max_guests > 10 then
    raise exception 'The number of people invited must be between 1 and 10.' using errcode = 'P0001';
  end if;
  if p_update_phone and v_phone is not null and v_phone !~ '^[0-9]{7,15}$' then
    raise exception 'Phone number must be 7 to 15 digits including the country code.' using errcode = 'P0001';
  end if;

  select * into v_inv from public.wedding_invitations where id = p_id for update;
  if not found then
    raise exception 'That invitation no longer exists.' using errcode = 'P0001';
  end if;

  select r.guest_count into v_accepted
  from public.rsvps r
  where r.invitation_id = p_id and r.attending is true
  limit 1;

  if v_accepted is not null and p_max_guests < v_accepted then
    raise exception 'Cannot lower this to % people: they have already said yes for % people. Ask them to change their reply first, or keep it at % or more.',
      p_max_guests, v_accepted, v_accepted using errcode = 'P0001';
  end if;

  update public.wedding_invitations
     set name = v_name, max_guests = p_max_guests
   where id = p_id
   returning * into v_inv;

  insert into public.wedding_invitation_admin (invitation_id) values (p_id)
  on conflict (invitation_id) do nothing;

  if p_update_phone then
    update public.wedding_invitation_admin
       set phone = v_phone, updated_at = now()
     where invitation_id = p_id;
  end if;

  return jsonb_build_object('id', v_inv.id, 'token', v_inv.token, 'name', v_inv.name,
    'max_guests', v_inv.max_guests, 'active', v_inv.active);
end;
$$;

create or replace function public.wedding_admin_set_invitation_active(
  p_id uuid, p_active boolean
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.wedding_invitations%rowtype;
begin
  perform public.wedding_require_admin();
  if p_active is null then
    raise exception 'Choose active or inactive.' using errcode = 'P0001';
  end if;
  update public.wedding_invitations set active = p_active where id = p_id returning * into v_inv;
  if not found then
    raise exception 'That invitation no longer exists.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('id', v_inv.id, 'active', v_inv.active);
end;
$$;

-- Record that the admin has manually confirmed sending (or clear it).
create or replace function public.wedding_admin_record_sent(
  p_id uuid, p_channel text default 'other', p_sent boolean default true
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.wedding_invitation_admin%rowtype;
begin
  perform public.wedding_require_admin();
  if not exists (select 1 from public.wedding_invitations where id = p_id) then
    raise exception 'That invitation no longer exists.' using errcode = 'P0001';
  end if;
  if p_sent and (p_channel is null
      or p_channel not in ('whatsapp', 'messenger', 'email', 'sms', 'in_person', 'other')) then
    raise exception 'Choose how it was sent.' using errcode = 'P0001';
  end if;

  insert into public.wedding_invitation_admin (invitation_id) values (p_id)
  on conflict (invitation_id) do nothing;

  if p_sent then
    update public.wedding_invitation_admin
       set sent_at = now(), first_sent_at = coalesce(first_sent_at, now()),
           sent_channel = p_channel, updated_at = now()
     where invitation_id = p_id returning * into v_row;
  else
    update public.wedding_invitation_admin
       set sent_at = null, first_sent_at = null, sent_channel = null, updated_at = now()
     where invitation_id = p_id returning * into v_row;
  end if;

  return jsonb_build_object('invitation_id', v_row.invitation_id, 'sent_at', v_row.sent_at,
    'first_sent_at', v_row.first_sent_at, 'sent_channel', v_row.sent_channel);
end;
$$;

-- Hide or restore a guest note. Only the "approved" flag changes.
create or replace function public.wedding_admin_set_message_approved(
  p_id uuid, p_approved boolean
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_msg public.messages%rowtype;
begin
  perform public.wedding_require_admin();
  if p_approved is null then
    raise exception 'Choose visible or hidden.' using errcode = 'P0001';
  end if;
  -- Lets the optional guard trigger (002) tell an administrator's change
  -- apart from a guest edit.
  perform set_config('app.admin_moderation', 'on', true);
  update public.messages set approved = p_approved where id = p_id returning * into v_msg;
  if not found then
    raise exception 'That note no longer exists.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('id', v_msg.id, 'approved', v_msg.approved);
end;
$$;

-- Explicitly attach an older, unlinked RSVP or note to an invitation.
-- Never matches by name; the administrator picks the invitation.
create or replace function public.wedding_admin_link_record(
  p_kind text, p_record_id uuid, p_invitation_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.wedding_invitations%rowtype;
  v_rsvp public.rsvps%rowtype;
  v_msg public.messages%rowtype;
begin
  perform public.wedding_require_admin();

  select * into v_inv from public.wedding_invitations where id = p_invitation_id for update;
  if not found then
    raise exception 'Choose an invitation to link to.' using errcode = 'P0001';
  end if;

  if p_kind = 'rsvp' then
    select * into v_rsvp from public.rsvps where id = p_record_id for update;
    if not found then
      raise exception 'That RSVP no longer exists.' using errcode = 'P0001';
    end if;
    if v_rsvp.invitation_id is not null then
      raise exception 'That RSVP is already linked to an invitation.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.rsvps where invitation_id = p_invitation_id) then
      raise exception 'That invitation already has an RSVP. There can be only one per invitation.' using errcode = 'P0001';
    end if;
    if v_rsvp.attending is true and v_rsvp.guest_count > v_inv.max_guests then
      raise exception 'That RSVP is for % people but the invitation allows %. Raise the allowance first.',
        v_rsvp.guest_count, v_inv.max_guests using errcode = 'P0001';
    end if;
    update public.rsvps set invitation_id = p_invitation_id where id = p_record_id;
  elsif p_kind = 'message' then
    select * into v_msg from public.messages where id = p_record_id for update;
    if not found then
      raise exception 'That note no longer exists.' using errcode = 'P0001';
    end if;
    if v_msg.invitation_id is not null then
      raise exception 'That note is already linked to an invitation.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.messages where invitation_id = p_invitation_id) then
      raise exception 'That invitation already has a note. There can be only one per invitation.' using errcode = 'P0001';
    end if;
    update public.messages set invitation_id = p_invitation_id where id = p_record_id;
  else
    raise exception 'Unknown record type.' using errcode = 'P0001';
  end if;

  return jsonb_build_object('kind', p_kind, 'record_id', p_record_id, 'invitation_id', p_invitation_id);
end;
$$;

-- Settings. Only the keys below are accepted; everything is validated.
create or replace function public.wedding_admin_save_settings(p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  k text;
  v jsonb;
  s text;
  allowed constant text[] := array['site_url', 'rsvp_deadline', 'message_template',
                                   'reminder_template', 'default_country_code'];
begin
  perform public.wedding_require_admin();
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'Settings must be an object.' using errcode = 'P0001';
  end if;

  for k, v in select * from jsonb_each(p_settings) loop
    if not (k = any (allowed)) then
      raise exception 'Unknown setting: %', k using errcode = 'P0001';
    end if;
    if jsonb_typeof(v) <> 'string' then
      raise exception 'Setting % must be text.', k using errcode = 'P0001';
    end if;
    s := v #>> '{}';
    if k = 'site_url' and s !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^\s?#]*)?$' then
      raise exception 'Website URL must start with https:// and have no query string.' using errcode = 'P0001';
    elsif k = 'rsvp_deadline' and s !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'RSVP deadline must be a date.' using errcode = 'P0001';
    elsif k in ('message_template', 'reminder_template') and (char_length(btrim(s)) = 0 or char_length(s) > 2000) then
      raise exception 'Message templates must be 1 to 2000 characters.' using errcode = 'P0001';
    elsif k = 'default_country_code' and s !~ '^[0-9]{1,4}$' then
      raise exception 'Country code must be 1 to 4 digits, without +.' using errcode = 'P0001';
    end if;
    if k = 'rsvp_deadline' then
      perform s::date;  -- rejects impossible dates such as 2027-02-31
    end if;

    insert into public.wedding_admin_settings (key, value, updated_by)
    values (k, v, auth.uid())
    on conflict (key) do update
      set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  end loop;

  return (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.wedding_admin_settings);
end;
$$;

-- Lock down execution: signed-in users only (the guard inside decides).
do $$
declare
  f text;
begin
  foreach f in array array[
    'wedding_admin_create_invitation(text, integer, text, uuid)',
    'wedding_admin_update_invitation(uuid, text, integer, text, boolean)',
    'wedding_admin_set_invitation_active(uuid, boolean)',
    'wedding_admin_record_sent(uuid, text, boolean)',
    'wedding_admin_set_message_approved(uuid, boolean)',
    'wedding_admin_link_record(text, uuid, uuid)',
    'wedding_admin_save_settings(jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. Realtime: let the dashboard hear about new and edited notes / RSVPs.
--    postgres_changes events are filtered by the subscriber's RLS policies.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rsvps') then
      alter publication supabase_realtime add table public.rsvps;
    end if;
  else
    raise warning 'Publication supabase_realtime not found; enable Realtime for messages and rsvps in the dashboard.';
  end if;
end $$;

-- Done. Next: create the administrator users and run 010_add_administrator.sql.
