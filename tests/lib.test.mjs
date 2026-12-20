import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const L = createRequire(import.meta.url)("../admin/lib.js");

const inv = (id, name, max, active = true, extra = {}) => ({ id, token: "tok-" + id, name, max_guests: max, active, ...extra });
const rsvp = (invitation_id, attending, guest_count, extra = {}) => ({ id: "r" + invitation_id, invitation_id, attending, guest_count, edit_count: 0, created_at: "2027-01-01T00:00:00Z", ...extra });

test("personal links use the existing token and site URL", () => {
  assert.equal(L.buildInviteLink("https://ronaldandcecilia.primeridgestudios.com/", "abc-123"),
    "https://ronaldandcecilia.primeridgestudios.com/?invite=abc-123");
  assert.equal(L.buildInviteLink("http://insecure.example", "x"), "");
  assert.equal(L.buildInviteLink("https://a.example/?x=1", "x"), "");
});

test("invitation message matches the agreed wording and is editable", () => {
  const tpl = "Hi {name}! 💜\nYour invitation is for {people}, including you.\n\n{link}\n\nPlease RSVP by {deadline}.";
  const s = { site_url: "https://w.example", rsvp_deadline: "2027-04-30" };
  const m = L.invitationMessage(tpl, inv("1", "Smith family", 4), s);
  assert.equal(m.text, "Hi Smith family! 💜\nYour invitation is for 4 people, including you.\n\nhttps://w.example/?invite=tok-1\n\nPlease RSVP by 30 April 2027.");
  assert.equal(L.invitationMessage("{people}", inv("2", "Solo", 1), s).text, "1 person");
  assert.deepEqual(L.renderTemplate("Hello {nmae}", {}).unknown, ["{nmae}"]);
});

test("phone normalisation", () => {
  assert.deepEqual(L.normalisePhone("", "356"), { ok: true, digits: "" });
  assert.equal(L.normalisePhone("+356 9912 3456", "356").digits, "35699123456");
  assert.equal(L.normalisePhone("0035699123456", "356").digits, "35699123456");
  assert.equal(L.normalisePhone("9912 3456", "356").digits, "35699123456");
  assert.equal(L.normalisePhone("09912 3456", "356").digits, "35699123456");
  assert.equal(L.normalisePhone("9912 3456", "").ok, false);
  assert.equal(L.normalisePhone("+63 917 123 4567", "356").digits, "639171234567");
  assert.equal(L.normalisePhone("abc", "356").ok, false);
  assert.equal(L.normalisePhone("+12", "356").ok, false);
});

test("WhatsApp link only opens a prepared message", () => {
  assert.equal(L.whatsappUrl("35699123456", "Hi & bye"), "https://wa.me/35699123456?text=Hi%20%26%20bye");
  assert.equal(L.whatsappUrl("", "Hi"), "https://wa.me/?text=Hi");
});

test("status and totals: invitations vs people, inactive and unlinked handled separately", () => {
  const invs = [inv("a", "A", 4), inv("b", "B", 2), inv("c", "C", 2), inv("d", "D", 3), inv("e", "E", 5, false)];
  const rs = [rsvp("a", true, 3), rsvp("b", false, 1), rsvp("e", true, 2),
    { id: "old", invitation_id: null, attending: true, guest_count: 4 }];
  const msgs = [{ id: "m1", invitation_id: "a", approved: true }, { id: "m2", invitation_id: "b", approved: false },
    { id: "m3", invitation_id: null, approved: true }];
  const o = L.computeOverview(invs, rs, msgs);
  assert.deepEqual(o.invitations, { active: 4, awaiting: 2, accepted: 1, declined: 1 });
  assert.equal(o.people.attending, 3, "declined guest_count and inactive replies are not counted");
  assert.deepEqual(o.notes, { total: 2, visible: 1, hidden: 1 });
  assert.deepEqual(o.excluded, { inactiveInvitations: 1, inactiveWithReply: 1, inactiveAttending: 2, unlinkedRsvps: 1, unlinkedAttending: 4, unlinkedNotes: 1 });
});

