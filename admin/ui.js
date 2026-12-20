/* DOM helpers shared by every view. Guest-supplied text is only ever inserted
   with textContent / text nodes, never as HTML. */
(function () {
  "use strict";
  const A = (window.AdminApp = window.AdminApp || {});
  const L = window.AdminLib;

  /* ---------- Element builder ---------- */
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "dataset") Object.assign(el.dataset, v);
        else if (k in el && k !== "list" && k !== "form" && typeof v !== "object") el[k] = v;
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    append(el, children);
    return el;
  }
  function append(el, children) {
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  /* ---------- Icons (24px, stroke) ---------- */
  const ICONS = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
    invitations: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M3 7l9 6 9-6",
    rsvps: "M9 11l3 3 7-7 M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
    messages: "M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    settings: "M4 6h9 M17 6h3 M4 12h3 M11 12h9 M4 18h11 M19 18h1 M13 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M7 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
    copy: "M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
    link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    send: "M22 2L11 13 M22 2l-7 20-4-9-9-4z",
    more: "M5 12h.01 M12 12h.01 M19 12h.01",
    search: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z M21 21l-4.3-4.3",
    refresh: "M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5",
    plus: "M12 5v14 M5 12h14",
    x: "M6 6l12 12 M18 6L6 18",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
    eyeoff: "M3 3l18 18 M10.6 6.2A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.9 M6.6 6.6C3.6 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.4-1.1",
    download: "M12 3v12 M7 10l5 5 5-5 M4 21h16",
    upload: "M12 17V5 M7 10l5-5 5 5 M4 21h16",
    logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9",
    check: "M5 13l4 4L19 7",
    alert: "M12 9v4 M12 17h.01 M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
    edit: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    external: "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"
  };
  function icon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "icon");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", ICONS[name] || "");
    svg.append(p);
    return svg;
  }

  /* ---------- Buttons ---------- */
  function button(label, opts) {
    const o = Object.assign({ kind: "secondary", size: "", icon: "", type: "button" }, opts);
    const b = h("button", { class: ["btn", o.kind, o.size].filter(Boolean).join(" "), type: o.type, onclick: o.onclick, title: o.title, disabled: o.disabled });
    if (o.icon) b.append(icon(o.icon));
    b.append(h("span", { text: label || "" }));
    if (o.aria) b.setAttribute("aria-label", o.aria);
    return b;
  }
  function iconButton(name, label, onclick, opts) {
    const o = opts || {};
    return h("button", { class: "icon-btn" + (o.size ? " " + o.size : ""), type: "button", "aria-label": label, title: o.title || label, onclick, disabled: o.disabled }, icon(name));
  }
  // Prevents double submits: disables while the async handler runs.
  function guarded(btn, fn) {
    btn.addEventListener("click", async e => {
      if (btn.disabled || btn.dataset.busy) return;
      btn.dataset.busy = "1"; btn.disabled = true;
      try { await fn(e); } finally { delete btn.dataset.busy; btn.disabled = false; }
    });
    return btn;
  }

  function badge(text, tone) { return h("span", { class: "badge " + (tone || "") }, text); }
  function statusBadge(status) {
    return badge(L.STATUS_LABEL[status], { accepted: "ok", declined: "muted", awaiting: "warn" }[status]);
  }

  /* ---------- Formatting ---------- */
  const TZ = "Europe/Malta";
  const dtf = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ });
  const df = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
  function fmtDateTime(iso) { const t = Date.parse(iso || ""); return t ? dtf.format(t) : "–"; }
  function fmtDate(iso) { const t = Date.parse(iso || ""); return t ? df.format(t) : "–"; }
  function timeEl(iso) {
    const t = Date.parse(iso || "");
    if (!t) return h("span", { text: "–" });
    return h("time", { datetime: new Date(t).toISOString(), title: dtf.format(t), text: relTime(t) });
  }
  function relTime(t) {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 45) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    if (s < 86400 * 7) return Math.round(s / 86400) + " d ago";
    return df.format(t);
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many || one + "s"); }

  /* ---------- Toasts and live region ---------- */
  function toast(message, opts) {
    const o = Object.assign({ tone: "success", action: null, ms: 5000 }, opts);
    const box = document.getElementById("toasts");
    const t = h("div", { class: "toast " + o.tone, role: o.tone === "error" ? "alert" : "status" },
      icon(o.tone === "error" ? "alert" : "check"), h("span", { text: message }));
    if (o.action) {
      t.append(h("button", { class: "toast-action", type: "button", onclick: () => { o.action.run(); t.remove(); } }, o.action.label));
    }
    t.append(h("button", { class: "toast-x", type: "button", "aria-label": "Dismiss", onclick: () => t.remove() }, icon("x")));
    box.append(t);
    if (o.tone !== "error") setTimeout(() => t.remove(), o.ms);
    while (box.children.length > 4) box.firstChild.remove();
  }
  function announce(text) {
    const live = document.getElementById("sr-live");
    live.textContent = "";
    setTimeout(() => { live.textContent = text; }, 50);
  }

  /* ---------- Clipboard and downloads ---------- */
  async function copyText(text, okMessage) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* fall back */ }
    if (!ok) {
      const ta = h("textarea", { value: text, readonly: true, class: "sr-only" });
      document.body.append(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
    }
    if (ok) toast(okMessage || "Copied");
    else toast("Couldn't copy automatically. Please select the text and copy it yourself.", { tone: "error" });
    return ok;
  }
  function download(filename, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: (mime || "text/csv") + ";charset=utf-8" }));
    const a = h("a", { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  /* ---------- Visible viewport, including the iPhone keyboard ---------- */
  let viewportFrame = 0;
  function updateDialogViewport() {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    root.style.setProperty("--admin-vv-height", (viewport ? viewport.height : window.innerHeight) + "px");
    root.style.setProperty("--admin-vv-top", (viewport ? viewport.offsetTop : 0) + "px");
  }
  function fitDialogViewport() {
    if (viewportFrame) return;
    viewportFrame = requestAnimationFrame(() => {
      viewportFrame = 0;
      updateDialogViewport();
      const input = document.activeElement;
      if (!input || !input.matches("input,select,textarea")) return;
      const body = input.closest("dialog[open] .dlg-body");
      if (!body) return;
      const field = input.getBoundingClientRect(), region = body.getBoundingClientRect();
      if (field.bottom > region.bottom - 12) body.scrollTop += field.bottom - region.bottom + 12;
      else if (field.top < region.top + 12) body.scrollTop -= region.top + 12 - field.top;
    });
  }
  window.addEventListener("resize", fitDialogViewport);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", fitDialogViewport);
    window.visualViewport.addEventListener("scroll", fitDialogViewport);
  }
  document.addEventListener("focusin", fitDialogViewport);
  updateDialogViewport();

  /* ---------- Dialogs ---------- */
  function wireDialog(d) {
    if (d.dataset.wired) return;
    d.dataset.wired = "1";
    let downOnBackdrop = false;
    d.addEventListener("pointerdown", e => { downOnBackdrop = e.target === d; });
    d.addEventListener("click", e => { if (e.target === d && downOnBackdrop && !d.dataset.sticky) d.close(); });
  }
  // Opens a dialog with a title, body nodes and action buttons. Returns the element.
  function openDialog(dlg, opts) {
    wireDialog(dlg);
    const titleId = dlg.getAttribute("aria-labelledby");
    clear(dlg);
    dlg.dataset.sticky = opts.sticky ? "1" : "";
    dlg.className = opts.className || "";
    const head = h("header", { class: "dlg-head" },
      h("h2", { id: titleId, text: opts.title }),
      iconButton("x", "Close", () => dlg.close()));
    const body = h("div", { class: "dlg-body" }, opts.body);
    const parts = [head, body];
    if (opts.actions) parts.push(h("footer", { class: "dlg-actions" }, opts.actions));
    dlg.append(...parts);
    dlg.onclose = opts.onclose || null;
    // Give mobile users the complete form before they choose to open the keyboard.
    const mobile = window.matchMedia("(max-width: 900px)").matches;
    const first = opts.focus ? dlg.querySelector(opts.focus)
      : mobile ? head.querySelector("h2") : dlg.querySelector("input,select,textarea");
    if (first) {
      if (first.tagName === "H2") first.tabIndex = -1;
      first.setAttribute("autofocus", "");
    }
    updateDialogViewport();
    if (!dlg.open) dlg.showModal();
    if (first) first.focus({ preventScroll: true });
    return dlg;
  }
  function closeDialog(dlg) { if (dlg.open) dlg.close(); }

  function confirmDialog(opts) {
    return new Promise(resolve => {
      const dlg = document.getElementById("dlg");
      let result = false;
      const yes = button(opts.confirmLabel || "Confirm", { kind: opts.danger ? "danger" : "primary", onclick: () => { result = true; dlg.close(); } });
      openDialog(dlg, {
        title: opts.title,
        body: [h("p", { text: opts.message }), opts.detail ? h("p", { class: "muted", text: opts.detail }) : null],
        actions: [button("Cancel", { onclick: () => dlg.close() }), yes],
        focus: ".dlg-actions .btn:first-child",
        onclose: () => resolve(result)
      });
    });
  }

  /* ---------- Popup menu (fixed-position so tables never clip it) ---------- */
  let openMenu = null;
  function closeMenu() {
    if (!openMenu) return;
    openMenu.menu.remove();
    openMenu.trigger.setAttribute("aria-expanded", "false");
    const t = openMenu.trigger; openMenu = null; return t;
  }
  function menuButton(label, items) {
    const trigger = h("button", { class: "icon-btn", type: "button", "aria-label": label, title: label, "aria-haspopup": "menu", "aria-expanded": "false" }, icon("more"));
    trigger.addEventListener("click", e => {
      e.stopPropagation();
      if (openMenu && openMenu.trigger === trigger) { closeMenu(); return; }
      closeMenu();
      const menu = h("div", { class: "menu", role: "menu" },
        items.filter(Boolean).map(it => h("button", {
          class: "menu-item" + (it.danger ? " danger" : ""), role: "menuitem", type: "button", disabled: it.disabled, title: it.title,
          onclick: () => { closeMenu(); trigger.focus(); it.run(); }
        }, it.label)));
      document.body.append(menu);
      const r = trigger.getBoundingClientRect();
      const mh = menu.offsetHeight, mw = menu.offsetWidth;
      menu.style.top = Math.max(8, r.bottom + mh + 8 > innerHeight ? r.top - mh - 4 : r.bottom + 4) + "px";
      menu.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw)) + "px";
      trigger.setAttribute("aria-expanded", "true");
      openMenu = { menu, trigger, at: Date.now() };
      const first = menu.querySelector("button:not([disabled])"); if (first) first.focus();
    });
    return trigger;
  }
  document.addEventListener("click", () => closeMenu());
  window.addEventListener("resize", () => closeMenu());
  document.addEventListener("scroll", () => { if (openMenu && Date.now() - openMenu.at > 500) closeMenu(); }, true);
  document.addEventListener("keydown", e => {
    if (!openMenu) return;
    const items = [...openMenu.menu.querySelectorAll("button:not([disabled])")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); closeMenu().focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === "Tab") closeMenu();
  });

  /* ---------- Small layout pieces ---------- */
  function pageHeader(title, subtitle, actions) {
    return h("div", { class: "page-head" },
      h("div", null, h("h1", { id: "pageTitle", tabindex: "-1", text: title }), subtitle ? h("p", { class: "muted", text: subtitle }) : null),
      actions ? h("div", { class: "page-actions" }, actions) : null);
  }
  function select(options, value, props) {
    const el = h("select", props || null, options.map(o => h("option", { value: o.value, text: o.label })));
    el.value = value;
    return el;
  }
  function field(label, input, hint, errorId) {
    return h("label", { class: "field" }, h("span", { text: label }), input,
      hint ? h("small", { class: "hint", text: hint }) : null,
      errorId ? h("p", { class: "field-error", id: errorId, role: "alert" }) : null);
  }
  function emptyState(title, text, action) {
    return h("div", { class: "empty" }, h("strong", { text: title }), text ? h("p", { class: "muted", text }) : null, action);
  }
  function loadingBlock(text) {
    return h("div", { class: "loading-block", role: "status" }, h("div", { class: "spinner", "aria-hidden": "true" }), h("span", { text: text || "Loading…" }));
  }
  function errorBlock(message, retry) {
    return h("div", { class: "error-block", role: "alert" }, icon("alert"),
      h("div", null, h("strong", { text: "Something went wrong" }), h("p", { text: message })),
      retry ? button("Try again", { onclick: retry }) : null);
  }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  Object.assign(A, { h, clear, icon, button, iconButton, guarded, badge, statusBadge, fmtDateTime, fmtDate, timeEl, relTime, plural,
    toast, announce, copyText, download, today, openDialog, closeDialog, confirmDialog, menuButton, closeMenu,
    pageHeader, select, field, emptyState, loadingBlock, errorBlock, debounce });
})();
