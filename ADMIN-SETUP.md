# Wedding admin dashboard: setup guide

The dashboard lives at **`/admin/`** on your site, for example
`https://ronaldandcecilia.primeridgestudios.com/admin/`.
The public wedding pages are **not changed** in any way.

Nothing here is published yet. The files are only in the project folder until you commit and push them.

## What was added

| Where | What |
|---|---|
| `admin/` | The dashboard (`index.html`, `admin.css`, and several `.js` files). `vendor/supabase.js` is a copy of the official Supabase library, so no outside scripts are loaded. |
| `supabase/admin/000_schema_check.sql` | Read-only report of your live database. Run it first. |
| `supabase/admin/001_admin_dashboard.sql` | The one required database change. Safe to run twice. |
| `supabase/admin/002_optional_preserve_moderation.sql` | Optional safety net, explained in step 3. |
| `supabase/admin/010_add_administrator.sql` | Lets you choose who may use the dashboard. |
| `tests/` | Automated checks (not needed for normal use). |

## One-time setup (about 15 minutes)

Everything below is done in your Supabase project, in the browser.

### 1. Check the database (read-only)
1. Supabase > **SQL Editor** > New query.
2. Paste `000_schema_check.sql` > **Run**. It returns one cell of text. It holds no guest names or links, only the structure.
3. Look at `rls_enabled`: all three tables (`wedding_invitations`, `rsvps`, `messages`) must say `true`. If any says `false`, stop and fix that first (the next step refuses to run otherwise, on purpose).
4. Keep the text. If anything in the next steps behaves oddly, it is what to compare against.

### 2. Add the dashboard's database parts
1. New query > paste `001_admin_dashboard.sql` > **Run**.
2. It must finish with "Success". If it reports a missing column or a wrong type, it tells you which one; nothing is changed in that case.

### 3. (Optional) Keep hidden notes hidden when a guest edits them
You asked that editing a note never changes whether it is hidden. That behaviour belongs to the website's existing `wedding_save_note` function, which is not in this project, so it could not be checked from here.
- In the step 1 report, open `functions` > `wedding_save_note`. If it never touches `approved` when updating, you are fine.
- If it does, or you are unsure, run `002_optional_preserve_moderation.sql`. It makes the database itself refuse any change to hidden/shown that comes from a guest.

### 4. Create the two logins
1. Supabase > **Authentication > Users > Add user** > "Create new user".
2. Enter Ronald's real email and a long, unique password. Tick **Auto Confirm User**. Repeat for Cecilia.
3. Authentication > **Sign In / Providers**: switch **off** "Allow new users to sign up".
4. Optional: add a trusted helper the same way.

### 5. Choose who is allowed in
1. Open `010_add_administrator.sql`, replace the two `REPLACE-WITH-…` emails with the real ones (add more lines for helpers).
2. Paste it into a new query > **Run**. The result list must show exactly the people you expect.

Signing in alone does nothing. Someone who can sign in but is not on this list sees "Not authorised" and the database refuses to give them anything. To remove someone: `delete from public.wedding_admins where email = 'their@email';`

### 6. Realtime
Step 2 already switches live updates on for `messages` and `rsvps`. If you see a warning that the `supabase_realtime` publication was not found, turn on Realtime for those two tables under Database > Replication.

## Putting it online (when you are ready)
The site is on GitHub Pages, so no build step is needed.
1. Commit the new `admin/`, `supabase/admin/`, `tests/` files and this guide.
2. Push to `main`. GitHub Pages publishes it within a minute or two.
3. Open `/admin/`, sign in, and run through the checklist below.

Nothing else on the site, DNS or Cloudflare needs to change.

## Quick checklist after the first sign-in
- [ ] Overview shows your real counts.
- [ ] Create a test invitation. Copy its link; open it in a private window; the RSVP page should recognise it.
- [ ] Press "Copy message" and paste it somewhere: the name, number of people, link and date are right.
- [ ] "Open WhatsApp" opens WhatsApp with the message and sends nothing. The invitation still shows "Not sent".
- [ ] Turn the test link off, then back on. Delete nothing; just turn the test invitation off.
- [ ] Leave a test note from the guest page: it appears on Messages within a couple of seconds. Hide it, then restore it.
- [ ] Sign in with a non-listed account (any test user): you see "Not authorised".

## How things are counted
- **Invitations** are links (one per person or family). **People coming** adds up the number each "Yes" reply gave.
- Turned-off invitations are not counted anywhere; the Overview says how many are left out and how many people they hold.
- Replies and notes without an invitation (older ones) are listed separately and never counted or matched by name. You can connect one yourself, and only to an invitation that has no reply or note yet.
- Lowering the number of people below what a family already accepted is blocked, and their reply is never altered.

## Assumptions to know about
- **Live database not inspected.** There was no access to your Supabase project, so the dashboard is built from the repo, the public site's code and the tables you described. Steps 1 and 2 are the safety checks for that.
- **Rules from your brief that live in the website's own functions** (one reply per invitation, 3 changes, unlimited note edits, identical resubmissions not using an edit) are left alone. The dashboard only *reads* `edit_count` and shows "3 minus used" (`rsvpEditLimit` in `admin/config.js`).
- **People per invitation: 1 to 10**, matching the 0–10 limit in the original `rsvps` table. If your real limit differs, change `maxAllowance` in `admin/config.js` and the two `10`s in function `wedding_admin_create_invitation` / `wedding_admin_update_invitation`.
- **Hiding a note** only changes whether it is shown. If your `messages` table has a trigger that refreshes `updated_at` on any change, hiding can make the note look "changed"; the step 1 report lists triggers.
- **Reply-by date and website address in Settings** only affect messages made in this dashboard. The public site's own date lives in `script.js` (`rsvpBy`). The dashboard says so on screen.
- **Phone numbers, "sent" times and settings** are stored in new admin-only tables, not on the public ones.
- **No password reset page.** Reset a password in Supabase > Authentication > Users.
- The dashboard page asks browsers not to index it, but it is not secret by URL: the sign-in and the database rules are what protect it.

## Security summary
- Only the public (publishable) key is in the page; the same one your website already uses. No secret key or password is anywhere in the code.
- All reads and writes are checked by the database (row-level security and functions that check the administrator list first). Hiding buttons is never relied on.
- Guest text is always shown as plain text, never as page code.
- Downloads guard against spreadsheet formula tricks.
- An expired session shows a "Please sign in again" box without losing what you were typing.

## Running the automated tests (optional)
```
cd tests
npm install
npm test
```
`db.test.mjs` runs the SQL against an in-memory Postgres (access control, one-invitation-once, reduction blocking, hide/restore, links). `lib.test.mjs` covers links, messages, phone numbers, CSV and the totals.