test("edits used and remaining", () => {
  assert.deepEqual(L.editsInfo(rsvp("a", true, 1, { edit_count: 2 }), 3), { used: 2, remaining: 1, limit: 3 });
  assert.equal(L.editsInfo(rsvp("a", true, 1, { edit_count: 9 }), 3).remaining, 0);
  assert.equal(L.editsInfo(null, 3).remaining, 3);
});

test("CSV parsing handles quotes, semicolons, BOM and blank lines", () => {
  const rows = L.parseCsv('\uFEFFName,Guest allowance,Phone (optional)\r\n"Smith, J & family",4,"+356 9912 3456"\r\n\r\nO\'Brien,"2",\r\n');
  assert.deepEqual(rows, [["Name", "Guest allowance", "Phone (optional)"], ["Smith, J & family", "4", "+356 9912 3456"], ["O'Brien", "2", ""]]);
  assert.deepEqual(L.parseCsv("Name;Guests\nAnna;2"), [["Name", "Guests"], ["Anna", "2"]]);
  assert.deepEqual(L.parseCsv('a,b\n"x ""quoted"" y",2'), [["a", "b"], ['x "quoted" y', "2"]]);
  assert.throws(() => L.parseCsv('a,b\n"open,2'), /never closed/);
});

test("CSV export is safe against spreadsheet formulas", () => {
  assert.equal(L.csvCell("=HYPERLINK(\"x\")"), '"\'=HYPERLINK(""x"")"');
  assert.equal(L.csvCell("+356"), "'+356");
  assert.equal(L.csvCell(4), "4");
  assert.equal(L.csvCell("a,b"), '"a,b"');
  const out = L.toCsv([{ label: "Name", value: r => r.n }], [{ n: "@bad" }]);
  assert.equal(out, "\uFEFFName\r\n'@bad\r\n");
});

test("import plan: validation, duplicates flagged but never merged, reductions blocked", () => {
  const existing = [inv("a", "Smith family", 4, true, { phone: "35699123456" }), inv("b", "José García", 2)];
  const rsvpFor = L.rsvpByInvitation([rsvp("a", true, 4)]);
  const rows = L.parseCsv([
    "Name,Guest allowance,Phone",
    "New people,3,",           // fine
    "smith  FAMILY,2,",        // duplicate by name, would reduce below accepted 4
    "Jose Garcia,2,",          // duplicate ignoring accents
    "Someone else,2,9912 3456",// duplicate by phone with Smith
    "Bad,0,",                  // invalid allowance
    "Bad too,2.5,",            // invalid
    ",2,",                     // missing name
    "New people,1,",           // duplicate inside the file
    "Phoney,2,12ab"            // invalid phone
  ].join("\n"));
  const plan = L.buildImportPlan(rows, existing, rsvpFor, { defaultCountryCode: "356" });
  const by = n => plan.rows.find(r => r.line === n);
  assert.equal(by(2).action, "create");
  assert.equal(by(3).matches.length, 1); assert.equal(by(3).action, "skip");
  assert.match(by(3).conflicts.a, /already said yes for 4 people/);
  assert.equal(by(4).matches[0].id, "b");
  assert.equal(by(5).matches[0].id, "a");
  assert.ok(by(6).errors.length && by(7).errors.length && by(8).errors.length && by(10).errors.length);
  assert.equal(by(9).fileDuplicateOf, 2); assert.equal(by(9).action, "skip");
  assert.equal(L.buildImportPlan([["Foo", "Bar"]], [], new Map()).fatal.includes("heading"), true);
  assert.match(L.buildImportPlan([["Name", "Guests"]], [], new Map()).fatal, /no guests/);
});

test("search ignores case and accents; sorting is natural", () => {
  assert.equal(L.matchesQuery(["José García", "x"], "jose gar"), true);
  assert.equal(L.matchesQuery(["Smith"], "jones"), false);
  assert.ok(L.compareText("Table 2", "Table 10") < 0);
});

test("edited-note detection", () => {
  assert.equal(L.wasEdited({ created_at: "2027-01-01T10:00:00Z", updated_at: "2027-01-01T10:00:01Z" }), false);
  assert.equal(L.wasEdited({ created_at: "2027-01-01T10:00:00Z", updated_at: "2027-01-02T10:00:00Z" }), true);
});
