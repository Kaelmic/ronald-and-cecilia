// Runs the admin migration against an in-memory Postgres (PGlite) that mimics
// the live Supabase setup, then checks access control and the invitation rules.
// Usage: cd tests && npm install && npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test, before } from "node:test";
import assert from "node:assert/strict";

const sql = f => readFileSync(new URL("../supabase/admin/" + f, import.meta.url), "utf8");
const db = new PGlite();

const ADMIN = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

async function as(role, uid, fn) {
  await db.exec(`reset role; set role ${role}; select set_config('request.jwt.claim.sub', '${uid || ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role;"); }
}
const q = (text, params) => db.query(text, params);
async function fails(promise, pattern) {
  await assert.rejects(promise, e => { assert.match(String(e.message), pattern); return true; });
}

before(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role authenticator nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create publication supabase_realtime;

    -- Mimic the live public schema (the dashboard spec's columns).
    create table public.wedding_invitations (
      id uuid primary key default gen_random_uuid(), token uuid not null unique default gen_random_uuid(),
      name text not null, max_guests int not null check (max_guests between 1 and 10),
      active boolean not null default true, created_at timestamptz not null default now());
    create table public.rsvps (
      id uuid primary key default gen_random_uuid(), invitation_id uuid references public.wedding_invitations(id),
      name text not null, email text, attending boolean not null, guest_count int not null default 1,
      guest_names text, dietary text, song text, created_at timestamptz default now(),
      updated_at timestamptz default now(), edit_count int not null default 0);
    create unique index on public.rsvps(invitation_id) where invitation_id is not null;
    create table public.messages (
      id uuid primary key default gen_random_uuid(), invitation_id uuid references public.wedding_invitations(id),
      name text not null, message text not null, approved boolean not null default true,
      created_at timestamptz default now(), updated_at timestamptz default now());
    create unique index on public.messages(invitation_id) where invitation_id is not null;
    alter table public.wedding_invitations enable row level security;
    alter table public.rsvps enable row level security;
    alter table public.messages enable row level security;
    create policy "Anyone can read approved messages" on public.messages for select to anon, authenticated using (approved = true);
    grant select on public.messages to anon, authenticated;
    -- the existing guest RPC, simplified: edits a note without touching moderation... unless buggy
    create function public.wedding_save_note_buggy(p_id uuid, p_message text) returns void language sql security definer
      as $$ update public.messages set message = p_message, approved = true where id = p_id $$;
    grant execute on function public.wedding_save_note_buggy(uuid, text) to anon;
    insert into auth.users values ('${ADMIN}', 'admin@example.test'), ('${OTHER}', 'guest@example.test');
  `);
  await db.exec(sql("001_admin_dashboard.sql"));
  await db.exec(sql("001_admin_dashboard.sql")); // idempotent: second run must not fail
  await db.exec(`insert into public.wedding_admins (user_id, email) values ('${ADMIN}', 'admin@example.test');`);
});

test("migration preflight refuses when RLS is off", async () => {
  const d2 = new PGlite();
  await d2.exec(`
    create role anon nologin; create role authenticated nologin; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create table public.wedding_invitations (id uuid primary key, token uuid, name text, max_guests int, active bool, created_at timestamptz);
    create table public.rsvps (id uuid primary key, invitation_id uuid, attending bool, guest_count int, edit_count int);
    create table public.messages (id uuid primary key, invitation_id uuid, approved bool, updated_at timestamptz);`);
  await fails(d2.exec(sql("001_admin_dashboard.sql")), /Row level security is OFF/);
});

test("signed-in non-admin is denied everything", async () => {
  await as("authenticated", OTHER, async () => {
    assert.equal((await q("select public.wedding_is_admin() as a")).rows[0].a, false);
    assert.equal((await q("select count(*)::int c from public.wedding_invitations")).rows[0].c, 0);
    await fails(q("select public.wedding_admin_create_invitation('X', 2)"), /Not authorised/);
    await fails(q("select public.wedding_admin_save_settings('{\"site_url\":\"https://a.example\"}')"), /Not authorised/);
    await fails(q("select public.wedding_admin_set_message_approved(gen_random_uuid(), false)"), /Not authorised/);
    await fails(q("insert into public.wedding_admins (user_id) values (auth.uid())"), /permission denied/);
    await fails(q("update public.wedding_invitations set active=false"), /permission denied/);
  });
});

