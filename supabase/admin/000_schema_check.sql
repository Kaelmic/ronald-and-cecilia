-- =====================================================================
-- 000_schema_check.sql  (READ ONLY: changes nothing)
-- Run in Supabase > SQL Editor. It returns ONE row with ONE json cell that
-- describes the live tables, constraints, RLS, policies, triggers, grants,
-- functions and Realtime setup the dashboard depends on.
-- It contains no guest rows and no invitation tokens, only structure.
-- Click the cell, copy the json, and keep it (or paste it back to review).
--
-- Look for these first:
--   rls_enabled  must be true for wedding_invitations, rsvps, messages
--   functions.wedding_save_note: does it leave "approved" alone on edit?
--   triggers.messages: anything that rewrites approved / updated_at?
--   check constraints on max_guests / guest_count (allowance limits)
-- =====================================================================
select jsonb_pretty(jsonb_build_object(
  'columns', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'table', table_name, 'column', column_name, 'type', data_type,
             'nullable', is_nullable, 'default', column_default)
           order by table_name, ordinal_position), '[]')
    from information_schema.columns
    where table_schema = 'public'
      and table_name in ('wedding_invitations', 'rsvps', 'messages')),
  'constraints', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'table', c.relname, 'name', k.conname, 'definition', pg_get_constraintdef(k.oid))
           order by c.relname, k.conname), '[]')
    from pg_constraint k
    join pg_class c on c.oid = k.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('wedding_invitations', 'rsvps', 'messages')),
  'indexes', (
    select coalesce(jsonb_agg(jsonb_build_object('table', tablename, 'definition', indexdef)
           order by tablename, indexname), '[]')
    from pg_indexes
    where schemaname = 'public' and tablename in ('wedding_invitations', 'rsvps', 'messages')),
  'rls_enabled', (
    select coalesce(jsonb_object_agg(c.relname, c.relrowsecurity), '{}')
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('wedding_invitations', 'rsvps', 'messages')),
  'policies', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'table', tablename, 'name', policyname, 'command', cmd, 'roles', roles,
             'using', qual, 'with_check', with_check)
           order by tablename, policyname), '[]')
    from pg_policies
    where schemaname = 'public' and tablename in ('wedding_invitations', 'rsvps', 'messages')),
  'table_grants', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'table', table_name, 'grantee', grantee, 'privilege', privilege_type)
           order by table_name, grantee, privilege_type), '[]')
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in ('wedding_invitations', 'rsvps', 'messages')
      and grantee in ('anon', 'authenticated')),
  'triggers', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'table', c.relname, 'name', t.tgname, 'definition', pg_get_triggerdef(t.oid))
           order by c.relname, t.tgname), '[]')
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and not t.tgisinternal
      and c.relname in ('wedding_invitations', 'rsvps', 'messages')),
  'functions', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'name', p.proname, 'security_definer', p.prosecdef,
             'definition', pg_get_functiondef(p.oid))
           order by p.proname), '[]')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'wedding\_%' and p.proname not like 'wedding\_admin\_%'
      and p.proname not in ('wedding_is_admin', 'wedding_require_admin')),
  'realtime_tables', (
    select coalesce(jsonb_agg(schemaname || '.' || tablename order by tablename), '[]')
    from pg_publication_tables where pubname = 'supabase_realtime'),
  'auth_users_count', (select count(*) from auth.users)
)) as schema_report;
