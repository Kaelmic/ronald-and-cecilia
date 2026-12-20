(function () {
  "use strict";
  const A = window.AdminApp, L = window.AdminLib, h = A.h;
  const CFG = window.ADMIN_CONFIG;
  const CHANNELS = [
    { value: "whatsapp", label: "WhatsApp" }, { value: "messenger", label: "Messenger" }, { value: "email", label: "Email" },
    { value: "sms", label: "Text message" }, { value: "in_person", label: "In person" }, { value: "other", label: "Other" }
  ];
  const channelLabel = v => (CHANNELS.find(c => c.value === v) || { label: "" }).label;

  /* ---------- Sharing actions (never mark anything as sent by themselves) ---------- */
  function messageFor(row, kind) {
    const s = A.settings();
    const out = L.invitationMessage(kind === "reminder" ? s.reminder_template : s.message_template, row.inv, s);
    if (!L.buildInviteLink(s.site_url, row.inv.token)) throw new Error("The website URL in Settings is not a valid https:// address.");
    return out.text;
  }
  function linkFor(row) { return L.buildInviteLink(A.settings().site_url, row.inv.token); }
  function guard(row, fn) {
    return () => {
      try { fn(); } catch (e) { A.toast(e.message, { tone: "error" }); }
    };
  }
  const copyLink = row => guard(row, () => A.copyText(linkFor(row) || (() => { throw new Error("The website URL in Settings is not valid."); })(), "Link copied. Nothing has been marked as sent."));
  const copyMessage = (row, kind) => guard(row, () => A.copyText(messageFor(row, kind), (kind === "reminder" ? "Reminder" : "Invitation message") + " copied. Nothing has been marked as sent."));
  const openWhatsApp = (row, kind) => guard(row, () => {
    const url = L.whatsappUrl(row.phone, messageFor(row, kind));
    window.open(url, "_blank", "noopener,noreferrer");
    A.toast(row.phone ? "WhatsApp opened with the message ready. Nothing is sent until you press send there." : "WhatsApp opened. Choose a contact; nothing is sent until you press send.", {
      ms: 12000, action: { label: "I sent it", run: () => openSentDialog(row, "whatsapp") }
    });
  });
  A.shareActions = { copyLink, copyMessage, openWhatsApp };

  /* ---------- Create / edit form ---------- */
  function openInvitationForm(row) {
    const editing = !!row;
    const requestId = crypto.randomUUID();     // one id per open dialog => retries can never duplicate
    const s = A.settings();
    const nameIn = h("input", { type: "text", maxlength: "80", required: true, value: editing ? row.inv.name : "", autocomplete: "off", "aria-describedby": "fErrName" });
    const allowIn = h("input", { type: "number", min: "1", max: String(CFG.maxAllowance), step: "1", required: true, value: editing ? String(row.inv.max_guests) : "2", inputmode: "numeric", "aria-describedby": "fErrAllow" });
    const phoneIn = h("input", { type: "tel", value: editing && row.phone ? L.formatPhone(row.phone) : "", autocomplete: "off", placeholder: "+356 9912 3456", "aria-describedby": "fErrPhone fPhoneNote" });
    const phoneNote = h("small", { class: "hint", id: "fPhoneNote" });
    const dupBox = h("div", { class: "callout warn", hidden: true });
    const dupOk = h("input", { type: "checkbox", id: "dupOk" });
    const formError = h("p", { class: "field-error", role: "alert" });
    const err = id => document.getElementById(id);

    const others = () => A.state.invitations.filter(i => !editing || i.id !== row.inv.id);
    function checkDup() {
      const k = L.nameKey(nameIn.value);
      const same = k ? others().filter(i => L.nameKey(i.name) === k) : [];
      A.clear(dupBox); dupBox.hidden = !same.length;
      if (same.length) {
        dupBox.append(h("strong", { text: "You already have an invitation with this name." }),
          h("p", { text: same.map(i => i.name + " (" + A.plural(i.max_guests, "place") + (i.active ? "" : ", inactive") + ")").join("; ") + ". Two families can share a name, so nothing is combined automatically." }));
        if (!editing) dupBox.append(h("label", { class: "check" }, dupOk, h("span", { text: "This is a different person or family. Add it anyway." })));
      }
      return same.length > 0;
    }
    function checkPhone() {
      const p = L.normalisePhone(phoneIn.value, s.default_country_code);
      phoneNote.textContent = !phoneIn.value.trim() ? "You can leave this empty. It is only used to open WhatsApp for you." : p.ok ? "We will use " + L.formatPhone(p.digits) + "." : p.error;
      return p;
    }
    nameIn.addEventListener("input", checkDup); phoneIn.addEventListener("input", checkPhone);
    checkPhone(); if (editing) setTimeout(checkDup, 0);

    const submit = A.button(editing ? "Save changes" : "Add invitation", { kind: "primary", type: "submit" });
    const form = h("form", { novalidate: true, class: "stack" },
      A.field("Who is it for?", nameIn, "Type the name as you want it to appear in the message, e.g. “The Borg family” or “Maria”.", "fErrName"),
      A.field("How many people are invited?", allowIn, "Count everyone, including the person named above (1 to " + CFG.maxAllowance + ").", "fErrAllow"),
      A.field("Phone number (optional)", phoneIn, null, "fErrPhone"), phoneNote, dupBox, formError,
      h("button", { type: "submit", class: "sr-only", tabindex: "-1" }, "Save"));
    let busy = false;
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (busy) return;
      ["fErrName", "fErrAllow", "fErrPhone"].forEach(id => { err(id).textContent = ""; });
      formError.textContent = "";
      const name = L.cleanName(nameIn.value);
      const allowance = /^\d+$/.test(allowIn.value.trim()) ? parseInt(allowIn.value, 10) : NaN;
      const phone = L.normalisePhone(phoneIn.value, s.default_country_code);
      let bad = null;
      if (!name || name.length > L.MAX_NAME) { err("fErrName").textContent = "Please type a name (up to 80 letters)."; bad = bad || nameIn; }
      if (!(allowance >= 1 && allowance <= CFG.maxAllowance)) { err("fErrAllow").textContent = "Please type a whole number from 1 to " + CFG.maxAllowance + "."; bad = bad || allowIn; }
      if (!phone.ok) { err("fErrPhone").textContent = phone.error; bad = bad || phoneIn; }
      if (editing) { const c = L.updateConflict(allowance, row.rsvp); if (c) { err("fErrAllow").textContent = c + " Ask them to change their reply first."; bad = bad || allowIn; } }
      if (!editing && checkDup() && !dupOk.checked) { formError.textContent = "Please tick the box above to confirm this is a different person or family."; bad = bad || dupOk; }
      if (bad) { bad.focus(); return; }
      busy = true; submit.disabled = true; submit.querySelector("span").textContent = "Saving…";
      try {
        let id;
        if (editing) { await A.api.updateInvitation(row.inv.id, name, allowance, phone.digits, true); id = row.inv.id; }
        else { const r = await A.api.createInvitation(name, allowance, phone.digits, requestId); id = r.id; }
        await A.refresh(["invitations", "admin"]);
        A.closeDialog(document.getElementById("dlg"));
        A.toast(editing ? "Saved." : "Invitation added. Its personal link is ready to send.");
        if (!editing) A.openInvitationDrawer(id);
      } catch (e) {
        formError.textContent = e.message;     // everything typed stays in the form
      } finally {
        busy = false; submit.disabled = false; submit.querySelector("span").textContent = editing ? "Save changes" : "Add invitation";
      }
    });
    A.openDialog(document.getElementById("dlg"), {
      title: editing ? "Change invitation" : "New invitation", body: form,
      actions: [A.button("Cancel", { onclick: () => A.closeDialog(document.getElementById("dlg")) }), submit]
    });
    submit.addEventListener("click", e => { e.preventDefault(); form.requestSubmit(); });
  }

  /* ---------- Mark as sent ---------- */
  function openSentDialog(row, presetChannel) {
    const dlg = document.getElementById("dlg");
    const fresh = A.joined().find(r => r.inv.id === row.inv.id) || row;
    const sel = A.select(CHANNELS, presetChannel || fresh.sentChannel || "whatsapp");
    const error = h("p", { class: "field-error", role: "alert" });
    const save = A.button("Yes, I sent it", { kind: "primary" });
    A.guarded(save, async () => {
      error.textContent = "";
      try {
        await A.api.recordSent(row.inv.id, sel.value, true);
        await A.refresh(["admin"]);
        A.closeDialog(dlg); A.toast("Saved: sent to " + row.inv.name + ".");
      } catch (e) { error.textContent = e.message; }
    });
    const body = [
      h("p", null, "Only do this once you have really sent the invitation to ", h("strong", { text: row.inv.name }), ". Copying the message or opening WhatsApp does not count as sent."),
      fresh.sentAt ? h("p", { class: "callout", text: "Already marked as sent on " + A.fmtDateTime(fresh.sentAt) + (fresh.sentChannel ? " via " + channelLabel(fresh.sentChannel) : "") + ". Saving again updates the date, for example after you send a reminder." }) : null,
      A.field("How did you send it?", sel), error];
    const actions = [A.button("Cancel", { onclick: () => A.closeDialog(dlg) })];
    if (fresh.sentAt) {
      const clr = A.button("Undo (not sent)", { kind: "ghost" });
      A.guarded(clr, async () => {
        try { await A.api.recordSent(row.inv.id, null, false); await A.refresh(["admin"]); A.closeDialog(dlg); A.toast("Cleared. It now shows as not sent."); }
        catch (e) { error.textContent = e.message; }
      });
      actions.push(clr);
    }
    actions.push(save);
    A.openDialog(dlg, { title: "Mark as sent", body, actions, focus: "select" });
  }

  async function toggleActive(row) {
    if (row.inv.active) {
      const ok = await A.confirmDialog({
        title: "Turn this link off?", danger: true, confirmLabel: "Turn off",
        message: row.inv.name + "’s personal link will stop working.",
        detail: "Nothing is deleted: their reply and note are kept. While it is off, this invitation is not counted in the totals. You can turn it back on any time."
      });
      if (!ok) return;
    }
    try {
      await A.api.setActive(row.inv.id, !row.inv.active);
      await A.refresh(["invitations"]);
      A.toast(row.inv.active ? "Link turned off." : "Link turned back on.");
    } catch (e) { A.toast(e.message, { tone: "error" }); }
  }

  /* ---------- Invitation details drawer ---------- */
  let drawerId = null, drawerUnsub = null;
  function dl(pairs) {
    return h("dl", { class: "kv" }, pairs.filter(Boolean).map(([k, v]) => [h("dt", { text: k }), h("dd", null, v == null || v === "" ? h("span", { class: "muted", text: "–" }) : v)]));
  }
  function renderDrawer() {
    const d = document.getElementById("drawer");
    const row = A.joined().find(r => r.inv.id === drawerId);
    if (!row) { if (d.open) d.close(); return; }
    const scroll = d.querySelector(".dlg-body") ? d.querySelector(".dlg-body").scrollTop : 0;
    const s = A.settings(), inv = row.inv, edits = L.editsInfo(row.rsvp, CFG.rsvpEditLimit);
    const link = linkFor(row);
    let preview = "";
    try { preview = messageFor(row, "invite"); } catch (e) { preview = e.message; }
    const off = !inv.active;
    const sharing = h("section", { class: "stack" },
      h("h3", { text: "Share" }),
      off ? h("p", { class: "callout warn", text: "This link is turned off, so it won't open for your guest. Turn it back on before sending it." }) : null,
      h("div", { class: "copy-row" }, h("input", { readonly: true, value: link, "aria-label": "Personal link", onfocus: e => e.target.select() }),
        A.button("Copy link", { icon: "link", onclick: copyLink(row), disabled: off })),
      h("label", { class: "field" }, h("span", { text: "The message that will be copied (you can change the wording in Settings)" }),
        h("textarea", { readonly: true, rows: 9, value: preview, class: "mono-ish" })),
      h("div", { class: "btn-row" },
        A.button("Copy message", { kind: "primary", icon: "copy", onclick: copyMessage(row, "invite"), disabled: off }),
        A.button("Open WhatsApp", { icon: "send", onclick: openWhatsApp(row, "invite"), disabled: off, title: row.phone ? "Opens WhatsApp to " + L.formatPhone(row.phone) : "Opens WhatsApp so you can choose a contact" }),
        row.status === "awaiting" ? A.button("Copy reminder", { icon: "copy", onclick: copyMessage(row, "reminder"), disabled: off, title: "Same personal link, reminder wording" }) : null),
      h("p", { class: "muted small", text: "These buttons only copy or open the message. Nothing is sent for you. After you send it, press “Mark as sent” below." }));

    const delivery = h("section", { class: "stack" }, h("h3", { text: "Have you sent it?" }),
      h("p", null, row.sentAt ? ["Marked as sent ", h("strong", { text: A.fmtDateTime(row.sentAt) }), row.sentChannel ? " via " + channelLabel(row.sentChannel) : ""] : "Not marked as sent yet."),
      h("div", { class: "btn-row" }, A.button(row.sentAt ? "Update sent date" : "Mark as sent…", { onclick: () => openSentDialog(row) })));

    const rsvpSection = h("section", { class: "stack", id: "dr-rsvp" }, h("h3", { text: "Their reply" }),
      row.rsvp ? dl([
        ["Answer", A.statusBadge(row.status)],
        row.rsvp.attending ? ["People coming", String(row.rsvp.guest_count)] : null,
        ["Reply sent by", row.rsvp.name],
        row.rsvp.attending ? ["Other guests' names", row.rsvp.guest_names] : null,
        ["Email", row.rsvp.email],
        row.rsvp.attending ? ["Food needs", row.rsvp.dietary] : null,
        row.rsvp.attending ? ["Song request", row.rsvp.song] : null,
        ["Last update", A.fmtDateTime(row.rsvp.updated_at || row.rsvp.created_at)],
        ["Changes made", edits.used + " of " + edits.limit + " used (" + edits.remaining + " left)"]
      ]) : h("p", { class: "muted", text: "They have not replied yet." }));

    const noteSection = h("section", { class: "stack" }, h("h3", { text: "Their note to you" }),
      row.note ? [h("p", { class: "note-text", text: row.note.message }),
        h("p", { class: "muted small" }, A.badge(row.note.approved === false ? "Hidden" : "Visible", row.note.approved === false ? "muted" : "ok"), " ",
          "Written " + A.fmtDateTime(row.note.created_at) + (L.wasEdited(row.note) ? ", edited " + A.fmtDateTime(row.note.updated_at) : ""), " · ",
          h("a", { href: "#messages", onclick: () => d.close(), text: "Open in Messages" }))]
        : h("p", { class: "muted", text: "No note yet." }));

    const body = h("div", { class: "dlg-body stack-lg" },
      h("div", { class: "badges" }, A.statusBadge(row.status), A.badge(inv.active ? "Link working" : "Link turned off", inv.active ? "ok" : "muted"),
        row.sentAt ? A.badge("Sent", "ok") : A.badge("Not sent", "warn")),
      dl([["People invited", A.plural(inv.max_guests, "person", "people") + " (including the person named)"], ["Phone", row.phone ? L.formatPhone(row.phone) : ""], ["Created", A.fmtDateTime(inv.created_at)]]),
      sharing, delivery, rsvpSection, noteSection);

    const foot = h("footer", { class: "dlg-actions spread" },
      A.button(inv.active ? "Turn link off" : "Turn link back on", { kind: inv.active ? "danger-ghost" : "secondary", onclick: () => toggleActive(row) }),
      A.button("Change details", { icon: "edit", kind: "primary", onclick: () => openInvitationForm(row) }));
    A.clear(d);
    d.append(h("header", { class: "dlg-head" }, h("h2", { id: "drawerTitle", text: inv.name }), A.iconButton("x", "Close", () => d.close())), body, foot);
    body.scrollTop = scroll;
  }
  A.openInvitationDrawer = function (id, focusRsvp) {
    const d = document.getElementById("drawer");
    drawerId = id;
    d.className = "drawer";
    if (!d.dataset.wired) { d.dataset.wired = "1"; let down = false; d.addEventListener("pointerdown", e => { down = e.target === d; }); d.addEventListener("click", e => { if (e.target === d && down) d.close(); }); }
    renderDrawer();
    if (!d.open) d.showModal();
    if (drawerUnsub) drawerUnsub();
    drawerUnsub = A.on("data", () => { if (d.open && drawerId === id) renderDrawer(); });
    d.onclose = () => { if (drawerUnsub) { drawerUnsub(); drawerUnsub = null; } drawerId = null; };
    if (focusRsvp) { const t = document.getElementById("dr-rsvp"); if (t) t.scrollIntoView(); }
  };

  /* ---------- CSV import ---------- */
  function openImport() {
    const dlg = document.getElementById("dlg");
    const s = A.settings();
    let plan = null, running = false;
    const root = h("div", { class: "stack" });

    function stepChoose(msg) {
      A.clear(root);
      const file = h("input", { type: "file", accept: ".csv,.txt,text/csv", "aria-label": "Choose your file" });
      const paste = h("textarea", { rows: 5, placeholder: "Or paste the rows here", "aria-label": "Paste CSV text" });
      const error = h("p", { class: "field-error", role: "alert", text: msg || "" });
      const go = A.button("Preview", { kind: "primary" });
      A.guarded(go, async () => {
        error.textContent = "";
        try {
          let text = paste.value;
          if (file.files[0]) {
            if (file.files[0].size > 200000) throw new Error("That file is too big to be a guest list.");
            text = await file.files[0].text();
          }
          if (!text.trim()) throw new Error("Please choose a file, or paste some rows, first.");
          const rows = L.parseCsv(text);
          const existing = A.joined().map(r => Object.assign({}, r.inv, { phone: r.phone }));
          plan = L.buildImportPlan(rows, existing, A.rsvpMap(), { maxAllowance: CFG.maxAllowance, defaultCountryCode: s.default_country_code });
          plan.rows.forEach(r => { r.requestId = crypto.randomUUID(); r.state = "pending"; r.result = ""; });
          if (plan.fatal) throw new Error(plan.fatal);
          stepReview();
        } catch (e) { error.textContent = e.message; }
      });
      root.append(
        h("p", null, "Use a spreadsheet (Excel or Google Sheets) with one guest per row, then save it as a ", h("strong", { text: "CSV" }), " file (File › Download › CSV). It needs these columns in the top row:"),
        h("ul", { class: "plain-list" }, h("li", null, h("strong", { text: "Name" }), " (required)"), h("li", null, h("strong", { text: "People invited" }), " (required: a whole number from 1 to " + CFG.maxAllowance + ", counting the person named)"), h("li", null, h("strong", { text: "Phone (optional)" }), " (with country code, e.g. +356 9912 3456)")),
        h("div", { class: "btn-row" }, A.button("Download a blank spreadsheet to fill in", { icon: "download", onclick: () => A.download("invitations-template.csv", L.CSV_TEMPLATE) })),
        A.field("Choose your file", file), paste, error,
        h("p", { class: "muted small", text: "You will see a preview first. Nothing is added until you press the import button, and people with the same name are never combined automatically." }),
        h("div", { class: "btn-row end" }, go));
    }

    function existingOption(m, row) {
      const c = row.conflicts[m.id];
      return { value: "update:" + m.id, label: "Change “" + m.name + "” to " + row.allowance + " people (now " + m.max_guests + ")" + (c ? ": not allowed. " + c : ""), disabled: !!c };
    }

    function stepReview() {
      A.clear(root);
      const rows = plan.rows;
      const count = f => rows.filter(f).length;
      const errors = count(r => r.errors.length), flagged = count(r => !r.errors.length && r.warnings.length);
      const actionable = () => rows.filter(r => r.action !== "skip" && r.state !== "done").length;
      const summary = h("p", { class: "callout" }, A.plural(rows.length, "guest"), ": ", (rows.length - errors - flagged) + " ready to add, ", flagged + " look like someone you already have (skipped until you choose), ", errors + " have a problem (skipped).");
      const importBtn = A.button("", { kind: "primary" });
      const status = h("p", { class: "muted", role: "status" });
      const tbody = h("tbody");
      function paint() {
        importBtn.querySelector("span").textContent = running ? "Importing…" : "Add " + actionable() + (actionable() === 1 ? " guest" : " guests");
        importBtn.disabled = running || actionable() === 0;
      }
      rows.forEach(r => {
        const opts = [{ value: "skip", label: "Skip" }];
        if (!r.errors.length) { opts.push({ value: "create", label: "Add as a new invitation" }); r.matches.forEach(m => opts.push(existingOption(m, r))); }
        const sel = A.select(opts, r.action, { "aria-label": "Action for row " + r.line });
        sel.querySelectorAll("option").forEach((o, i) => { if (opts[i].disabled) o.disabled = true; });
        sel.disabled = !!r.errors.length || running;
        sel.addEventListener("change", () => { r.action = sel.value; paint(); });
        const msg = h("span");
        r.paint = () => {
          A.clear(msg);
          if (r.state === "done") msg.append(A.badge(r.result, "ok"));
          else if (r.state === "failed") msg.append(A.badge("Failed", "err"), " ", r.result);
          else {
            r.errors.forEach(e => msg.append(h("span", { class: "problem", text: e }), h("br")));
            r.warnings.forEach(w => msg.append(h("span", { class: "flag", text: w }), h("br")));
            if (!r.errors.length && !r.warnings.length) msg.append(A.badge("Ready", "ok"));
          }
          sel.disabled = !!r.errors.length || running || r.state === "done";
        };
        r.paint(); r.sel = sel;
        tbody.append(h("tr", { class: r.errors.length ? "row-bad" : "" },
          h("td", { "data-label": "Row", text: String(r.line) }), h("td", { "data-label": "Name", text: r.name || "–" }),
          h("td", { "data-label": "People", text: r.allowance == null ? r.allowanceRaw || "–" : String(r.allowance) }),
          h("td", { "data-label": "Phone", text: r.phone ? L.formatPhone(r.phone) : r.phoneRaw || "–" }),
          h("td", { "data-label": "Check" }, msg), h("td", { "data-label": "What to do" }, sel)));
      });
      A.guarded(importBtn, async () => {
        running = true; paint(); rows.forEach(r => r.paint());
        const todo = rows.filter(r => r.action !== "skip" && r.state !== "done");
        let done = 0, failed = 0;
        for (const r of todo) {
          status.textContent = "Adding " + (done + failed + 1) + " of " + todo.length + "…";
          try {
            if (r.action === "create") {
              const res = await A.api.createInvitation(r.name, r.allowance, r.phone, r.requestId);
              r.result = res.duplicate_request ? "Already added" : "Added";
            } else {
              const id = r.action.slice(7), m = r.matches.find(x => x.id === id);
              await A.api.updateInvitation(id, m.name, r.allowance, r.phone, !!r.phone);
              r.result = "Changed";
            }
            r.state = "done"; done++;
          } catch (e) { r.state = "failed"; r.result = e.message; failed++; }
          r.paint();
        }
        running = false;
        try { await A.refresh(["invitations", "admin"]); } catch (e) { /* shown elsewhere */ }
        status.textContent = done + " done" + (failed ? ", " + failed + " didn't work. Press the button again to retry just those (nothing will be added twice)." : ".");
        rows.forEach(r => r.paint()); paint();
        if (!failed) A.toast(done + " invitation" + (done === 1 ? "" : "s") + " added.");
      });
      root.append(summary, h("div", { class: "table-wrap" }, h("table", { class: "table stack-sm" },
        h("thead", null, h("tr", null, ["Row", "Name", "People", "Phone", "Check", "What to do"].map(t => h("th", { scope: "col", text: t })))), tbody)),
        status, h("div", { class: "btn-row end" }, A.button("Back", { onclick: () => stepChoose(), disabled: false }), importBtn));
      paint();
    }
    A.openDialog(dlg, { title: "Import a guest list", className: "wide", body: root, sticky: true, actions: [A.button("Close", { onclick: () => A.closeDialog(dlg) })] });
    stepChoose();
  }

  /* ---------- The view ---------- */
  const f = { q: "", status: "all", link: "all", sent: "all" };
  let sort = { key: "name", dir: 1 };

  function exportAll() {
    const s = A.settings();
    const cols = [
      { label: "Invitation name", value: r => r.inv.name }, { label: "Guest allowance", value: r => Number(r.inv.max_guests) },
      { label: "Link active", value: r => (r.inv.active ? "yes" : "no") }, { label: "RSVP status", value: r => L.STATUS_LABEL[r.status] },
      { label: "Phone", value: r => (r.phone ? L.formatPhone(r.phone) : "") },
      { label: "Personal link", value: r => L.buildInviteLink(s.site_url, r.inv.token) },
      { label: "Sent at", value: r => r.sentAt || "" }, { label: "How did you send it?", value: r => channelLabel(r.sentChannel) }
    ];
    A.download("invitations-" + A.today() + ".csv", L.toCsv(cols, A.joined()));
    A.toast("Downloaded. This file has personal links and phone numbers, so please keep it private.");
  }
  A.exportInvitations = exportAll;

  A.views = A.views || {};
  A.views.invitations = {
    title: "Invitations",
    mount(root) {
      this.root = root;
      A.clear(root);
      const search = h("input", { type: "search", placeholder: "Search by name", "aria-label": "Search invitations", value: f.q });
      search.addEventListener("input", A.debounce(() => { f.q = search.value; this.paint(); }, 120));
      const selStatus = A.select([{ value: "all", label: "Everyone" }, { value: "awaiting", label: "Not replied yet" }, { value: "accepted", label: "Accepted" }, { value: "declined", label: "Declined" }], f.status, { "aria-label": "Filter by reply" });
      const selLink = A.select([{ value: "all", label: "All links" }, { value: "active", label: "Links that work" }, { value: "inactive", label: "Turned-off links" }], f.link, { "aria-label": "Filter by link status" });
      const selSent = A.select([{ value: "all", label: "Sent or not sent" }, { value: "sent", label: "Marked as sent" }, { value: "unsent", label: "Not marked as sent" }], f.sent, { "aria-label": "Filter by sent status" });
      [[selStatus, "status"], [selLink, "link"], [selSent, "sent"]].forEach(([el, k]) => el.addEventListener("change", () => { f[k] = el.value; this.paint(); }));
      root.append(
        A.pageHeader("Invitations", "Add your guests, send each one their personal link, and tick off who has been sent theirs.", [
          A.button("Import a guest list", { icon: "upload", onclick: openImport }), A.button("New invitation", { kind: "primary", icon: "plus", onclick: () => openInvitationForm() })]),
        h("div", { class: "toolbar" }, h("div", { class: "search" }, A.icon("search"), search), selStatus, selLink, selSent,
          A.button("Download list", { icon: "download", onclick: exportAll, title: "Download names, links and phone numbers as a spreadsheet" })),
        h("div", { id: "invResults" }));
      this.paint();
    },
    update() { if (this.root && document.getElementById("invResults")) this.paint(); },
    paint() {
      const box = document.getElementById("invResults"), s = A.state;
      A.clear(box);
      if (s.status === "loading" && !s.loadedAt) { box.append(A.loadingBlock("Loading invitations…")); return; }
      if (s.status === "error" && !s.loadedAt) { box.append(A.errorBlock(s.error, () => A.loadAll())); return; }
      const all = A.joined();
      if (!all.length) { box.append(A.emptyState("No invitations yet", "Add your first guest, or import a whole list from a spreadsheet.", A.button("New invitation", { kind: "primary", icon: "plus", onclick: () => openInvitationForm() }))); return; }
      let rows = all.filter(r => L.matchesQuery([r.inv.name], f.q) && (f.status === "all" || r.status === f.status)
        && (f.link === "all" || (f.link === "active") === !!r.inv.active) && (f.sent === "all" || (f.sent === "sent") === !!r.sentAt));
      const keyFn = { name: r => r.inv.name, allowance: r => Number(r.inv.max_guests), status: r => r.status, sent: r => r.sentAt || "" }[sort.key];
      rows.sort((a, b) => { const x = keyFn(a), y = keyFn(b); return (typeof x === "number" ? x - y : L.compareText(x, y)) * sort.dir || L.compareText(a.inv.name, b.inv.name); });
      box.append(h("p", { class: "muted small", role: "status", text: rows.length === all.length ? A.plural(all.length, "invitation") : rows.length + " of " + A.plural(all.length, "invitation") }));
      if (!rows.length) { box.append(A.emptyState("Nothing found", "Try a different name, or set the filters back to “Everyone”.")); return; }
      const th = (label, key) => h("th", { scope: "col", "aria-sort": sort.key === key ? (sort.dir > 0 ? "ascending" : "descending") : "none" },
        h("button", { class: "sort", type: "button", onclick: () => { sort = { key, dir: sort.key === key ? -sort.dir : 1 }; this.paint(); } }, label));
      const body = h("tbody", null, rows.map(r => {
        const off = !r.inv.active;
        const nameBtn = h("button", { class: "link-btn", type: "button", onclick: () => A.openInvitationDrawer(r.inv.id) }, r.inv.name);
        return h("tr", { class: off ? "row-off" : "" },
          h("td", { "data-label": "Invitation" }, nameBtn, r.phone ? h("small", { class: "muted block", text: L.formatPhone(r.phone) }) : null),
          h("td", { "data-label": "People invited", text: String(r.inv.max_guests) }),
          h("td", { "data-label": "Reply" }, A.statusBadge(r.status), r.status === "accepted" ? h("small", { class: "muted block", text: A.plural(r.rsvp.guest_count, "person", "people") }) : null),
          h("td", { "data-label": "Link" }, A.badge(off ? "Turned off" : "Working", off ? "muted" : "ok")),
          h("td", { "data-label": "Sent" }, r.sentAt ? [A.badge("Sent", "ok"), h("small", { class: "muted block", text: A.fmtDate(r.sentAt) })] : A.badge("Not sent", "warn")),
          h("td", { "data-label": "Send", class: "actions-cell" }, h("div", { class: "row-actions" },
            A.button("Copy message", { size: "sm", icon: "copy", onclick: copyMessage(r, "invite"), disabled: off, title: off ? "Turn this link back on first" : "Copy the invitation message" }),
            A.iconButton("link", "Copy personal link for " + r.inv.name, copyLink(r), { size: "sm", disabled: off, title: off ? "Turn this link back on first" : "Copy personal link" }),
            A.iconButton("send", "Open WhatsApp for " + r.inv.name, openWhatsApp(r, "invite"), { size: "sm", disabled: off, title: off ? "Turn this link back on first" : "Open WhatsApp with the message (does not send)" }),
            A.menuButton("More actions for " + r.inv.name, [
              { label: "View details", run: () => A.openInvitationDrawer(r.inv.id) },
              { label: "Change name or number of people", run: () => openInvitationForm(r) },
              { label: r.sentAt ? "Update sent date…" : "Mark as sent…", run: () => openSentDialog(r) },
              r.status === "awaiting" ? { label: "Copy reminder message", run: copyMessage(r, "reminder"), disabled: off } : null,
              { label: off ? "Turn link back on" : "Turn link off", run: () => toggleActive(r), danger: !off }]))));
      }));
      box.append(h("div", { class: "table-wrap" }, h("table", { class: "table stack-sm" },
        h("thead", null, h("tr", null, th("Invitation", "name"), th("People invited", "allowance"), th("Reply", "status"), h("th", { scope: "col", text: "Link" }), th("Sent", "sent"), h("th", { scope: "col", text: "Send" }))), body)));
    }
  };
  A.openInvitationForm = openInvitationForm;
})();
