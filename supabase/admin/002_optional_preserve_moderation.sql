-- =====================================================================
-- 002_optional_preserve_moderation.sql   (OPTIONAL)
--
-- Requirement: when a guest edits their note, its moderation status
-- (visible / hidden) must not change.
--
-- That behaviour lives in the existing wedding_save_note function, which
-- this project's repo does not contain. Check it with 000_schema_check.sql
-- (functions > wedding_save_note). If that function already leaves
-- "approved" alone on edit, you do NOT need this file.
--
-- If it does not, this trigger enforces the rule in the database: a change
-- to "approved" is only accepted when
--   * it comes from wedding_admin_set_message_approved (dashboard), or
--   * it comes from a direct database session (Table Editor / SQL Editor),
--     which carries no API request context.
-- Anything arriving through the public API (guests, via PostgREST, which
-- always sets request.jwt.claims) keeps the previous value. New notes are
-- unaffected because the trigger only runs on UPDATE.
--
-- To undo:  drop trigger if exists wedding_keep_moderation on public.messages;
-- =====================================================================
create or replace function public.wedding_keep_moderation()
returns trigger
language plpgsql
as $$
begin
  if new.approved is distinct from old.approved
     and coalesce(current_setting('app.admin_moderation', true), '') <> 'on'
     and nullif(current_setting('request.jwt.claims', true), '') is not null then
    new.approved := old.approved;
  end if;
  return new;
end;
$$;

drop trigger if exists wedding_keep_moderation on public.messages;
create trigger wedding_keep_moderation
  before update on public.messages
  for each row execute function public.wedding_keep_moderation();
