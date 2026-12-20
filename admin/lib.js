/* Pure helpers for the wedding admin dashboard.
   No DOM and no network, so everything here is unit-tested in tests/lib.test.mjs. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AdminLib = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_NAME = 80;

  /* ---------- Names ---------- */
  function cleanName(value) {
    return String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // For duplicate detection only: never used to merge anyone.
  function nameKey(value) {
    return cleanName(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* ---------- Phone numbers ---------- */
  // Returns { ok, digits, error }. An empty value is valid (phone is optional).
  function normalisePhone(raw, defaultCountryCode) {
    const text = String(raw == null ? "" : raw).trim();
    if (!text) return { ok: true, digits: "" };
    if (/[^\d+\s().\-]/.test(text)) {
      return { ok: false, digits: "", error: "Use digits only, for example +356 9912 3456." };
    }
    let digits = text.replace(/\D/g, "");
    if (text.startsWith("+")) {
      // already international
    } else if (digits.startsWith("00")) {
      digits = digits.slice(2);
    } else {
      const cc = String(defaultCountryCode || "").replace(/\D/g, "");
      if (!cc) return { ok: false, digits: "", error: "Add the country code, for example +356." };
      digits = cc + digits.replace(/^0+/, "");
    }
    if (digits.length < 8 || digits.length > 15) {
      return { ok: false, digits: "", error: "That number is the wrong length. Include the country code." };
    }
    return { ok: true, digits };
  }

  function formatPhone(digits) {
    return digits ? "+" + digits : "";
  }

  /* ---------- Status and totals ---------- */
  function rsvpStatus(rsvp) {
    if (!rsvp) return "awaiting";
    return rsvp.attending ? "accepted" : "declined";
  }

  const STATUS_LABEL = { accepted: "Accepted", declined: "Declined", awaiting: "Not replied yet" };

  function stamp(row) {
    return Date.parse((row && (row.updated_at || row.created_at)) || "") || 0;
  }

  // One RSVP per invitation. If the data ever holds two, keep the newest.
  function rsvpByInvitation(rsvps) {
    const map = new Map();
    for (const r of rsvps) {
      if (!r.invitation_id) continue;
      const have = map.get(r.invitation_id);
      if (!have || stamp(r) > stamp(have)) map.set(r.invitation_id, r);
    }
    return map;
  }

  function noteByInvitation(messages) {
    const map = new Map();
    for (const m of messages) {
      if (!m.invitation_id) continue;
      const have = map.get(m.invitation_id);
      if (!have || stamp(m) > stamp(have)) map.set(m.invitation_id, m);
    }
    return map;
  }

  function computeOverview(invitations, rsvps, messages) {
    const rsvpFor = rsvpByInvitation(rsvps);
    const out = {
      invitations: { active: 0, awaiting: 0, accepted: 0, declined: 0 },
      people: { attending: 0, allowance: 0 },
      notes: { total: 0, visible: 0, hidden: 0 },
      excluded: {
        inactiveInvitations: 0, inactiveWithReply: 0, inactiveAttending: 0,
        unlinkedRsvps: 0, unlinkedAttending: 0, unlinkedNotes: 0
      }
    };
    for (const inv of invitations) {
      const rsvp = rsvpFor.get(inv.id);
      if (!inv.active) {
        out.excluded.inactiveInvitations++;
        if (rsvp) {
          out.excluded.inactiveWithReply++;
          if (rsvp.attending) out.excluded.inactiveAttending += Number(rsvp.guest_count) || 0;
        }
        continue;
      }
      out.invitations.active++;
      out.people.allowance += Number(inv.max_guests) || 0;
      const status = rsvpStatus(rsvp);
      out.invitations[status]++;
      if (status === "accepted") out.people.attending += Number(rsvp.guest_count) || 0;
    }
    const known = new Set(invitations.map(i => i.id));
    for (const r of rsvps) {
      if (!r.invitation_id || !known.has(r.invitation_id)) {
        out.excluded.unlinkedRsvps++;
        if (r.attending) out.excluded.unlinkedAttending += Number(r.guest_count) || 0;
      }
    }
    for (const m of messages) {
      if (m.invitation_id && known.has(m.invitation_id)) {
        out.notes.total++;
        if (m.approved === false) out.notes.hidden++; else out.notes.visible++;
      } else {
        out.excluded.unlinkedNotes++;
      }
    }
    return out;
  }

  function editsInfo(rsvp, limit) {
    if (!rsvp) return { used: 0, remaining: limit, limit };
    const used = Math.max(0, Number(rsvp.edit_count) || 0);
    return { used, remaining: Math.max(0, limit - used), limit };
  }

  /* ---------- Links and messages ---------- */
  function normaliseSiteUrl(value) {
    const text = String(value || "").trim().replace(/\/+$/, "");
    try {
      const u = new URL(text);
      if (u.protocol !== "https:") return null;
      if (u.search || u.hash) return null;
      return u.origin + u.pathname.replace(/\/+$/, "");
    } catch (e) {
      return null;
    }
  }

  function buildInviteLink(siteUrl, token) {
    const base = normaliseSiteUrl(siteUrl);
    if (!base || !token) return "";
    return base + "/?invite=" + encodeURIComponent(token);
  }

  function peopleText(n) {
    return n + (n === 1 ? " person" : " people");
  }

  function formatDeadline(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return "";
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  const PLACEHOLDERS = ["name", "people", "guests", "link", "deadline", "couple"];

  function renderTemplate(template, vars) {
    const unknown = [];
    const text = String(template).replace(/\{([a-z_]+)\}/gi, (whole, key) => {
      const k = key.toLowerCase();
      if (!PLACEHOLDERS.includes(k)) { if (!unknown.includes(whole)) unknown.push(whole); return whole; }
      return vars[k] == null ? "" : String(vars[k]);
    });
    return { text, unknown };
  }

  function invitationMessage(template, inv, settings) {
    const link = buildInviteLink(settings.site_url, inv.token);
    return renderTemplate(template, {
      name: inv.name,
      people: peopleText(Number(inv.max_guests) || 1),
      guests: Number(inv.max_guests) || 1,
      link,
      deadline: formatDeadline(settings.rsvp_deadline),
      couple: settings.couple || "Ronald & Cecilia"
    });
  }

  function whatsappUrl(phoneDigits, text) {
    const base = phoneDigits ? "https://wa.me/" + phoneDigits : "https://wa.me/";
    return base + "?text=" + encodeURIComponent(text);
  }

  /* ---------- CSV ---------- */
  function detectDelimiter(text) {
    const first = text.split(/\r?\n/, 1)[0] || "";
    const counts = [",", ";", "\t"].map(d => [d, first.split(d).length - 1]);
    counts.sort((a, b) => b[1] - a[1]);
    return counts[0][1] > 0 ? counts[0][0] : ",";
  }

  // RFC 4180 style: quoted fields, doubled quotes, newlines inside quotes.
  function parseCsv(input) {
    let text = String(input == null ? "" : input).replace(/^\uFEFF/, "");
    const delimiter = detectDelimiter(text);
    const rows = [];
    let row = [], field = "", quoted = false, i = 0, touched = false;
    while (i < text.length) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          quoted = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"' && field === "") { quoted = true; touched = true; i++; continue; }
      if (c === delimiter) { row.push(field); field = ""; touched = true; i++; continue; }
      if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        if (touched || row.some(v => v !== "")) rows.push(row);
        row = []; field = ""; touched = false; i++; continue;
      }
      field += c; touched = true; i++;
    }
    if (quoted) throw new Error("The file has an opening quote that is never closed.");
    row.push(field);
    if (touched || row.some(v => v !== "")) rows.push(row);
    return rows.filter(r => r.some(v => String(v).trim() !== ""));
  }

  // Spreadsheet formula injection guard for anything we export.
  function csvCell(value) {
    if (value == null) return "";
    if (typeof value === "number") return String(value);
    let s = String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(columns, rows) {
    const head = columns.map(c => csvCell(c.label)).join(",");
    const body = rows.map(r => columns.map(c => csvCell(c.value(r))).join(","));
    return "\uFEFF" + [head, ...body].join("\r\n") + "\r\n";
  }

  const CSV_TEMPLATE = "\uFEFFName,People invited,Phone (optional)\r\n";

  const HEADER_ALIASES = {
    name: ["name", "invitationname", "guestname", "household", "displayname", "family"],
    allowance: ["peopleinvited", "guestallowance", "allowance", "guests", "maxguests", "partysize", "numberofguests"],
    phone: ["phone", "phoneoptional", "phonenumber", "mobile", "whatsapp", "mobilenumber"]
  };

  function mapHeaders(headerRow) {
    const map = {};
    headerRow.forEach((h, idx) => {
      const key = String(h).toLowerCase().replace(/[^a-z0-9]/g, "");
      for (const field of Object.keys(HEADER_ALIASES)) {
        if (!(field in map) && HEADER_ALIASES[field].includes(key)) map[field] = idx;
      }
    });
    return map;
  }

  function updateConflict(newAllowance, rsvp) {
    if (rsvp && rsvp.attending && Number(rsvp.guest_count) > newAllowance) {
      return "They have already said yes for " + rsvp.guest_count + " people, so this cannot go down to " + newAllowance + ".";
    }
    return "";
  }

  /* Turn parsed CSV rows into a reviewable import plan. Nothing is merged
     automatically: a name match only raises a flag. */
  function buildImportPlan(rows, existing, rsvpFor, opts) {
    const o = Object.assign({ maxAllowance: 10, maxRows: 200, defaultCountryCode: "" }, opts);
    const plan = { rows: [], fatal: "" };
    if (!rows.length) { plan.fatal = "That file is empty."; return plan; }
    const cols = mapHeaders(rows[0]);
    if (!("name" in cols) || !("allowance" in cols)) {
      plan.fatal = "The first row of your spreadsheet must be a heading row with at least “Name” and “People invited”.";
      return plan;
    }
    const data = rows.slice(1);
    if (!data.length) { plan.fatal = "That file has headings but no guests under them."; return plan; }
    if (data.length > o.maxRows) { plan.fatal = "That file has " + data.length + " rows. The limit is " + o.maxRows + " per import."; return plan; }

    const existingByName = new Map();
    existing.forEach(inv => {
      const k = nameKey(inv.name);
      if (!existingByName.has(k)) existingByName.set(k, []);
      existingByName.get(k).push(inv);
    });
    const seenInFile = new Map();

    data.forEach((cells, i) => {
      const line = i + 2;
      const name = cleanName(cells[cols.name]);
      const allowanceRaw = String(cells[cols.allowance] == null ? "" : cells[cols.allowance]).trim();
      const phoneRaw = "phone" in cols ? String(cells[cols.phone] == null ? "" : cells[cols.phone]).trim() : "";
      const row = { line, name, allowanceRaw, phoneRaw, allowance: null, phone: "", errors: [], warnings: [], matches: [], fileDuplicateOf: null };

      if (!name) row.errors.push("Name is missing.");
      else if (name.length > MAX_NAME) row.errors.push("Name is longer than " + MAX_NAME + " characters.");

      if (!/^\d+$/.test(allowanceRaw)) row.errors.push("People invited must be a whole number.");
      else {
        const n = parseInt(allowanceRaw, 10);
        if (n < 1 || n > o.maxAllowance) row.errors.push("People invited must be between 1 and " + o.maxAllowance + ".");
        else row.allowance = n;
      }

      const phone = normalisePhone(phoneRaw, o.defaultCountryCode);
      if (!phone.ok) row.errors.push("Phone: " + phone.error); else row.phone = phone.digits;

      if (name) {
        const k = nameKey(name);
        const sameName = existingByName.get(k) || [];
        const samePhone = row.phone ? existing.filter(inv => inv.phone === row.phone) : [];
        const seen = new Map();
        [...sameName, ...samePhone].forEach(inv => seen.set(inv.id, inv));
        row.matches = [...seen.values()];
        if (seenInFile.has(k)) row.fileDuplicateOf = seenInFile.get(k); else seenInFile.set(k, line);
        if (row.matches.length) row.warnings.push("Possible duplicate of " + row.matches.length + " existing invitation" + (row.matches.length > 1 ? "s" : "") + ".");
        if (row.fileDuplicateOf) row.warnings.push("Same name as row " + row.fileDuplicateOf + " in this file.");
      }

      row.action = row.errors.length ? "skip" : (row.matches.length || row.fileDuplicateOf) ? "skip" : "create";
      row.conflicts = {};
      row.matches.forEach(m => {
        const c = updateConflict(row.allowance, rsvpFor.get(m.id));
        if (c) row.conflicts[m.id] = c;
      });
      plan.rows.push(row);
    });
    return plan;
  }

  /* ---------- Sorting and searching ---------- */
  function matchesQuery(haystacks, query) {
    const terms = nameKey(query).split(" ").filter(Boolean);
    if (!terms.length) return true;
    const text = haystacks.map(nameKey).join(" ");
    return terms.every(t => text.includes(t));
  }

  function compareText(a, b) {
    return String(a || "").localeCompare(String(b || ""), "en", { sensitivity: "base", numeric: true });
  }

  /* Detect a note that a guest has edited (updated noticeably after creation). */
  function wasEdited(row) {
    const c = Date.parse(row.created_at || ""), u = Date.parse(row.updated_at || "");
    return !!(c && u && u - c > 5000);
  }

  return {
    MAX_NAME, cleanName, nameKey, normalisePhone, formatPhone, rsvpStatus, STATUS_LABEL, stamp,
    rsvpByInvitation, noteByInvitation, computeOverview, editsInfo, normaliseSiteUrl, buildInviteLink,
    peopleText, formatDeadline, PLACEHOLDERS, renderTemplate, invitationMessage, whatsappUrl,
    parseCsv, csvCell, toCsv, CSV_TEMPLATE, mapHeaders, updateConflict, buildImportPlan,
    matchesQuery, compareText, wasEdited
  };
});
