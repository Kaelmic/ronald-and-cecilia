/* Auth, data loading, admin writes and Realtime.
   Every permission is enforced by the database (RLS + wedding_admin_* functions);
   nothing here is a security boundary. */
(function () {
  "use strict";
  const A = (window.AdminApp = window.AdminApp || {});
  const L = window.AdminLib;
  const CFG = window.ADMIN_CONFIG;

  const DEFAULT_TEMPLATE =
    "Hi {name}! 💜\nWe’d love you to celebrate our wedding with us.\nYour invitation is for {people}, including you.\n\n{link}\n\nPlease RSVP by {deadline}.\n\nWith love,\n{couple}";
  const DEFAULT_REMINDER =
    "Hi {name}! 💜\nA gentle reminder that we’d love to hear from you about our wedding. Your invitation is for {people}, including you.\n\n{link}\n\nPlease RSVP by {deadline}.\n\nWith love,\n{couple}";
  const DEFAULT_SETTINGS = {
    site_url: CFG.defaultSiteUrl,
    rsvp_deadline: "2027-04-30",
    message_template: DEFAULT_TEMPLATE,
    reminder_template: DEFAULT_REMINDER,
    default_country_code: "356"
  };

  const state = {
    user: null,
    invitations: [], adminById: new Map(), rsvps: [], messages: [],
    saved: {},                       // settings rows exactly as stored
    status: "idle",                  // idle | loading | ready | error
    error: "", loadedAt: 0,
    conn: "offline",                 // live | connecting | reconnecting | offline
    connAt: 0
  };

  /* ---------- Events ---------- */
  const listeners = {};
  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return () => { listeners[name] = listeners[name].filter(f => f !== fn); }; }
  function emit(name, detail) { (listeners[name] || []).slice().forEach(fn => { try { fn(detail); } catch (e) { console.error(e); } }); }

  /* ---------- Client ---------- */
  const client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "wedding-admin-auth" },
    realtime: { params: { eventsPerSecond: 5 } }
  });

  function settings() {
    return Object.assign({}, DEFAULT_SETTINGS, state.saved, { couple: CFG.couple });
  }

  /* ---------- Errors ---------- */
  class AdminError extends Error {
    constructor(message, kind) { super(message); this.kind = kind || "error"; }
  }
  function isAuthError(error, status) {
    if (!error) return false;
    const msg = String(error.message || "");
    return status === 401 || error.code === "PGRST301" || error.code === "PGRST303" || /jwt (expired|invalid)|not authenticated|invalid token/i.test(msg);
  }
  function friendly(error, status) {
    if (!error) return new AdminError("Unknown error");
    if (error.code === "42501" || status === 403) return new AdminError("This account is not allowed to do that.", "denied");
    if (error.code === "P0001") return new AdminError(error.message, "rule");
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(error.message || "")) {
      return new AdminError("We can't reach the internet connection right now. Check your Wi-Fi and try again. What you typed is still here.", "network");
    }
    return new AdminError(error.message || "Request failed", "error");
  }

  let reauthPromise = null;
  function requireReauth() {
    if (!reauthPromise) reauthPromise = new Promise(resolve => { A.showReauth(resolve); }).finally(() => { reauthPromise = null; });
    return reauthPromise;
  }

  // Runs a supabase call; refreshes the token or asks the admin to sign in again if it expired.
  async function run(fn) {
    let res;
    try { res = await fn(); } catch (e) { throw friendly(e); }
    if (res.error && isAuthError(res.error, res.status)) {
      const refreshed = await client.auth.refreshSession().catch(() => ({ error: true }));
      if (refreshed.error) await requireReauth();
      try { res = await fn(); } catch (e) { throw friendly(e); }
      if (res.error && isAuthError(res.error, res.status)) { await requireReauth(); try { res = await fn(); } catch (e) { throw friendly(e); } }
    }
    if (res.error) {
      const err = friendly(res.error, res.status);
      if (err.kind === "denied") emit("denied");
      throw err;
    }
    return res.data;
  }
  const rpc = (name, args) => run(() => client.rpc(name, args));

  /* ---------- Auth ---------- */
  async function signIn(email, password) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      if (/invalid login|invalid credentials/i.test(error.message)) throw new AdminError("That email or password is not right. Please check and try again.", "auth");
      if (error.status === 429 || /rate limit|too many/i.test(error.message)) throw new AdminError("Too many tries. Please wait a minute, then try again.", "auth");
      throw friendly(error, error.status);
    }
    state.user = data.user;
    return data.user;
  }
  async function isAdmin() {
    const { data, error } = await client.rpc("wedding_is_admin");
    if (error) throw friendly(error, error.status);
    return data === true;
  }
  async function signOut() {
    A.explicitSignOut = true;
    stopRealtime();
    await client.auth.signOut({ scope: "local" }).catch(() => {});
    state.user = null; state.status = "idle";
    state.invitations = []; state.rsvps = []; state.messages = []; state.adminById = new Map(); state.saved = {};
    emit("signedout");
  }
  async function currentSession() {
    const { data } = await client.auth.getSession();
    return data.session;
  }

  /* ---------- Loading ---------- */
  const TABLES = {
    invitations: () => run(() => client.from("wedding_invitations").select("*").order("created_at", { ascending: false }).limit(5000)),
    admin: () => run(() => client.from("wedding_invitation_admin").select("*").limit(5000)),
    rsvps: () => run(() => client.from("rsvps").select("*").order("created_at", { ascending: false }).limit(5000)),
    messages: () => run(() => client.from("messages").select("*").order("created_at", { ascending: false }).limit(5000)),
    settings: () => run(() => client.from("wedding_admin_settings").select("key,value").limit(100))
  };
  const seq = {};
  async function fetchPart(part) {
    const mine = (seq[part] = (seq[part] || 0) + 1);
    const rows = await TABLES[part]();
    if (mine !== seq[part]) return false;           // a newer request superseded this one
    if (part === "invitations") state.invitations = rows;
    else if (part === "admin") state.adminById = new Map(rows.map(r => [r.invitation_id, r]));
    else if (part === "rsvps") state.rsvps = rows;
    else if (part === "messages") state.messages = rows;
    else if (part === "settings") state.saved = Object.fromEntries(rows.map(r => [r.key, r.value]));
    return true;
  }
  async function refresh(parts) {
    await Promise.all(parts.map(fetchPart));
    state.loadedAt = Date.now();
    emit("data", { parts });
  }
  async function loadAll() {
    state.status = "loading"; state.error = ""; emit("status");
    try {
      await Promise.all(["invitations", "admin", "rsvps", "messages", "settings"].map(fetchPart));
      state.status = "ready"; state.loadedAt = Date.now();
    } catch (e) {
      state.status = "error"; state.error = e.message;
    }
    emit("status"); emit("data", { parts: ["invitations", "admin", "rsvps", "messages", "settings"] });
  }

  /* ---------- Derived lookups ---------- */
  function rsvpMap() { return L.rsvpByInvitation(state.rsvps); }
  function noteMap() { return L.noteByInvitation(state.messages); }
  // One row per invitation with everything joined; guest data is never matched by name.
  function joined() {
    const rs = rsvpMap(), ns = noteMap();
    return state.invitations.map(inv => {
      const adm = state.adminById.get(inv.id) || {};
      const rsvp = rs.get(inv.id) || null;
      return { inv, rsvp, note: ns.get(inv.id) || null, phone: adm.phone || "", sentAt: adm.sent_at || null,
        firstSentAt: adm.first_sent_at || null, sentChannel: adm.sent_channel || "", status: L.rsvpStatus(rsvp) };
    });
  }
  const invitationById = id => state.invitations.find(i => i.id === id) || null;
  const unlinkedRsvps = () => state.rsvps.filter(r => !r.invitation_id || !invitationById(r.invitation_id));
  const unlinkedMessages = () => state.messages.filter(m => !m.invitation_id || !invitationById(m.invitation_id));

  /* ---------- Admin writes (all server-validated) ---------- */
  const api = {
    createInvitation: (name, allowance, phoneDigits, requestId) => rpc("wedding_admin_create_invitation",
      { p_name: name, p_max_guests: allowance, p_phone: phoneDigits || null, p_request_id: requestId }),
    updateInvitation: (id, name, allowance, phoneDigits, updatePhone) => rpc("wedding_admin_update_invitation",
      { p_id: id, p_name: name, p_max_guests: allowance, p_phone: phoneDigits || null, p_update_phone: !!updatePhone }),
    setActive: (id, active) => rpc("wedding_admin_set_invitation_active", { p_id: id, p_active: active }),
    recordSent: (id, channel, sent) => rpc("wedding_admin_record_sent", { p_id: id, p_channel: channel || null, p_sent: sent }),
    setApproved: (id, approved) => rpc("wedding_admin_set_message_approved", { p_id: id, p_approved: approved }),
    linkRecord: (kind, id, invitationId) => rpc("wedding_admin_link_record", { p_kind: kind, p_record_id: id, p_invitation_id: invitationId }),
    saveSettings: obj => rpc("wedding_admin_save_settings", { p_settings: obj })
  };

  /* ---------- Realtime ---------- */
  let channel = null, everSubscribed = false, watchdog = null, pending = new Set(), flushTimer = null, offlineSince = 0;

  function setConn(conn) {
    if (state.conn === conn) return;
    state.conn = conn; state.connAt = Date.now();
    offlineSince = conn === "live" ? 0 : (offlineSince || Date.now());
    emit("conn");
  }
  function scheduleFlush(tables) {
    tables.forEach(t => pending.add(t));
    clearTimeout(flushTimer);
    flushTimer = setTimeout(async () => {
      const parts = [...pending]; pending = new Set();
      try { await refresh(parts); } catch (e) { emit("refresh-error", e); }
    }, 250);
  }
  function startRealtime() {
    stopRealtime();
    setConn("connecting");
    Promise.resolve(client.realtime.setAuth()).catch(() => {});
    channel = client.channel("admin-live-" + Math.random().toString(36).slice(2, 8))
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, payload => {
        scheduleFlush(["messages"]);
        emit("live-message", payload);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "rsvps" }, payload => {
        scheduleFlush(["rsvps"]);
        emit("live-rsvp", payload);
      })
      .subscribe((status, err) => {
        if (status === "SUBSCRIBED") {
          setConn("live");
          // Anything that changed while we were away is fetched again.
          if (everSubscribed) refresh(["messages", "rsvps"]).catch(e => emit("refresh-error", e));
          everSubscribed = true;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConn("reconnecting"); if (err) console.warn("Realtime:", err.message || err);
        } else if (status === "CLOSED") {
          setConn(channel ? "reconnecting" : "offline");
        }
      });
    clearInterval(watchdog);
    // If we have been disconnected for a while, rebuild the channel from scratch.
    watchdog = setInterval(() => {
      if (state.conn !== "live" && offlineSince && Date.now() - offlineSince > 20000) { offlineSince = Date.now(); everSubscribed = true; startRealtime(); }
    }, 10000);
  }
  function stopRealtime() {
    clearInterval(watchdog); watchdog = null;
    if (channel) { const c = channel; channel = null; client.removeChannel(c).catch(() => {}); }
    setConn("offline"); everSubscribed = false; offlineSince = 0;
  }
  // Coming back to the tab or the network: make sure we are subscribed and current.
  async function resync() {
    if (state.status !== "ready" || !state.user) return;
    try { await refresh(["messages", "rsvps"]); } catch (e) { emit("refresh-error", e); }
    if (state.conn !== "live") startRealtime();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) resync(); });
  window.addEventListener("online", resync);
  window.addEventListener("offline", () => { if (state.conn === "live") setConn("reconnecting"); });

  client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && !A.explicitSignOut && state.user) emit("session-lost");
    if (event === "TOKEN_REFRESHED" && session) client.realtime.setAuth(session.access_token);
  });

  Object.assign(A, { state, client, settings, DEFAULT_SETTINGS, DEFAULT_TEMPLATE, DEFAULT_REMINDER, on, emit, run, rpc, api, AdminError,
    signIn, isAdmin, signOut, currentSession, loadAll, refresh, joined, rsvpMap, noteMap, invitationById, unlinkedRsvps, unlinkedMessages,
    startRealtime, stopRealtime, resync, config: CFG });
})();
