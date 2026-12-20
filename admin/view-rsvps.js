(function () {
  "use strict";
  const A = window.AdminApp, L = window.AdminLib, h = A.h;
  const CFG = window.ADMIN_CONFIG;

  const f = { q: "", status: "all" };
  let sort = { key: "name", dir: 1 };

  function exportRsvps(rows) {
    const cols = [
      { label: "Invitation", value: r => r.inv.name }, { label: "Answer", value: r => L.STATUS_LABEL[r.status] },
      { label: "Number attending", value: r => (r.status === "accepted" ? Number(r.rsvp.guest_count) : 0) },
      { label: "Guest allowance", value: r => Number(r.inv.max_guests) }, { label: "Link active", value: r => (r.inv.active ? "yes" : "no") },
      { label: "Replied as", value: r => (r.rsvp ? r.rsvp.name : "") }, { label: "Additional guests", value: r => (r.rsvp && r.rsvp.attending ? r.rsvp.guest_names : "") },
      { label: "Email", value: r => (r.rsvp ? r.rsvp.email : "") }, { label: "Dietary", value: r => (r.rsvp && r.rsvp.attending ? r.rsvp.dietary : "") },
      { label: "Song request", value: r => (r.rsvp && r.rsvp.attending ? r.rsvp.song : "") },
      { label: "Last update", value: r => (r.rsvp ? r.rsvp.updated_at || r.rsvp.created_at : "") },
      { label: "Edits used", value: r => L.editsInfo(r.rsvp, CFG.rsvpEditLimit).used }, { label: "Edits remaining", value: r => L.editsInfo(r.rsvp, CFG.rsvpEditLimit).remaining }
    ];
    A.download("rsvps-" + A.today() + ".csv", L.toCsv(cols, rows));
    A.toast("Downloaded. This file has guests' contact details, so please keep it private.");
  }
  A.exportRsvps = () => exportRsvps(A.joined());

  /* ---------- Link an older record to an invitation (explicit, never by name) ---------- */
  function openLinkDialog(kind, record) {
    const dlg = document.getElementById("dlg");
    const rs = A.rsvpMap(), ns = A.noteMap();
    const candidates = A.state.invitations.filter(i => {
      if (kind === "rsvp") return !rs.has(i.id) && !(record.attending && Number(record.guest_count) > Number(i.max_guests));
      return !ns.has(i.id);
    });
    const filter = h("input", { type: "search", placeholder: "Type to find an invitation", "aria-label": "Type to find an invitation" });
    const list = h("select", { size: "8", "aria-label": "Invitation to link to" });
    const error = h("p", { class: "field-error", role: "alert" });
    function fill() {
      A.clear(list);
      candidates.filter(i => L.matchesQuery([i.name], filter.value)).sort((a, b) => L.compareText(a.name, b.name))
        .forEach(i => list.append(h("option", { value: i.id, text: i.name + " (" + A.plural(i.max_guests, "place") + (i.active ? "" : ", inactive") + ")" })));
    }
    filter.addEventListener("input", fill); fill();
    const summary = h("p", { class: "callout", role: "status", text: "Pick an invitation from the list above." });
    list.addEventListener("change", () => {
      const inv = A.invitationById(list.value);
      summary.textContent = inv ? "Connect the " + (kind === "rsvp" ? "reply" : "note") + " from “" + record.name + "” to “" + inv.name + "”. Nothing they wrote will change." : "Pick an invitation from the list above.";
    });
    const go = A.button("Connect to this invitation", { kind: "primary" });
    A.guarded(go, async () => {
      error.textContent = "";
      if (!list.value) { error.textContent = "Please pick an invitation first."; return; }
      const inv = A.invitationById(list.value);
      try {
        await A.api.linkRecord(kind, record.id, inv.id);
        await A.refresh([kind === "rsvp" ? "rsvps" : "messages"]);
        A.toast("Connected to " + inv.name + ".");
        A.closeDialog(dlg); A.closeDialog(document.getElementById("drawer"));
      } catch (e) { error.textContent = e.message; }
    });
    A.openDialog(dlg, {
      title: "Connect to an invitation",
      body: h("div", { class: "stack" },
        h("p", null, "This came in before invitations existed. Pick the invitation that “", h("strong", { text: record.name }), "” belongs to. We never match by name, because two families can share one."),
        kind === "rsvp" ? h("p", { class: "muted small", text: "Only invitations that have no reply yet, and have enough places, are shown." }) : h("p", { class: "muted small", text: "Only invitations that have no note yet are shown." }),
        filter, list, summary, error),
      actions: [A.button("Cancel", { onclick: () => A.closeDialog(dlg) }), go]
    });
  }
  A.openLinkDialog = openLinkDialog;

  /* ---------- Details for a record that belongs to no invitation ---------- */
  A.openUnlinkedDrawer = function (kind, id) {
    const rec = (kind === "rsvp" ? A.state.rsvps : A.state.messages).find(r => r.id === id);
    if (!rec) return;
    const d = document.getElementById("drawer");
    const kv = pairs => h("dl", { class: "kv" }, pairs.filter(Boolean).map(([k, v]) => [h("dt", { text: k }), h("dd", null, v == null || v === "" ? h("span", { class: "muted", text: "–" }) : v)]));
    const details = kind === "rsvp"
      ? kv([["Answer", A.badge(rec.attending ? "Said yes" : "Said no", rec.attending ? "ok" : "muted")], rec.attending ? ["People coming", String(rec.guest_count)] : null,
          ["Name given", rec.name], ["Email", rec.email], rec.attending ? ["Other guests' names", rec.guest_names] : null,
          rec.attending ? ["Food needs", rec.dietary] : null, rec.attending ? ["Song request", rec.song] : null, ["Received", A.fmtDateTime(rec.created_at)], ["Last update", A.fmtDateTime(rec.updated_at || rec.created_at)]])
      : [kv([["Name given", rec.name], ["Visibility", A.badge(rec.approved === false ? "Hidden" : "Visible", rec.approved === false ? "muted" : "ok")], ["Written", A.fmtDateTime(rec.created_at)]]), h("p", { class: "note-text", text: rec.message })];
    d.className = "drawer";
    A.clear(d);
    d.append(h("header", { class: "dlg-head" }, h("h2", { id: "drawerTitle", text: rec.name || "Unlinked record" }), A.iconButton("x", "Close", () => d.close())),
      h("div", { class: "dlg-body stack-lg" },
        h("p", { class: "callout warn", text: "This " + (kind === "rsvp" ? "reply" : "note") + " is not connected to any invitation, so it is kept apart and not counted in your totals." }),
        details),
      h("footer", { class: "dlg-actions" }, A.button("Connect to an invitation…", { kind: "primary", onclick: () => openLinkDialog(kind, rec) })));
    d.onclose = null;
    if (!d.open) d.showModal();
  };

  A.views = A.views || {};
  A.views.rsvps = {
    title: "Replies",
    mount(root) {
      this.root = root; A.clear(root);
      const search = h("input", { type: "search", placeholder: "Search names, food needs, songs…", "aria-label": "Search replies", value: f.q });
      search.addEventListener("input", A.debounce(() => { f.q = search.value; this.paint(); }, 120));
      const sel = A.select([{ value: "all", label: "Everyone" }, { value: "accepted", label: "Said yes" }, { value: "declined", label: "Said no" }, { value: "awaiting", label: "Not replied yet" }], f.status, { "aria-label": "Filter by reply" });
      sel.addEventListener("change", () => { f.status = sel.value; this.paint(); });
      this.exportBtn = A.button("Download replies", { icon: "download", onclick: () => exportRsvps(this.rows || []) });
      root.append(A.pageHeader("Replies", "Who has said yes or no. Click a name to see everything they wrote."),
        h("div", { class: "toolbar" }, h("div", { class: "search" }, A.icon("search"), search), sel, this.exportBtn),
        h("div", { id: "rsvpResults" }), h("div", { id: "rsvpUnlinked" }));
      this.paint();
    },
    update() { if (this.root && document.getElementById("rsvpResults")) this.paint(); },
    paint() {
      const box = document.getElementById("rsvpResults"), s = A.state;
      A.clear(box); A.clear(document.getElementById("rsvpUnlinked"));
      if (s.status === "loading" && !s.loadedAt) { box.append(A.loadingBlock("Loading replies…")); return; }
      if (s.status === "error" && !s.loadedAt) { box.append(A.errorBlock(s.error, () => A.loadAll())); return; }
      const all = A.joined();
      const text = r => [r.inv.name, r.rsvp && r.rsvp.name, r.rsvp && r.rsvp.guest_names, r.rsvp && r.rsvp.email, r.rsvp && r.rsvp.dietary, r.rsvp && r.rsvp.song];
      const rows = all.filter(r => (f.status === "all" || r.status === f.status) && L.matchesQuery(text(r), f.q));
      const key = { name: r => r.inv.name, status: r => r.status, attending: r => (r.status === "accepted" ? Number(r.rsvp.guest_count) : -1),
        updated: r => (r.rsvp ? L.stamp(r.rsvp) : 0), edits: r => L.editsInfo(r.rsvp, CFG.rsvpEditLimit).used }[sort.key];
      rows.sort((a, b) => { const x = key(a), y = key(b); return (typeof x === "number" ? x - y : L.compareText(x, y)) * sort.dir || L.compareText(a.inv.name, b.inv.name); });
      this.rows = rows; this.exportBtn.querySelector("span").textContent = "Download " + (rows.length === 1 ? "1 reply" : rows.length + " replies"); this.exportBtn.disabled = !rows.length;
      if (!all.length) box.append(A.emptyState("No invitations yet", "Replies will show up here once you have added guests and they start answering."));
      else {
        box.append(h("p", { class: "muted small", role: "status", text: rows.length === all.length ? A.plural(all.length, "invitation") : rows.length + " of " + A.plural(all.length, "invitation") }));
        if (!rows.length) box.append(A.emptyState("Nothing found", "Try a different word, or set the filter back to “Everyone”."));
        else {
          const th = (label, k, cls) => h("th", { scope: "col", class: cls || "", "aria-sort": sort.key === k ? (sort.dir > 0 ? "ascending" : "descending") : "none" },
            h("button", { class: "sort", type: "button", onclick: () => { sort = { key: k, dir: sort.key === k ? -sort.dir : (k === "updated" ? -1 : 1) }; this.paint(); } }, label));
          const trunc = (t, cls) => h("td", { class: "trunc " + (cls || ""), title: t || "" }, t ? h("span", { text: t }) : h("span", { class: "muted", text: "–" }));
          const body = h("tbody", null, rows.map(r => {
            const e = L.editsInfo(r.rsvp, CFG.rsvpEditLimit), yes = r.status === "accepted";
            return h("tr", { class: r.inv.active ? "" : "row-off" },
              h("td", { "data-label": "Invitation" }, h("button", { class: "link-btn", type: "button", onclick: () => A.openInvitationDrawer(r.inv.id, true) }, r.inv.name), r.inv.active ? null : h("small", { class: "muted block", text: "Link turned off" })),
              h("td", { "data-label": "Answer" }, A.statusBadge(r.status)),
              h("td", { "data-label": "Coming", text: yes ? String(r.rsvp.guest_count) + " of " + r.inv.max_guests : r.status === "declined" ? "0" : "–" }),
              trunc(yes ? r.rsvp.guest_names : "", "col-names"), trunc(r.rsvp ? r.rsvp.email : "", "col-email"),
              trunc(yes ? r.rsvp.dietary : "", "col-diet"), trunc(yes ? r.rsvp.song : "", "col-song"),
              h("td", { "data-label": "Last update" }, r.rsvp ? A.timeEl(r.rsvp.updated_at || r.rsvp.created_at) : h("span", { class: "muted", text: "–" })),
              h("td", { "data-label": "Changes made", text: r.rsvp ? e.used + " of " + e.limit + " used" : "–" }));
          }));
          box.append(h("div", { class: "table-wrap" }, h("table", { class: "table stack-sm rsvp-table" },
            h("thead", null, h("tr", null, th("Invitation", "name"), th("Answer", "status"), th("Coming", "attending"), h("th", { scope: "col", class: "col-names", text: "Other guests" }),
              h("th", { scope: "col", class: "col-email", text: "Email" }), h("th", { scope: "col", class: "col-diet", text: "Food needs" }), h("th", { scope: "col", class: "col-song", text: "Song" }),
              th("Last update", "updated"), th("Changes made", "edits"))), body)));
        }
      }
      const un = A.unlinkedRsvps();
      if (un.length) {
        document.getElementById("rsvpUnlinked").append(h("section", { class: "panel" },
          h("h2", { class: "section-title", text: "Older replies not connected to an invitation (" + un.length + ")" }),
          h("p", { class: "muted", text: "These came in before personal links existed. They are kept exactly as they arrived and are not counted in your totals. We never guess who they belong to: connect each one yourself when you are sure." }),
          h("div", { class: "table-wrap" }, h("table", { class: "table stack-sm" },
            h("thead", null, h("tr", null, ["Name given", "Answer", "People", "Received", ""].map(t => h("th", { scope: "col", text: t })))),
            h("tbody", null, un.map(r => h("tr", null,
              h("td", { "data-label": "Name given" }, h("button", { class: "link-btn", type: "button", onclick: () => A.openUnlinkedDrawer("rsvp", r.id) }, r.name || "(no name)")),
              h("td", { "data-label": "Answer" }, A.badge(r.attending ? "Said yes" : "Said no", r.attending ? "ok" : "muted")),
              h("td", { "data-label": "People", text: r.attending ? String(r.guest_count) : "–" }),
              h("td", { "data-label": "Received" }, A.timeEl(r.created_at)),
              h("td", { class: "actions-cell" }, A.button("Connect…", { size: "sm", onclick: () => openLinkDialog("rsvp", r) })))))))));
      }
    }
  };
})();
