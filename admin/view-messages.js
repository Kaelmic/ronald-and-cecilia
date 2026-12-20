(function () {
  "use strict";
  const A = window.AdminApp, L = window.AdminLib, h = A.h;

  const f = { q: "", vis: "all" };
  const flash = new Set();          // ids of notes that just arrived or changed
  let lastSeen = new Map();         // id -> updated_at, to spot live changes
  let primed = false;

  const CONN = {
    live: ["Up to date", "ok", "New and changed notes appear here by themselves."],
    connecting: ["Connecting…", "warn", "Getting connected so new notes show up by themselves."],
    reconnecting: ["Reconnecting…", "warn", "The connection dropped. It is trying again and will fetch anything you missed."],
    offline: ["Not connected", "err", "New notes will not appear by themselves. Press Refresh to check."]
  };

  function exportNotes() {
    const inv = id => (A.invitationById(id) || {}).name || "";
    const cols = [
      { label: "Guest display name", value: m => m.name }, { label: "Invitation", value: m => inv(m.invitation_id) },
      { label: "Message", value: m => m.message }, { label: "Shown or hidden", value: m => (m.approved === false ? "hidden" : "shown") },
      { label: "Created", value: m => m.created_at }, { label: "Updated", value: m => m.updated_at }
    ];
    A.download("notes-" + A.today() + ".csv", L.toCsv(cols, A.state.messages));
    A.toast("Downloaded " + A.plural(A.state.messages.length, "note") + ".");
  }
  A.exportNotes = exportNotes;

  async function setVisible(m, visible) {
    try {
      await A.api.setApproved(m.id, visible);
      await A.refresh(["messages"]);
      A.toast(visible ? "Note is showing on the website again." : "Note hidden from the website.", {
        action: { label: "Undo", run: async () => { try { await A.api.setApproved(m.id, !visible); await A.refresh(["messages"]); } catch (e) { A.toast(e.message, { tone: "error" }); } } }
      });
    } catch (e) { A.toast(e.message, { tone: "error" }); }
  }

  A.views = A.views || {};
  A.views.messages = {
    title: "Messages",
    mount(root) {
      this.root = root; A.clear(root);
      const search = h("input", { type: "search", placeholder: "Search by name or words in the note", "aria-label": "Search notes", value: f.q });
      search.addEventListener("input", A.debounce(() => { f.q = search.value; this.paint(); }, 120));
      const sel = A.select([{ value: "all", label: "Shown and hidden" }, { value: "visible", label: "Shown on website" }, { value: "hidden", label: "Hidden from website" }], f.vis, { "aria-label": "Filter by visibility" });
      sel.addEventListener("change", () => { f.vis = sel.value; this.paint(); });
      this.pill = h("span", { class: "conn" });
      this.refreshBtn = A.button("Refresh", { icon: "refresh" });
      A.guarded(this.refreshBtn, async () => {
        try { await A.refresh(["messages", "invitations"]); A.toast("Checked. You have the latest notes."); } catch (e) { A.toast(e.message, { tone: "error" }); }
      });
      root.append(A.pageHeader("Messages from your guests", "Each guest can leave one note. If you hide a note, it disappears from the wedding website but is not deleted, and you can bring it back any time.", [this.pill, this.refreshBtn]),
        h("div", { class: "toolbar" }, h("div", { class: "search" }, A.icon("search"), search), sel, A.button("Download notes", { icon: "download", onclick: exportNotes })),
        h("div", { id: "msgResults" }), h("div", { id: "msgUnlinked" }));
      this.paintConn(); this.paint();
    },
    paintConn() {
      if (!this.pill || !this.pill.isConnected) return;
      const [label, tone, hint] = CONN[A.state.conn] || CONN.offline;
      A.clear(this.pill); this.pill.className = "conn " + tone; this.pill.title = hint;
      this.pill.append(h("span", { class: "dot", "aria-hidden": "true" }), h("span", { text: label }),
        A.state.loadedAt ? h("small", { text: " · checked at " + A.fmtDateTime(new Date(A.state.loadedAt).toISOString()).split(", ").pop() }) : null);
      this.pill.setAttribute("role", "status"); this.pill.setAttribute("aria-label", "Connection: " + label + ". " + hint);
    },
    update() { if (this.root && document.getElementById("msgResults")) { this.paintConn(); this.paint(); } },
    paint() {
      const box = document.getElementById("msgResults"), s = A.state;
      A.clear(box); A.clear(document.getElementById("msgUnlinked"));
      if (s.status === "loading" && !s.loadedAt) { box.append(A.loadingBlock("Loading notes…")); return; }
      if (s.status === "error" && !s.loadedAt) { box.append(A.errorBlock(s.error, () => A.loadAll())); return; }

      // Spot changes that arrived since the last paint (live updates) so they can be highlighted and announced.
      const now = new Map(s.messages.map(m => [m.id, m.updated_at || m.created_at]));
      if (primed) s.messages.forEach(m => { if (lastSeen.get(m.id) !== now.get(m.id)) { flash.add(m.id); setTimeout(() => { flash.delete(m.id); }, 6000); } });
      lastSeen = now; primed = true;

      const name = id => (A.invitationById(id) || {}).name || "";
      const linked = s.messages.filter(m => m.invitation_id && A.invitationById(m.invitation_id));
      const rows = linked.filter(m => (f.vis === "all" || (f.vis === "hidden") === (m.approved === false))
        && L.matchesQuery([m.name, m.message, name(m.invitation_id)], f.q)).sort((a, b) => L.stamp(b) - L.stamp(a));
      box.append(h("p", { class: "muted small", role: "status", text: rows.length === linked.length ? A.plural(linked.length, "note") : rows.length + " of " + A.plural(linked.length, "note") }));
      if (!linked.length) box.append(A.emptyState("No notes yet", "When a guest leaves a note on the website, it will appear here straight away."));
      else if (!rows.length) box.append(A.emptyState("Nothing found", "Try different words, or set the filter back to “Shown and hidden”."));
      else box.append(h("ul", { class: "notes" }, rows.map(m => card(m, name(m.invitation_id)))));

      const un = A.unlinkedMessages();
      if (un.length) {
        document.getElementById("msgUnlinked").append(h("section", { class: "panel" },
          h("h2", { class: "section-title", text: "Older notes not connected to an invitation (" + un.length + ")" }),
          h("p", { class: "muted", text: "These came in before personal links existed. You can hide or copy them here, or connect each one to an invitation yourself. We never guess by name." }),
          h("ul", { class: "notes" }, un.sort((a, b) => L.stamp(b) - L.stamp(a)).map(m => card(m, "")))));
      }
    }
  };

  function card(m, invName) {
    const hidden = m.approved === false;
    const edited = L.wasEdited(m);
    return h("li", { class: "note-card" + (hidden ? " is-hidden" : "") + (flash.has(m.id) ? " is-new" : ""), dataset: { id: m.id } },
      h("div", { class: "note-head" },
        h("div", null, h("strong", { class: "note-from", text: m.name || "(no name)" }),
          h("div", { class: "muted small" }, m.invitation_id && invName ? "From invitation: " : "", m.invitation_id && invName
            ? h("button", { class: "link-btn", type: "button", onclick: () => A.openInvitationDrawer(m.invitation_id) }, invName)
            : A.badge("Not linked", "warn"))),
        h("div", { class: "badges" }, hidden ? A.badge("Hidden", "muted") : A.badge("Shown", "ok"), flash.has(m.id) ? A.badge("New", "info") : null)),
      h("p", { class: "note-text", text: m.message }),
      h("div", { class: "note-foot" },
        h("span", { class: "muted small" }, "Written " + A.fmtDateTime(m.created_at), edited ? " · Changed " + A.fmtDateTime(m.updated_at) : ""),
        h("div", { class: "btn-row" },
          A.button("Copy text", { size: "sm", icon: "copy", onclick: () => A.copyText(m.message, "Note copied.") }),
          !m.invitation_id || !invName ? A.button("Connect…", { size: "sm", onclick: () => A.openLinkDialog("message", m) }) : null,
          A.guarded(A.button(hidden ? "Restore" : "Hide", { size: "sm", icon: hidden ? "eye" : "eyeoff", aria: (hidden ? "Restore note from " : "Hide note from ") + (m.name || "guest") }), () => setVisible(m, hidden)))));
  }

  // Live announcements for screen readers, and connection pill updates, independent of which view is open.
  A.on("live-message", p => {
    const row = p.new && p.new.name ? p.new : null;
    if (p.eventType === "INSERT" && row) A.announce("New note from " + row.name);
    else if (p.eventType === "UPDATE" && row) A.announce("Note from " + row.name + " was updated");
  });
  A.on("conn", () => { const v = A.views.messages; if (v && v.pill && v.pill.isConnected) v.paintConn(); });
})();
