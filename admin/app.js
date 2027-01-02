(function () {
  "use strict";
  const A = window.AdminApp, h = A.h;
  const $ = id => document.getElementById(id);
  const ROUTES = [
    { id: "overview", label: "Overview", icon: "overview" },
    { id: "invitations", label: "Invitations", icon: "invitations" },
    { id: "rsvps", label: "Replies", icon: "rsvps" },
    { id: "messages", label: "Messages", icon: "messages" },
    { id: "settings", label: "Settings", icon: "settings" }
  ];
  let current = null;

  function show(which) {
    if (which !== "app") closeMobileNav();
    ["boot", "signin", "denied", "app"].forEach(id => { $(id).hidden = id !== which; });
  }

  /* ---------- Navigation ---------- */
  function buildNav() {
    const nav = $("nav"); A.clear(nav);
    ROUTES.forEach(r => nav.append(h("a", { href: "#" + r.id, class: "nav-link", dataset: { route: r.id } }, A.icon(r.icon), h("span", { text: r.label }))));
    const out = $("navSignOut"); A.clear(out); out.append(A.icon("logout"), h("span", { text: "Sign out" }));
  }
  const mobileLayout = window.matchMedia("(max-width: 900px)");
  function closeMobileNav() {
    A.closeDialog($("mobileNav"));
    $("navToggle").setAttribute("aria-expanded", "false");
  }
  function openMobileNav() {
    if (!mobileLayout.matches || $("app").hidden) return;
    A.closeMenu();
    const links = h("nav", { "aria-label": "Sections" }, ROUTES.map(r =>
      h("a", { href: "#" + r.id, class: "nav-link", dataset: { route: r.id },
        "aria-current": current === r.id ? "page" : null, onclick: closeMobileNav },
        A.icon(r.icon), h("span", { text: r.label }))));
    const foot = h("div", { class: "mobile-nav-foot" },
      h("p", { class: "who", text: (A.state.user && A.state.user.email) || "" }),
      A.button("Sign out", { kind: "sidebar-btn", icon: "logout", onclick: () => { closeMobileNav(); A.requestSignOut(); } }));
    $("navToggle").setAttribute("aria-expanded", "true");
    A.openDialog($("mobileNav"), {
      title: "Wedding admin", className: "nav-drawer", body: [links, foot],
      focus: ".nav-link[aria-current=page]", onclose: closeMobileNavState
    });
  }
  function closeMobileNavState() {
    $("navToggle").setAttribute("aria-expanded", "false");
  }
  $("navToggle").addEventListener("click", openMobileNav);
  mobileLayout.addEventListener("change", () => { if (!mobileLayout.matches) closeMobileNav(); });

  function route() {
    closeMobileNav();
    const id = (location.hash || "#overview").slice(1);
    const r = ROUTES.find(x => x.id === id) || ROUTES[0];
    if (current && A.views[current] && A.views[current].unmount) A.views[current].unmount();
    current = r.id;
    $("mobileSection").textContent = r.label;
    document.querySelectorAll(".nav-link").forEach(a => { if (a.dataset.route === r.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.title = r.label + " · Wedding admin";
    A.closeMenu();
    const v = $("view"); A.clear(v);
    A.views[r.id].mount(v);
    const t = document.getElementById("pageTitle"); if (t) t.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", () => { if (!$("app").hidden) route(); });

  /* ---------- Banner (problems the admin should know about) ---------- */
  function banner(message, retry) {
    const b = $("banner"); A.clear(b);
    if (!message) { b.hidden = true; return; }
    b.hidden = false; b.append(A.icon("alert"), h("span", { text: message }));
    if (retry) b.append(A.button("Try again", { size: "sm", onclick: retry }));
  }
  A.on("refresh-error", e => banner("We couldn't check for the latest information just now. " + e.message, () => A.resync().then(() => banner(""))));
  A.on("status", () => { if (A.state.status === "error" && A.state.loadedAt) banner(A.state.error, () => A.loadAll()); });
  A.on("data", () => { if (A.state.status === "ready") banner(""); const v = A.views[current]; if (v && v.update && !$("app").hidden) v.update(); });
  A.on("status", () => { const v = A.views[current]; if (v && v.update && !$("app").hidden) v.update(); });
  A.on("denied", () => { if (!$("app").hidden) enterDenied(); });

  /* ---------- Sign in ---------- */
  async function enter() {
    try {
      const ok = await A.isAdmin();
      if (!ok) return enterDenied();
    } catch (e) { return showSignIn(e.message); }
    buildNav(); show("app"); route();
    A.loadAll().then(() => { if (A.state.status === "ready") A.startRealtime(); });
  }
  function enterDenied() {
    A.stopRealtime();
    $("deniedEmail").textContent = (A.state.user && A.state.user.email) || "this account";
    show("denied");
  }
  function showSignIn(notice) {
    $("signinNotice").hidden = !notice; $("signinNotice").textContent = notice || "";
    $("signinError").textContent = ""; $("siPassword").value = "";
    show("signin"); $("siEmail").focus();
  }
  $("signinForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("siEmail").value.trim(), pw = $("siPassword").value, btn = $("siSubmit");
    $("signinError").textContent = "";
    if (!email || !pw) { $("signinError").textContent = "Please type your email and password."; return; }
    $("siPassword").value = "";
    btn.disabled = true; btn.textContent = "Signing in…";
    try { A.explicitSignOut = false; await A.signIn(email, pw); await enter(); }
    catch (err) { $("signinError").textContent = err.message; }
    finally { btn.disabled = false; btn.textContent = "Sign in"; }
  });

  /* ---------- Signing out and expired sessions ---------- */
  A.requestSignOut = async () => { await A.signOut(); };
  $("navSignOut").addEventListener("click", () => A.requestSignOut());
  $("deniedSignOut").addEventListener("click", () => A.requestSignOut());
  A.on("signedout", () => { showSignIn("You have been signed out."); $("siEmail").value = ""; });

  let reauthResolve = null;
  A.showReauth = function (resolve) {
    reauthResolve = resolve;
    const d = $("reauth");
    $("raEmail").value = (A.state.user && A.state.user.email) || "";
    $("raPassword").value = ""; $("reauthError").textContent = "";
    if (!d.open) d.showModal();
    ($("raEmail").value ? $("raPassword") : $("raEmail")).focus();
  };
  $("reauth").addEventListener("cancel", e => e.preventDefault());     // must sign in again to continue
  $("reauthForm").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("raSubmit"); btn.disabled = true;
    try {
      const pw = $("raPassword").value;
      $("raPassword").value = "";
      const user = await A.signIn($("raEmail").value.trim(), pw);
      if (!(await A.isAdmin())) { $("reauth").close(); reauthResolve && reauthResolve(); return enterDenied(); }
      $("reauth").close(); A.state.user = user;
      if (reauthResolve) { reauthResolve(); reauthResolve = null; }
      A.resync();
      A.toast("Welcome back. Nothing was lost.");
    } catch (err) { $("reauthError").textContent = err.message; }
    finally { btn.disabled = false; }
  });
  A.on("session-lost", () => { if (!$("app").hidden && !$("reauth").open) A.showReauth(() => {}); });

  /* ---------- Start ---------- */
  (async function boot() {
    try {
      const session = await A.currentSession();
      if (!session) return showSignIn();
      A.state.user = session.user;
      await enter();
    } catch (e) { showSignIn(); }
  })();
})();
