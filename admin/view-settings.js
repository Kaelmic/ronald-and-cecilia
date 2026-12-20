(function () {
  "use strict";
  const A = window.AdminApp, L = window.AdminLib, h = A.h;
  const PH = { name: "Guest name", people: "Number of people (“4 people”)", guests: "Number only", link: "Personal link", deadline: "Reply-by date", couple: "Our names" };
  const CHIP = { name: "Guest name", people: "“4 people”", guests: "Number", link: "Personal link", deadline: "Reply-by date", couple: "Our names" };

  A.views = A.views || {};
  A.views.settings = {
    title: "Settings",
    mount(root) {
      this.root = root; this.dirty = false;
      this.build();
    },
    update() {
      // Never rebuild while the admin is typing; only pick up changes if nothing is pending.
      if (!this.dirty && this.root && A.state.status === "ready" && !this.built) this.build();
    },
    unmount() { this.built = false; },
    build() {
      const root = this.root; A.clear(root);
      root.append(A.pageHeader("Settings", "The wording of your messages and a few details. Nothing here can break your guests' invitations."));
      if (A.state.status === "loading" && !A.state.loadedAt) { root.append(A.loadingBlock()); this.built = false; return; }
      this.built = true;
      const cur = A.settings(), self = this;

      const url = h("input", { type: "url", value: cur.site_url, autocomplete: "off", spellcheck: "false", "aria-describedby": "stUrlErr" });
      const deadline = h("input", { type: "date", value: cur.rsvp_deadline });
      const cc = h("input", { type: "text", value: cur.default_country_code, inputmode: "numeric", maxlength: "4", style: "max-width:6rem" });
      const tpl = h("textarea", { rows: 11, value: cur.message_template, "aria-describedby": "stTplHelp" });
      const rem = h("textarea", { rows: 8, value: cur.reminder_template });
      const prevInvite = h("pre", { class: "preview", "aria-live": "polite" }), prevRemind = h("pre", { class: "preview", "aria-live": "polite" });
      const err = h("p", { class: "field-error", role: "alert" });
      const msg = h("p", { class: "muted", role: "status" });
      const save = A.button("Save settings", { kind: "primary" });

      // The preview uses the first real invitation when there is one; otherwise a clearly labelled stand-in.
      const sample = (A.state.invitations[0] || { id: "x", name: "Sample guest", max_guests: 2, token: "00000000-0000-0000-0000-000000000000", active: true });
      const sampleLabel = A.state.invitations[0] ? "This is how it will look for “" + sample.name + "”." : "Example only, using a made-up guest, because you have not added anyone yet.";
      const settingsNow = () => ({ site_url: url.value.trim(), rsvp_deadline: deadline.value, default_country_code: cc.value.trim(), couple: cur.couple });
      function paint() {
        self.dirty = true;
        const s = settingsNow();
        [[tpl, prevInvite], [rem, prevRemind]].forEach(([ta, pre]) => {
          const r = L.invitationMessage(ta.value, sample, s);
          pre.textContent = r.text; pre.dataset.warn = r.unknown.length ? "Not recognised: " + r.unknown.join(", ") : "";
        });
        const bad = [];
        if (!L.normaliseSiteUrl(s.site_url)) bad.push("website URL");
        err.textContent = "";
        msg.textContent = "You have changes that are not saved yet.";
        save.disabled = false;
      }
      [url, deadline, cc, tpl, rem].forEach(el => el.addEventListener("input", paint));

      function chips(ta) {
        return h("div", { class: "chips", role: "group", "aria-label": "Insert placeholder" }, L.PLACEHOLDERS.map(p => h("button", {
          class: "chip", type: "button", title: PH[p], onclick: () => {
            const a = ta.selectionStart || 0, b = ta.selectionEnd || 0;
            ta.setRangeText("{" + p + "}", a, b, "end"); ta.focus(); paint();
          } }, CHIP[p])));
      }
      A.guarded(save, async () => {
        err.textContent = "";
        const s = settingsNow();
        if (!L.normaliseSiteUrl(s.site_url)) { err.textContent = "The website address should look like https://yourwebsite.com"; url.focus(); return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s.rsvp_deadline)) { err.textContent = "Please choose a reply-by date."; deadline.focus(); return; }
        if (!/^\d{1,4}$/.test(s.default_country_code)) { err.textContent = "The country code should be numbers only, such as 356."; cc.focus(); return; }
        for (const [ta, label] of [[tpl, "invitation"], [rem, "reminder"]]) {
          const r = L.invitationMessage(ta.value, sample, s);
          if (!ta.value.trim() || ta.value.length > 2000) { err.textContent = "The " + label + " message can't be empty or longer than 2000 letters."; ta.focus(); return; }
          if (!/\{link\}/i.test(ta.value)) { err.textContent = "The " + label + " message needs {link} in it, otherwise guests will not get their personal link."; ta.focus(); return; }
          if (r.unknown.length) { err.textContent = "The " + label + " message has a word in curly brackets we don't recognise: " + r.unknown.join(", ") + ". Check the spelling."; ta.focus(); return; }
        }
        try {
          await A.api.saveSettings({ site_url: L.normaliseSiteUrl(s.site_url), rsvp_deadline: s.rsvp_deadline, default_country_code: s.default_country_code, message_template: tpl.value, reminder_template: rem.value });
          await A.refresh(["settings"]);
          self.dirty = false; msg.textContent = "Saved."; A.toast("Settings saved.");
        } catch (e) { err.textContent = e.message; msg.textContent = "Not saved yet. Your changes are still here, so you can try again."; }
      });

      root.append(
        h("section", { class: "panel stack" }, h("h2", { class: "section-title", text: "Your wedding website" }),
          A.field("Website address", url, "Each guest's personal link is built from this address. You normally never need to change it."),
          A.field("Reply-by date", deadline, "This date is written into your messages (“Please RSVP by …”)."),
          h("p", { class: "callout warn" }, h("strong", { text: "Good to know: " }), "changing the date or address here only changes the messages you copy from this page. It does not change the wedding website itself. If the reply-by date ever moves, the date on the website needs updating separately."),
          A.field("Usual country code for phone numbers", cc, "Added when you type a number without one. Malta is 356. Don't type the +.")),
        h("section", { class: "panel stack" }, h("h2", { class: "section-title", text: "The invitation message" }),
          h("p", { id: "stTplHelp", class: "muted", text: "Words in curly brackets, like {name}, are filled in automatically for each guest. Press a button to add one where your cursor is:" }), chips(tpl), tpl,
          h("div", null, h("h3", { class: "small-title", text: "Preview" }), h("p", { class: "muted small", text: sampleLabel }), prevInvite)),
        h("section", { class: "panel stack" }, h("h2", { class: "section-title", text: "The reminder message" }),
          h("p", { class: "muted", text: "Used by “Copy reminder”. It uses the same personal link the guest already has, so nobody gets a second invitation." }), chips(rem), rem,
          h("div", null, h("h3", { class: "small-title", text: "Preview" }), prevRemind)),
        h("div", { class: "save-bar" }, err, msg, h("div", { class: "btn-row" },
          A.button("Go back to the original wording", { kind: "ghost", onclick: () => { tpl.value = A.DEFAULT_TEMPLATE; rem.value = A.DEFAULT_REMINDER; paint(); } }), save)),
        h("section", { class: "panel stack" }, h("h2", { class: "section-title", text: "Spreadsheets" }),
          h("p", { class: "muted", text: "Downloaded files contain your guests' personal details and invitation links, so please keep them private." }),
          h("div", { class: "btn-row wrap" },
            A.button("Blank guest-list spreadsheet", { icon: "download", onclick: () => A.download("invitations-template.csv", L.CSV_TEMPLATE) }),
            A.button("Download invitations", { icon: "download", onclick: () => A.exportInvitations() }),
            A.button("Download replies", { icon: "download", onclick: () => A.exportRsvps() }),
            A.button("Download notes", { icon: "download", onclick: () => A.exportNotes() })),
          h("p", { class: "muted small" }, "To add many guests at once, use ", h("a", { href: "#invitations", text: "Invitations › Import a guest list" }), ".")),
        h("section", { class: "panel stack" }, h("h2", { class: "section-title", text: "Account" }),
          h("p", null, "Signed in as ", h("strong", { text: (A.state.user && A.state.user.email) || "" }), ". Only people on your approved list can see wedding information."),
          h("div", { class: "btn-row" }, A.button("Sign out", { icon: "logout", onclick: () => A.requestSignOut() }))));
      paint(); this.dirty = false; msg.textContent = "";
      A.state.invitations.length || (prevInvite.dataset.sample = "1");
    }
  };
})();
