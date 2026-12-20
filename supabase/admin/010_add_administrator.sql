-- =====================================================================
-- 010_add_administrator.sql   (one-time manual step, repeat per admin)
--
-- 1. Create the user first: Supabase > Authentication > Users > Add user
--    (tick "Auto Confirm User"), with their real email and a strong,
--    unique password. Do this for Ronald and for Cecilia.
-- 2. Edit the email list below, then run this in the SQL Editor.
-- 3. Authentication > Sign In / Providers: turn OFF "Allow new users to
--    sign up" so nobody can create accounts from the public key.
--
-- Being in this table is what makes someone an administrator. A person
-- who can sign in but is not listed sees "not authorised" and the database
-- refuses every admin read and write.
--
-- To remove an administrator:
--   delete from public.wedding_admins where email = 'someone@example.com';
-- =====================================================================
insert into public.wedding_admins (user_id, email, note)
select u.id, u.email, 'added by SQL'
from auth.users u
where lower(u.email) in (
  lower('REPLACE-WITH-RONALDS-EMAIL'),
  lower('REPLACE-WITH-CECILIAS-EMAIL')
)
on conflict (user_id) do nothing;

-- Check the result: it should list exactly the people you expect.
select email, added_at from public.wedding_admins order by added_at;