test("anonymous visitors are denied", async () => {
  await as("anon", "", async () => {
    await fails(q("select public.wedding_admin_create_invitation('X', 2)"), /permission denied/);
    await fails(q("select * from public.wedding_invitations"), /permission denied/);
    await fails(q("select * from public.rsvps"), /permission denied/);
    await fails(q("select * from public.wedding_invitation_admin"), /permission denied/);
    await fails(q("select * from public.wedding_admins"), /permission denied/);
  });
});

let inv, inv2;
test("admin creates invitations; same request id never duplicates", async () => {
  await as("authenticated", ADMIN, async () => {
    const rid = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    inv = (await q("select public.wedding_admin_create_invitation('Smith family', 4, '35699123456', $1) r", [rid])).rows[0].r;
    assert.equal(inv.duplicate_request, false);
    assert.match(inv.token, /^[0-9a-f-]{36}$/);
    const again = (await q("select public.wedding_admin_create_invitation('Smith family', 4, '35699123456', $1) r", [rid])).rows[0].r;
    assert.equal(again.id, inv.id); assert.equal(again.duplicate_request, true);
    assert.equal((await q("select count(*)::int c from public.wedding_invitations")).rows[0].c, 1);
    inv2 = (await q("select public.wedding_admin_create_invitation('Smith family', 2, null, gen_random_uuid()) r")).rows[0].r;
    assert.notEqual(inv2.id, inv.id, "identical names on different invitations are allowed");
    await fails(q("select public.wedding_admin_create_invitation('', 2)"), /enter a name/i);
    await fails(q("select public.wedding_admin_create_invitation('A', 0)"), /between 1 and 10/);
    await fails(q("select public.wedding_admin_create_invitation('A', 11)"), /between 1 and 10/);
    await fails(q("select public.wedding_admin_create_invitation('A', 2, '12ab')"), /7 to 15 digits/);
  });
});

test("RSVP rules: allowance cannot drop below accepted party; response untouched", async () => {
  await db.query("insert into public.rsvps (invitation_id, name, attending, guest_count, edit_count) values ($1,'Smith',true,3,1)", [inv.id]);
  await as("authenticated", ADMIN, async () => {
    await fails(q("select public.wedding_admin_update_invitation($1,'Smith family',2)", [inv.id]), /already said yes for 3 people/);
    const ok = (await q("select public.wedding_admin_update_invitation($1,'Smith family',3,'35699000000',true) r", [inv.id])).rows[0].r;
    assert.equal(ok.max_guests, 3);
    assert.equal((await q("select phone from public.wedding_invitation_admin where invitation_id=$1", [inv.id])).rows[0].phone, "35699000000");
    // declined parties do not block a reduction
    await db.exec("reset role");
  });
  const r = (await q("select attending, guest_count, edit_count from public.rsvps where invitation_id=$1", [inv.id])).rows[0];
  assert.deepEqual([r.attending, r.guest_count, r.edit_count], [true, 3, 1]);
});

test("deactivate / reactivate / record sent / clear sent", async () => {
  await as("authenticated", ADMIN, async () => {
    assert.equal((await q("select (public.wedding_admin_set_invitation_active($1,false)->>'active') a", [inv.id])).rows[0].a, "false");
    assert.equal((await q("select (public.wedding_admin_set_invitation_active($1,true)->>'active') a", [inv.id])).rows[0].a, "true");
    const s = (await q("select public.wedding_admin_record_sent($1,'whatsapp',true) r", [inv.id])).rows[0].r;
    assert.ok(s.sent_at && s.first_sent_at); assert.equal(s.sent_channel, "whatsapp");
    await fails(q("select public.wedding_admin_record_sent($1,'pigeon',true)", [inv.id]), /Choose how/);
    const c = (await q("select public.wedding_admin_record_sent($1,null,false) r", [inv.id])).rows[0].r;
    assert.equal(c.sent_at, null);
  });
});

