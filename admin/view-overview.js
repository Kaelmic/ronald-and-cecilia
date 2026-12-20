(function () {
  "use strict";
  const A = window.AdminApp, L = window.AdminLib, h = A.h;

  function stat(label, value, unit, tone) {
    return h("div", { class: "stat " + (tone || "") }, h("span", { class: "stat-label", text: label }),
      h("strong", { class: "stat-value", text: String(value) }), h("span", { class: "stat-unit", text: unit }));
  }

  function activity() {
    const items = [];
    const invName = id => (A.invitationById(id) || {}).name;
    A.state.rsvps.forEach(r => {
      const name = invName(r.invitation_id);
      const who = name || (r.name ? r.name + " (not linked)" : "Unknown guest");
      const edits = Number(r.edit_count) || 0;
      const what = r.attending
        ? (edits ? "changed their reply: coming, " : "said yes for ") + A.plural(Number(r.guest_count) || 0, "person", "people")
        : (edits ? "changed their reply: " : "") + "declined";
      items.push({ t: L.stamp(r), kind: "rsvp", who, what, link: r.invitation_id && name ? () => A.openInvitationDrawer(r.invitation_id) : () => A.openUnlinkedDrawer("rsvp", r.id) });
    });
    A.state.messages.forEach(m => {
      const name = invName(m.invitation_id);
      items.push({ t: L.stamp(m), kind: "note", who: name || (m.name ? m.name + " (not linked)" : "Unknown guest"),
        what: L.wasEdited(m) ? "updated their note" : "left a note", link: () => { location.hash = "#messages"; } });
    });
    return items.sort((a, b) => b.t - a.t).slice(0, 8);
  }

  A.views = A.views || {};
  A.views.overview = {
    title: "Overview",
    mount(root) {
      this.root = root;
      this.update();
    },
    update() {
      const s = A.state, root = this.root;
      A.clear(root);
      root.append(A.pageHeader("Overview", "A quick look at who has replied. Everything here updates by itself."));
      if (s.status === "loading" && !s.loadedAt) { root.append(A.loadingBlock("Loading your guest list…")); return; }
      if (s.status === "error" && !s.loadedAt) { root.append(A.errorBlock(s.error, () => A.loadAll())); return; }

      const o = L.computeOverview(s.invitations, s.rsvps, s.messages);
      const anySent = A.joined().some(r => r.sentAt);
      root.append(h("details", { class: "panel guide", open: !s.invitations.length || !anySent },
        h("summary", { text: "New here? Four simple steps" }),
        h("ol", { class: "plain-list steps" },
          h("li", null, h("strong", { text: "Add your guests. " }), "Go to ", h("a", { href: "#invitations", text: "Invitations" }), " and press “New invitation”, or import a whole list from a spreadsheet."),
          h("li", null, h("strong", { text: "Send each person their link. " }), "Press “Copy message”, then paste it into WhatsApp, Messenger or email. Each family gets its own link."),
          h("li", null, h("strong", { text: "Tick it off. " }), "After you really have sent it, choose “Mark as sent” so you can see who is still waiting for their invitation."),
          h("li", null, h("strong", { text: "Watch the replies come in. " }), "Replies and notes appear here and under Replies and Messages. You don't need to refresh anything."))));
      const ex = o.excluded;

      root.append(
        h("section", { "aria-labelledby": "ovInv" },
          h("h2", { id: "ovInv", class: "section-title", text: "Invitations", }), h("p", { class: "muted small", text: "Each invitation is one personal link, sent to one person or one family." }),
          h("div", { class: "stats four" },
            stat("Active", o.invitations.active, "invitations"),
            stat("Not replied yet", o.invitations.awaiting, "invitations", "warn"),
            stat("Accepted", o.invitations.accepted, "invitations", "ok"),
            stat("Declined", o.invitations.declined, "invitations"))),
        h("section", { "aria-labelledby": "ovPeople" },
          h("h2", { id: "ovPeople", class: "section-title", text: "People and notes" }),
          h("div", { class: "stats two" },
            stat("People coming", o.people.attending, "added up from every “Yes” reply", "ok"),
            stat("Notes from guests", o.notes.total, o.notes.hidden ? o.notes.hidden + " hidden from the public album" : "all visible"))));

      const lines = [
        h("li", null, h("strong", { text: "Invitations and people are different. " }), "The top row counts invitations (one per family). “People coming” adds up how many people each family said would come."),
        h("li", null, h("strong", { text: "Places offered. " }), "You have invited up to " + o.people.allowance + " people in total. " + o.people.attending + " have said yes so far.")
      ];
      lines.push(h("li", null, h("strong", { text: "Turned-off invitations " }), "are not counted in any number above. ",
        ex.inactiveInvitations
          ? ex.inactiveInvitations + " " + (ex.inactiveInvitations === 1 ? "is" : "are") + " turned off" + (ex.inactiveWithReply ? ", and " + ex.inactiveWithReply + " of them had already replied (" + A.plural(ex.inactiveAttending, "person", "people") + " coming, not counted)" : "") + "."
          : "None are turned off."));
      lines.push(h("li", null, h("strong", { text: "Older replies and notes " }), "from before personal links existed are kept separate and not counted above, because we never guess who they belong to. ",
        ex.unlinkedRsvps || ex.unlinkedNotes
          ? "Right now there are " + A.plural(ex.unlinkedRsvps, "reply", "replies") + (ex.unlinkedAttending ? " (" + A.plural(ex.unlinkedAttending, "person", "people") + " saying yes)" : "") + " and " + A.plural(ex.unlinkedNotes, "note") + ". "
          : "There are none. ",
        (ex.unlinkedRsvps || ex.unlinkedNotes) ? h("a", { href: "#rsvps", text: "See them" }) : null));
      root.append(h("section", { class: "panel" }, h("h2", { class: "section-title", text: "How these numbers work" }), h("ul", { class: "plain-list" }, lines)));

      const acts = activity();
      const list = acts.length
        ? h("ul", { class: "activity" }, acts.map(a => h("li", null,
            h("button", { class: "activity-row", type: "button", onclick: a.link },
              h("span", { class: "activity-icon " + a.kind }, A.icon(a.kind === "rsvp" ? "rsvps" : "messages")),
              h("span", { class: "activity-text" }, h("strong", { text: a.who }), " " + a.what),
              h("span", { class: "activity-time" }, A.timeEl(new Date(a.t).toISOString()))))))
        : A.emptyState("Nothing yet", "Replies and notes will show up here as your guests send them.");
      root.append(h("section", { class: "panel" }, h("h2", { class: "section-title", text: "Latest from your guests" }), list));
    }
  };
})();