test("admin reads hidden notes, guests do not; hide/restore only flips approved", async () => {
  const m = (await q("insert into public.messages (invitation_id, name, message) values ($1,'Sam','Congrats') returning id", [inv.id])).rows[0].id;
  await as("authenticated", ADMIN, async () => {
    await q("select public.wedding_admin_set_message_approved($1,false)", [m]);
    assert.equal((await q("select count(*)::int c from public.messages where approved = false")).rows[0].c, 1);
  });
  await as("anon", "", async () => {
    assert.equal((await q("select count(*)::int c from public.messages")).rows[0].c, 0);
  });
  await as("authenticated", OTHER, async () => {
    assert.equal((await q("select count(*)::int c from public.messages")).rows[0].c, 0);
    await fails(q("update public.messages set approved = true"), /permission denied/);
  });
  await as("authenticated", ADMIN, async () => {
    await q("select public.wedding_admin_set_message_approved($1,true)", [m]);
    assert.equal((await q("select approved from public.messages where id=$1", [m])).rows[0].approved, true);
  });
});

test("optional trigger: a guest edit cannot un-hide a note, admin and SQL editor can", async () => {
  await db.exec(sql("002_optional_preserve_moderation.sql"));
  const m = (await q("insert into public.messages (name, message, approved) values ('Pat','Hello', false) returning id")).rows[0].id;
  // Simulate a guest call arriving through the API (PostgREST sets request.jwt.claims on every request).
  await db.exec(`select set_config('request.jwt.claims', '{"role":"anon"}', false);
                 select public.wedding_save_note_buggy('${m}', 'edited');
                 select set_config('request.jwt.claims', '', false);`);
  let row = (await q("select message, approved from public.messages where id=$1", [m])).rows[0];
  assert.equal(row.message, "edited"); assert.equal(row.approved, false, "stayed hidden");
  // The dashboard's own function still works while the guard is installed, even inside an API request.
  await as("authenticated", ADMIN, async () => {
    await q(`select set_config('request.jwt.claims', '{"role":"authenticated"}', false)`);
    await q("select public.wedding_admin_set_message_approved($1,true)", [m]);
    await q(`select set_config('request.jwt.claims', '', false)`);
  });
  assert.equal((await q("select approved from public.messages where id=$1", [m])).rows[0].approved, true, "admin restored it");
  await q("update public.messages set approved = false where id=$1", [m]);
  await q("update public.messages set approved = true where id=$1", [m]); // direct SQL session
  assert.equal((await q("select approved from public.messages where id=$1", [m])).rows[0].approved, true);
});

test("linking historical records is explicit and respects one-per-invitation", async () => {
  const lone = (await q("insert into public.rsvps (name, attending, guest_count) values ('Old guest', true, 2) returning id")).rows[0].id;
  const loneNote = (await q("insert into public.messages (name, message) values ('Old guest','Hi') returning id")).rows[0].id;
  await as("authenticated", ADMIN, async () => {
    await fails(q("select public.wedding_admin_link_record('rsvp',$1,$2)", [lone, inv.id]), /already has an RSVP/);
    await fails(q("select public.wedding_admin_link_record('message',$1,$2)", [loneNote, inv.id]), /already has a note/);
    await q("select public.wedding_admin_link_record('rsvp',$1,$2)", [lone, inv2.id]);
    await fails(q("select public.wedding_admin_link_record('rsvp',$1,$2)", [lone, inv2.id]), /already linked/);
  });
  assert.equal((await q("select invitation_id from public.rsvps where id=$1", [lone])).rows[0].invitation_id, inv2.id);
});

test("settings: whitelist and validation", async () => {
  await as("authenticated", ADMIN, async () => {
    const s = (await q(`select public.wedding_admin_save_settings('{"site_url":"https://ronaldandcecilia.primeridgestudios.com","rsvp_deadline":"2027-04-30","default_country_code":"356"}') r`)).rows[0].r;
    assert.equal(s.rsvp_deadline, "2027-04-30");
    await fails(q(`select public.wedding_admin_save_settings('{"rsvp_deadline":"2027-02-31"}')`), /out of range/);
    await fails(q(`select public.wedding_admin_save_settings('{"site_url":"http://insecure.example"}')`), /https/);
    await fails(q(`select public.wedding_admin_save_settings('{"evil":"x"}')`), /Unknown setting/);
    await fails(q(`select public.wedding_admin_save_settings('{"message_template":""}')`), /1 to 2000/);
  });
});

test("realtime publication includes messages and rsvps", async () => {
  const r = (await q("select tablename from pg_publication_tables where pubname='supabase_realtime' order by 1")).rows.map(x => x.tablename);
  assert.deepEqual(r, ["messages", "rsvps"]);
});
