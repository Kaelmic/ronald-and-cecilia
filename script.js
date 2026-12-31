(() => {
    "use strict";

    /* ================= EDIT THIS ================= */
    const CONFIG = {
    couple: { a: "Ronald", b: "Cecilia" },

    eventStart: "2027-06-12T18:00:00+02:00",   // ceremony start, with the Malta summer offset
    eventEnd: "2027-06-12T23:00:00+02:00",
    locale: "en-GB",
    timeZone: "Europe/Malta",
    venue: { name: "Verdi St. George’s Bay Marina", address: "Ceremony and reception at the same venue", mapUrl: "" }, // paste a Google Maps link to show the button
    dressCode: "Come as you feel comfortable. There is no specific colour requirement for guests.",
    rsvpBy: "2027-04-30",
    schedule: [
        { time: "18:00", title: "Wedding ceremony" },
        { time: "After the ceremony", title: "Wedding reception" },
        { time: "23:00", title: "Celebration ends" }
    ],
    story: [
        { caption: "TO ALWAYS BE YOUR HOME", text: "Wherever life takes us, may we always find comfort in each other, strength in one another, and a place to call home.", photos: ["images/2.webp", "images/3.webp"] },
        { caption: "TO CHOOSE YOU, EVERY DAY", text: "Through the exciting days, the quiet moments and everything in between, may we continue to choose kindness, patience, laughter and love.", photos: ["images/4.webp", "images/5.jpg"] },
        { caption: "TO THE PEOPLE WE HOLD DEAR", text: "Every beautiful love story is made even more special by the people who surround it. Thank you for being part of our journey and for sharing in the memories that brought us here.", photos: ["images/6.webp", "images/7.webp"] }
    ],
    // From Supabase: Project Settings > API. Leave both empty to run in preview mode.
    supabase: { url: "https://pczeqibqrfxqkuryaktu.supabase.co", anonKey: "sb_publishable_aBNdGDoh_HOefo_mNW6v_g_mrBiLggV" }
    };
    /* ============================================= */

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    /* ---------- Text from config ---------- */
    const L = CONFIG.locale, TZ = CONFIG.timeZone;
    const start = new Date(CONFIG.eventStart), end = new Date(CONFIG.eventEnd);
    const fmt = (o) => new Intl.DateTimeFormat(L, Object.assign({ timeZone: TZ }, o));
    const parts = fmt({ day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(start);
    const pv = (t) => (parts.find((p) => p.type === t) || {}).value || "";
    const names = CONFIG.couple.a + " & " + CONFIG.couple.b;
    const bind = {
    a: CONFIG.couple.a,
    b: CONFIG.couple.b,
    names: names,
    initials: CONFIG.couple.a.charAt(0) + " & " + CONFIG.couple.b.charAt(0),
    dateShort: pv("day") + " · " + pv("month") + " · " + pv("year"),
    dateLong: fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(start),
    monthYear: fmt({ month: "long", year: "numeric" }).format(start),
    time: fmt({ hour: "numeric", minute: "2-digit", hour12: true }).format(start),
    venueName: CONFIG.venue.name,
    venueAddress: CONFIG.venue.address,
    dress: CONFIG.dressCode,
    rsvpBy: fmt({ day: "numeric", month: "long", year: "numeric" }).format(new Date(CONFIG.rsvpBy + "T12:00:00Z"))
    };
    $$("[data-bind]").forEach((n) => { n.textContent = bind[n.dataset.bind] || ""; });
    $("#devMono").textContent = bind.initials;
    $("#introNames").textContent = names;
    $("#shell").inert = true;
    document.title = names + " Wedding Album";

    // Each row starts at the given JPG number. Empty captions leave a plain border.
    const printGroups = [
        ["friendsPrints", 8, ["With love", "Always"]],
        ["dayPrint", 10, ["Our June wedding"]],
        ["albumPrints", 11, ["You & me", "", "My favourite smile", "", "Us, as we are"]],
        ["album2Prints", 16, ["Side by side", "", "My person", "Every day", ""]],
        ["memoriesPrints", 21, ["The little things", "Just because", "", "", "Better together"]],
        ["memories2Prints", 26, ["Today", "Tomorrow", "Always", "Forever"]],
        ["lastPrints", 31, ["You", "Us", "Me"]]
    ];
    const viewer = $("#viewer"), fullPhoto = $("img",viewer);
    let currentPrint = 0;
    const collection = [];
    function registerPrint(button, src, caption) {
        const image = $("img",button);
        button.dataset.photo = src;
        button.setAttribute("aria-label", "Enlarge " + image.alt);
        image.addEventListener("error", () => {
            button.hidden = true;
            if (button.parentElement.matches(".polaroid")) button.parentElement.hidden = true;
            if (button.matches(".timer-photo")) button.closest(".scroll").classList.remove("with-portrait");
        });
        collection.push({button,src,caption});
        button.addEventListener("click", () => {
            showPrint(collection.findIndex(item => item.button === button));
            viewer.showModal();
        });
    }
    function showPrint(index) {
        currentPrint = (index + collection.length) % collection.length;
        const item = collection[currentPrint];
        fullPhoto.alt = $("img",item.button).alt;
        fullPhoto.src = item.src;
        $(".viewer-nav span", viewer).textContent = [item.caption, (currentPrint+1)+" / "+collection.length].filter(Boolean).join(" · ");
    }
    function stepPrint(direction) {
        let i = currentPrint;
        do {
            i = (i + direction + collection.length) % collection.length;
        } while (collection[i].button.hidden && i !== currentPrint);
        showPrint(i);
    }
    $(".dismiss",viewer).onclick = () => viewer.close();
    $(".viewer-nav button:first-child",viewer).onclick = () => stepPrint(-1);
    $(".viewer-nav button:last-child",viewer).onclick = () => stepPrint(1);
    viewer.addEventListener("click",e => { if(e.target === viewer) viewer.close(); });
    viewer.addEventListener("keydown",e => {
        if (["ArrowLeft","ArrowRight"].includes(e.key)) {
            e.preventDefault();
            stepPrint(e.key === "ArrowRight" ? 1 : -1);
        }
    });
    let startTouch;
    viewer.addEventListener("touchstart",e => {
        startTouch = e.touches.length === 1 ? e.touches[0] : null;
    },{passive:true});
    viewer.addEventListener("touchend",e => {
        if (!startTouch || window.visualViewport?.scale > 1) return;
        const dx = e.changedTouches[0].clientX - startTouch.clientX;
        const dy = e.changedTouches[0].clientY - startTouch.clientY;
        if (Math.abs(dx) > Math.max(45, Math.abs(dy)*1.3)) stepPrint(dx < 0 ? 1 : -1);
        startTouch = null;
    },{passive:true});
    fullPhoto.onerror = () => {
        $(".viewer-nav span",viewer).textContent = "Photo unavailable";
    };
    function addPrint(button, number, caption) {
        const image = new Image();
        image.decoding = "async";
        image.alt = names + " · photograph " + number;
        button.append(image);
        if (caption) button.append(el("span","hand",caption));
        const extension = number <= 7 ? ".webp" : ".jpg";

        registerPrint(button, "images/" + number + extension, caption);
    }
    // Only fetch the new JPGs as their spread opens.
    function loadPrints(name) {
        const face = faces.find(f => f.dataset.name === name);
        $$("[data-photo]",face).forEach(button => {
            const image = $("img",button);
            if (!image.hasAttribute("src")) image.src = button.dataset.photo;
        });
    }
    const CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
    function photo(src, alt) {
    if (src) { const i = new Image(); i.src = src; i.alt = alt; i.decoding = "async"; i.className = "ph-img"; return i; }
    const d = el("div", "ph"); d.setAttribute("role", "img"); d.setAttribute("aria-label", "Photo placeholder");
    d.innerHTML = CAM + "<span>Your photo here</span>";
    return d;
    }
    CONFIG.story.forEach((m, mi) => {
    const wrap = el("div", "moment");
    // Each story moment keeps its caption and description, with two taped prints.
    const prints = el("div", "moment-photos");
    (m.photos || [m.photo]).forEach((src, index) => {
        const fig = el("figure", "polaroid");
        const tap = el("button","photo-tap");
        tap.type = "button";
        tap.append(photo(src, m.caption + " — photo " + (index + 1)));
        registerPrint(tap, src, m.caption);
        fig.append(el("span", "tape"), tap, el("figcaption", "hand", m.caption));
        prints.append(fig);
    });
    wrap.append(prints, el("p", "moment-text", m.text));
    $(mi < Math.ceil(CONFIG.story.length / 2) ? "#moments" : "#moments2").append(wrap);
    });
    for (const [id, first, captions] of printGroups) {
        captions.forEach((caption,i) => {
            const button = el("button","photo-tap print");
            button.type = "button";
            $("#" + id).append(button);
            addPrint(button,first+i,caption);
        });
    }
    const portrait = $(".timer-photo");
    portrait.closest(".scroll").classList.add("with-portrait");
    addPrint(portrait,1,"");
    collection.sort((a,b) => a.src.localeCompare(b.src,"en",{numeric:true}));

    CONFIG.schedule.forEach((s) => {
    const li = el("li"); li.append(el("span", "t", s.time), el("span", "w", s.title));
    $("#schedule").append(li);
    });
    // Map page: paste a Google Maps link into venue.mapUrl, or leave it empty to search for the venue by name.
    const mapQuery = CONFIG.venue.mapQuery || (CONFIG.venue.name + ", Malta");
    $("#mapLink").href = CONFIG.venue.mapUrl || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(mapQuery);
    $("#dirLink").href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(mapQuery);
    const wazeLink = $("#wazeLink");

    if (wazeLink) {
        wazeLink.href =
            "https://waze.com/ul?q=" +
            encodeURIComponent(mapQuery) +
            "&navigate=yes";
    }

    let mapLoaded = false;
    const loadMap = () => { if (mapLoaded) return; mapLoaded = true; $("#mapEmbed").src = "https://www.google.com/maps?q=" + encodeURIComponent(mapQuery) + "&output=embed"; };
    (function cal() {
    const z = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
    const q = new URLSearchParams({
        action: "TEMPLATE", text: names + " wedding", dates: z(start) + "/" + z(end),
        location: CONFIG.venue.name + ", " + CONFIG.venue.address, details: "We can't wait to celebrate with you."
    });
    $("#calLink").href = "https://calendar.google.com/calendar/render?" + q.toString();
    })();

    /* ---------- Local fallback storage (preview mode) ---------- */
    const mem = {};
    const store = {
    get(k) { try { const v = localStorage.getItem(k); if (v) return JSON.parse(v); } catch (e) { } return mem[k] || []; },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
    };

    /* ---------- Supabase over REST (no library needed) ---------- */
    const cfg = CONFIG.supabase;
    const sb = {
    get ready() { return !!(cfg.url && cfg.anonKey); },
    url(t) { return cfg.url.replace(/\/+$/, "") + "/rest/v1/" + t; },
    headers(extra) {
        const h = Object.assign({ apikey: cfg.anonKey }, extra);
        if (cfg.anonKey.indexOf("eyJ") === 0) h.Authorization = "Bearer " + cfg.anonKey; // legacy JWT anon key
        return h;
    },
    async insert(table, row) {
        const r = await fetch(this.url(table), { method: "POST", headers: this.headers({ "Content-Type": "application/json", Prefer: "return=minimal" }), body: JSON.stringify(row) });
        if (!r.ok) throw new Error("Insert into " + table + " failed: " + r.status + " " + (await r.text()));
    },
    async select(table, query) {
        const r = await fetch(this.url(table) + "?" + query, { headers: this.headers({ Accept: "application/json" }) });
        if (!r.ok) throw new Error("Read from " + table + " failed: " + r.status + " " + (await r.text()));
        return r.json();
    }
    };
    if (!sb.ready) $("#mode").hidden = false;

    /* ---------- Toast ---------- */
    let toastTimer;
    function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
    }

    /* ---------- The album: sheets that really fold over the spine ----------
       Every sheet is turned frame by frame (rotateY about the spine) so that light and shadow follow its angle.
       It is always a two-page spread. On a phone each page is as wide as the screen, so the viewport is a
       camera that glides across the spread and follows whichever sheet is turning. */
    const book = $("#book"), viewport = $("#bookViewport");
    const faces = $$(".leaf", book).map(l => {
    const face = l.querySelector(".front");
    face.dataset.name = l.dataset.name;
    face.dataset.title = l.dataset.title;
    face.setAttribute("aria-label", l.dataset.title);
    face.setAttribute("role", "region");
    return face;
    });
    const mkShade = () => { const s = el("span", "shade"); s.setAttribute("aria-hidden", "true"); return s; };
    faces.forEach(f => f.append(mkShade()));
    // Controls travel with the actual paper, rather than a separate footer.
    faces.forEach((face, index) => {
      if(index === 0)return;
      const number=el("span","page-folio",String(index));
      number.setAttribute("aria-label","Page " + index);
      face.querySelector(".scroll").append(number);
      [-1,1].forEach(direction=>{
        const button=el("button","page-arrow " + (direction<0?"page-arrow-back":"page-arrow-next"));
        button.type="button";
        button.setAttribute("aria-label",direction<0?"Previous page":"Next page");
        button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(direction<0?'m14 6-6 6 6 6':'m10 6 6 6-6 6')+'"/></svg>';
        button.addEventListener("click",()=>swipe(direction));
        face.append(button);
      });
    });
    // Each sheet's back becomes the left page once that sheet has turned.
    const leaves = [];
    for (let i = 0; i < faces.length; i += 2) {
    const sheet = el("section", "leaf"), front = faces[i], back = faces[i + 1];
    front.classList.remove("back"); front.classList.add("front"); sheet.append(front);
    if (back) { back.classList.remove("front"); back.classList.add("back"); sheet.append(back); }
    else {
        const blank = el("div", "face back page blank");
        blank.setAttribute("aria-hidden", "true"); blank.inert = true; blank.append(mkShade()); sheet.append(blank);
    }
    leaves.push(sheet);
    }
    const castR = el("div", "cast cast-r"), castL = el("div", "cast cast-l");
    book.replaceChildren(...leaves, castL, castR);
    const N = leaves.length;
    leaves.forEach(l => { l._t = 0; });
    const pageNames = ["cover","story","day","album","memories","countdown","messages"];
    const pageTitles = ["Cover","Our promises","The day & the map","A little more of us","Little joys","Countdown & RSVP","Messages & thank you"];
    const aliases = Object.fromEntries(faces.map((face,i) => [face.dataset.name, Math.ceil(i/2)]));
    const prevBtn = $("#prevBtn"), nextBtn = $("#nextBtn"), dots = $("#dots");
    const cueBack = $("#cueBack"), cueNext = $("#cueNext");
    const reduced = matchMedia("(prefers-reduced-motion:reduce)");
    const small = () => matchMedia("(max-width:760px)").matches;
    const FLIP_MS = 2600, STAGGER_MS = 350; // Main page-turn duration, in milliseconds.
    let cur = 0, viewedSide = "left", raf = 0, camQ = [], gesture = null, suppressUntil = 0, mx = 0, cx = 0;
    const running = new Map();   // sheet index -> running turn
    pageTitles.forEach((t, i) => {
    const b = el("button", "dot"); b.type = "button";
    b.setAttribute("aria-label", "Go to " + t); b.title = t;
    b.addEventListener("click", () => setPage(i, { focus: false })); dots.append(b);
    });

    /* --- Camera: how far the viewport is scrolled across the spread (phones only; 0 on wide screens) --- */
    function measure() {
    mx = Math.max(0, book.offsetLeft + book.offsetWidth - viewport.clientWidth);                          // right page in view
    cx = Math.min(mx, Math.max(0, book.offsetLeft + book.offsetWidth / 2 - viewport.clientWidth / 2));    // closed cover centred
    }
    const xFor = (idx, side) => idx === 0 ? cx : side === "right" ? mx : 0;
    const clamp01 = x => Math.min(1, Math.max(0, x));
    const easeInOut = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const easeOut = u => 1 - Math.pow(1 - u, 3);
    const smooth = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
    // While a sheet turns, the camera trails it: the page first lifts under the finger, then the view follows it over the spine.
    const camFor = (i, p) => (i === 0 ? cx : mx) * (1 - smooth((p - .25) / .75));
    function camTo(x, delay, dur) {
    if (mx <= 0) return;
    if (reduced.matches || dur <= 0) { camQ = []; viewport.scrollLeft = x; return; }
    camQ.push({ from: null, to: x, t0: performance.now() + delay, dur }); kick();
    }
    function showSide(side, instant) {
    viewedSide = side;
    if (cur > 0) camTo(xFor(cur, side), 0, instant ? 0 : 900);
    updateSideLabel();
    }
    function updateSideLabel() {
    cueBack.disabled = cur === 0;
    $$(".page-arrow-back",book).forEach(b=>b.disabled=cur===0);
    $$(".page-arrow-next",book).forEach(b=>b.disabled=cur===N-1 && (mx<=8 || viewedSide==="right"));
    cueNext.disabled = cur === N - 1 && (mx <= 8 || viewedSide === "right");
    $("#mobileSides").textContent = cur === 0 ? "Swipe left to open the album" :
        (viewedSide === "left" ? "Left page · swipe left to view the right page" : "Right page · swipe left to turn the page") + "; swipe right to go back.";
    }

    /* --- Painting one frame --- */
    // p is how far a sheet has turned: 0 = flat on the right, 1 = flat on the left (180 degrees).
    function setP(i, p) {
    const lf = leaves[i]; p = clamp01(p); lf._t = p;
    const flying = p > 0 && p < 1;
    const front=lf.querySelector(".front"),back=lf.querySelector(".back");
    if(front)front.style.visibility=p<.5?"visible":"hidden";
    if(back)back.style.visibility=p>=.5?"visible":"hidden";
    lf.classList.toggle("rest-left",p===1);
    lf.classList.toggle("rest-right",p===0);
    lf.style.transform = p === 0 ? "" : "rotateY(" + (-180 * p).toFixed(2) + "deg)";
    lf.style.setProperty("--sh", (Math.sin(p * Math.PI) * .5).toFixed(3));
    // A lifted sheet rides above both piles: the right pile while it rises, the left one while it lands.
    lf.style.zIndex = String(flying ? (p < .5 ? 100 + N - i : 100 + i) : p === 1 ? i + 1 : N - i);
    lf.style.willChange = flying ? "transform" : "";
    }
    function paintBook() {
    const t0 = leaves[0]._t;
    book.style.setProperty("--t0", t0.toFixed(4));
    book.style.setProperty("--open", Math.max(0, -Math.cos(t0 * Math.PI)).toFixed(4));
    let r = 0, rw = 0, l = 0, lw = 0, flyers = 0, fi = -1;
    leaves.forEach((lf, i) => {
        const p = lf._t; if (p <= 0 || p >= 1) return;
        flyers++; fi = i;
        const s = Math.sin(p * Math.PI), c = Math.cos(p * Math.PI), a = s * .42;
        if (c >= 0) { if (a > r) { r = a; rw = Math.min(1, c + .1); } }
        else if (a > l) { l = a; lw = Math.min(1, -c); }
    });
    castR.style.opacity = r.toFixed(3); castR.style.transform = "scaleX(" + rw.toFixed(3) + ")";
    castL.style.opacity = l.toFixed(3); castL.style.transform = "scaleX(" + lw.toFixed(3) + ")";
    if (mx > 0 && !camQ.length && !(gesture && gesture.pan)) {
        if (flyers === 1) viewport.scrollLeft = camFor(fi, leaves[fi]._t);
        else if (flyers === 0 && !running.size) viewport.scrollLeft = xFor(cur, viewedSide);   // settle once everything has landed
    }
    }
    function snap() {
    running.clear(); camQ = [];
    leaves.forEach((lf, i) => setP(i, i < cur ? 1 : 0));
    paintBook();
    requestAnimationFrame(() => { measure(); paintBook(); });
    }

    /* --- Animating sheets and the camera --- */
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    function frame(now) {
    raf = 0;
    running.forEach((j, i) => {
        if (now < j.t0) return;
        const u = clamp01((now - j.t0) / j.dur);
        setP(i, j.from + (j.to - j.from) * j.ease(u));
        if (u >= 1) running.delete(i);
    });
    if (camQ.length) camQ = camQ.filter(c => {
        if (now < c.t0) return true;
        if (c.from == null) c.from = viewport.scrollLeft;
        const u = clamp01((now - c.t0) / c.dur);
        viewport.scrollLeft = c.from + (c.to - c.from) * easeInOut(u);
        return u < 1;
    });
    paintBook();
    if (running.size || camQ.length) raf = requestAnimationFrame(frame);
    }
    function flip(i, to, o = {}) {
    const from = leaves[i]._t;
    if (from === to) { running.delete(i); return; }
    running.set(i, { from, to, t0: performance.now() + (o.delay || 0), dur: Math.max(260, FLIP_MS * Math.abs(to - from)), ease: o.ease || easeInOut });
    kick();
    }

    /* --- Where we are --- */
    function visibleIds() {
    const ids = faces.map(f => f.dataset.name);
    return cur === 0 ? [ids[0]] : [ids[2 * cur - 1], ids[2 * cur]];
    }
    function syncUI(dir, opts) {
    const active = document.activeElement, wasInside = !!(active && book.contains(active));
    const vis = visibleIds();
    faces.forEach(f => { const v = vis.includes(f.dataset.name); f.inert = !v; f.setAttribute("aria-hidden", String(!v)); });
    prevBtn.disabled = cur === 0; nextBtn.disabled = cur === N - 1;
    $$(".dot", dots).forEach((d, i) => d.setAttribute("aria-current", String(i === cur)));
    $("#pageLabel").textContent = cur === 0 ? "The album cover" : "Spread " + cur + " of " + (N - 1) + " · " + pageTitles[cur];
    $("#mobileSides").hidden = false;
    $("#spreadHint").textContent = cur === 0 ? "Open the cover to discover the pages inside." : small() ? "Swipe left to read on. Swipe right to go back." : "Swipe or drag left to turn forward; right to turn back.";
    updateSideLabel();
    if (window.WeddingIntro && window.WeddingIntro.tapToOpen) window.WeddingIntro.tapToOpen(cur === 0);   // back on the cover: it waits for a tap
    vis.forEach(loadPrints);
    if (vis.includes("map")) loadMap();
    if (vis.includes("messages") && !messagesLoaded) loadMessages();
    if (opts.focus !== false && wasInside) requestAnimationFrame(() => {
        const f = faces.find(x => x.dataset.name === (dir > 0 ? vis[0] : vis[vis.length - 1]));
        const h = f && f.querySelector("h1,h2"); if (h) h.focus({ preventScroll: true });
    });
    if (!opts.instant && opts.hash !== false) { try { history.replaceState(null, "", "#" + pageNames[cur]); } catch (e) { } }
    }
    function setPage(next, opts = {}) {
    if(!opts.instant && (running.size || camQ.length))return;
    next = Math.max(0, Math.min(N - 1, next));
    if (next === cur && !opts.force) return;
    measure();
    const old = cur, forward = next > old;
    const side = next === 0 ? "left" : (opts.side || (forward ? "left" : "right"));   // after turning on, read the page just revealed
    cur = next; camQ = [];
    if (opts.instant || reduced.matches) { viewedSide = side; snap(); }
    else {
        const multi = Math.abs(next - old) > 1, src = forward ? "right" : "left";
        let wait = 0;
        // On a phone, first frame the sheet that is about to be lifted.
        if (!multi && old > 0 && mx > 0 && viewedSide !== src) { camTo(src === "right" ? mx : 0, 0, 850); wait = 900; }
        const todo = [];
        leaves.forEach((lf, i) => {
        const to = i < cur ? 1 : 0, job = running.get(i);
        if ((job ? job.to : lf._t) !== to) todo.push([i, to]);
        });
        if (next < old) todo.reverse();       // going back, the nearest sheet lands first
        // Jumping several pages riffles through them instead of teleporting.
        todo.forEach(([i, to], k) => flip(i, to, { delay: wait + Math.min(k, 5) * STAGGER_MS }));
        if (multi) camTo(xFor(next, side), 0, FLIP_MS + Math.min(todo.length - 1, 5) * STAGGER_MS);
        viewedSide = side;
    }
    syncUI(forward ? 1 : -1, opts);
    }

    prevBtn.addEventListener("click", () => setPage(cur - 1));
    nextBtn.addEventListener("click", () => setPage(cur + 1));
    // One reading step: on a phone that is the left page, then the right page, then the next sheet.
    function swipe(direction) {
    if(running.size || camQ.length)return;
    if (cur > 0 && mx > 8 && ((direction > 0 && viewedSide === "left") || (direction < 0 && viewedSide === "right"))) showSide(direction > 0 ? "right" : "left", false);
    else setPage(cur + direction, { focus: false });
    }
    cueBack.addEventListener("click", () => swipe(-1));
    cueNext.addEventListener("click", () => swipe(1));
    document.addEventListener("click", e => {
    if (performance.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); }   // the end of a drag is not a tap
    }, true);
    document.addEventListener("click", e => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    const v = b.dataset.go;
    if (v === "rsvp") {
        setPage(aliases.rsvp, { side:"right", instant:true, focus:false });
        $(".face[data-name=rsvp] h2").focus({preventScroll:true});
        return;
    }
    setPage(v === "next" ? cur + 1 : v === "prev" ? cur - 1 : parseInt(v, 10));
    });
    document.addEventListener("keydown", e => {
    if (viewer.open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,select,[contenteditable]")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); setPage(cur + 1, { focus: false }); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setPage(cur - 1, { focus: false }); }
    });

    /* --- Dragging: the sheet follows a finger or mouse, then settles by distance or flick.
           On a phone, swiping toward the page you are not looking at pans the view across the spread instead. --- */
    // Explicit vertical scrolling avoids transformed-page scroll routing failures.
    // Vertical touch scrolling belongs entirely to Safari, including momentum.
    // Horizontal swipe detection below never prevents vertical touch movement.
    viewport.addEventListener("wheel",e=>{
      const area=e.target.closest(".scroll");
      if(!area||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return;
      const amount=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?area.clientHeight:1);
      area.scrollTop+=amount;
      if(e.cancelable)e.preventDefault();
    },{passive:false});
    viewport.addEventListener("keydown",e=>{
      if(e.target.closest("input,textarea,select"))return;
      const area=e.target.closest(".scroll");if(!area)return;
      if(e.key==="PageDown"||e.key==="PageUp"){
        e.preventDefault();area.scrollTop+=(e.key==="PageDown"?1:-1)*area.clientHeight*.85;
      }
    });
    const interactive = target => target.closest("input,textarea,select,button,a,[contenteditable]");
    function gStart(id, x, y, target) {
    if (running.size || camQ.length || interactive(target)) { gesture = null; return; }
    const scroller = target.closest(".scroll");
    if(scroller){const box=scroller.getBoundingClientRect();const gutter=scroller.offsetWidth-scroller.clientWidth;if(gutter>0 && x>=box.right-gutter){gesture=null;return;}}
    measure();
    gesture = { id, x0: x, y0: y, axis: null, drag: null, pan: 0, pts: [[performance.now(), x]] };
    }
    function gMove(id, x, y) {
    if (!gesture || gesture.id !== id) return false;
    const dx = x - gesture.x0, dy = y - gesture.y0;
    if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "h" : "v";
    if (gesture.axis === "v") { gesture = null; return false; }
    if (gesture.axis !== "h") return false;
    gesture.pts.push([performance.now(), x]); if (gesture.pts.length > 8) gesture.pts.shift();
    if (!gesture.drag && !gesture.pan) {
        const dir = dx < 0 ? 1 : -1;       // dragging left lifts the next sheet; right brings the last one back
        if (cur > 0 && mx > 8 && ((dir > 0 && viewedSide === "left") || (dir < 0 && viewedSide === "right"))) { camQ = []; gesture.pan = dir; }
        else {
        const i = dir > 0 ? cur : cur - 1;
        if (i < 0 || i > N - 2) { gesture.axis = "none"; return false; }
        running.delete(i); camQ = [];
        gesture.drag = { i, dir, p0: leaves[i]._t };
        }
    }
    if (gesture.pan) return true;
    const D = (leaves[0].offsetWidth || 400) * (mx > 0 ? .8 : 1.3);
    setP(gesture.drag.i, gesture.drag.p0 - dx / D);
    paintBook();
    return true;
    }
    function gEnd(id) {
    if (!gesture || gesture.id !== id) return;
    const s = gesture; gesture = null;
    if (!s.pan && !s.drag) return;
    suppressUntil = performance.now() + 350;
    const now = performance.now();
    const recent = s.pts.filter(a => now - a[0] < 140), first = recent[0] || s.pts[0], last = recent[recent.length - 1] || s.pts[s.pts.length - 1];
    const v = recent.length > 1 ? (last[1] - first[1]) / Math.max(1, last[0] - first[0]) : 0;   // px per ms, negative = leftwards
    if (s.pan) {
        const dx = last[1] - s.x0;
        if (Math.abs(dx) > 45 || Math.abs(v) > .4) showSide(s.pan > 0 ? "right" : "left", false);
        else paintBook();
        return;
    }
    const d = s.drag, p = leaves[d.i]._t;
    const speed = d.dir > 0 ? -v : v;                              // speed in the direction of the turn
    const moved = d.dir > 0 ? p - d.p0 : d.p0 - p;
    const commit = speed > .4 || (moved > .3 && speed > -.4);
    const to = (d.dir > 0) === commit ? 1 : 0;
    if (commit) { cur += d.dir; viewedSide = cur === 0 || d.dir > 0 ? "left" : "right"; syncUI(d.dir, { focus: false }); }
    flip(d.i, to, { ease: easeOut });
    }
    // On phones, finish a deliberate swipe before starting a complete turn.
    // Safari can cancel live 3D dragging while scroll layers are changing.
    let phoneSwipe=null;
    viewport.addEventListener("touchstart",e=>{
      phoneSwipe=null;
      if(e.touches.length!==1 || running.size || camQ.length || (interactive(e.target) && !e.target.closest(".photo-tap")))return;
      const t=e.touches[0];
      phoneSwipe={id:t.identifier,x:t.clientX,y:t.clientY,lastX:t.clientX,lastY:t.clientY,axis:null};
    },{passive:true});
    viewport.addEventListener("touchmove",e=>{
      const s=phoneSwipe;if(!s || e.touches.length!==1)return;
      const t=Array.from(e.touches).find(t=>t.identifier===s.id);if(!t)return;
      s.lastX=t.clientX;s.lastY=t.clientY;
      const dx=t.clientX-s.x,dy=t.clientY-s.y;
      if(!s.axis && Math.max(Math.abs(dx),Math.abs(dy))>10)s.axis=Math.abs(dx)>Math.abs(dy)*1.3?"h":"v";
      if(s.axis==="v"){phoneSwipe=null;return;}
      if(s.axis==="h" && e.cancelable)e.preventDefault();
    },{passive:false});
    viewport.addEventListener("touchend",e=>{
      const s=phoneSwipe;phoneSwipe=null;if(!s)return;
      const t=Array.from(e.changedTouches).find(t=>t.identifier===s.id);
      if(!t)return;
      const dx=t.clientX-s.x,dy=t.clientY-s.y;
      if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.3){
        suppressUntil=performance.now()+350;
        swipe(dx<0?1:-1);
      }
    },{passive:true});
    viewport.addEventListener("touchcancel",()=>{phoneSwipe=null;},{passive:true});
    // Mouse/pen dragging uses pointer capture, so releasing outside the album works.
    viewport.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || !e.isPrimary || e.button !== 0) return;
    gStart(e.pointerId, e.clientX, e.clientY, e.target);
    // Wait for a horizontal drag before capturing; preserve native scrolling and scrollbar clicks.
    });
    viewport.addEventListener("pointermove", e => {
    if (e.pointerType !== "touch" && gMove(e.pointerId, e.clientX, e.clientY)) {
      if(!viewport.hasPointerCapture(e.pointerId))viewport.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    });
    viewport.addEventListener("pointerup", e => {
    if (e.pointerType === "touch") return;
    gEnd(e.pointerId);
    if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
    });
    viewport.addEventListener("pointercancel", e => { if (e.pointerType !== "touch" && gesture) gEnd(e.pointerId); });
    viewport.addEventListener("dragstart", e => { if (e.target.closest("img")) e.preventDefault(); });
    window.addEventListener("hashchange", () => {
    const name = location.hash.slice(1), i = aliases[name];
    if (i != null) setPage(i, { focus: false, hash: false, instant: true, force: true, side: ["story2", "map", "album2", "memories2", "rsvp", "thanks"].includes(name) ? "right" : "left" });
    });
    // Rotating a phone or resizing keeps the reader on the same page.
    window.addEventListener("resize", () => { camQ = []; measure(); paintBook(); updateSideLabel(); });
    measure(); snap();

    /* ---------- Countdown ---------- */
    const cd = { d: $("#cdD"), h: $("#cdH"), m: $("#cdM"), s: $("#cdS"), note: $("#cdNote"), cover: $("#coverCount") };
    const pad = (n) => String(n).padStart(2, "0");
    function tick() {
    const ms = start.getTime() - Date.now();
    if (ms <= 0) {
        cd.d.textContent = "0"; cd.h.textContent = cd.m.textContent = cd.s.textContent = "00";
        cd.note.textContent = "Today is the day. See you there."; cd.cover.textContent = "Today is the day";
        return;
    }
    const s = Math.floor(ms / 1000);
    const days = Math.floor(s / 86400);
    cd.d.textContent = String(days);
    cd.h.textContent = pad(Math.floor((s % 86400) / 3600));
    cd.m.textContent = pad(Math.floor((s % 3600) / 60));
    cd.s.textContent = pad(s % 60);
    cd.note.textContent = "Until " + bind.dateLong + " at " + bind.time + ".";
    cd.cover.textContent = days + (days === 1 ? " day to go" : " days to go");
    }
    tick(); setInterval(tick, 1000);

   /* ---------- RSVP: one editable response per invitation ---------- */
const rForm = $("#rsvpForm");
const yesFields = $("#yesFields");
const guests = $("#rGuests");
const rBtn = $("#rsvpBtn");
const rStatus = $("#rsvpStatus");
const rDone = $("#rsvpDone");
const editBtn = $("#rsvpAgain");

const inviteToken = new URLSearchParams(location.search).get("invite");

let invitation = null;
let savedReply = null;
let sendingR = false;
let selectedAnswer = null;

const inviteInfo = el("p", "lede");
inviteInfo.setAttribute("role", "status");
rForm.before(inviteInfo);

const retryInvite = el(
    "button",
    "btn ghost",
    "Try loading invitation again"
);
retryInvite.type = "button";
retryInvite.hidden = true;
inviteInfo.after(retryInvite);

editBtn.textContent = "Change my response";

const editInfo = el("p", "lede");
editInfo.setAttribute("role", "status");
rBtn.before(editInfo);

function prefillMessageName() {
    const input = $("#nName");
    if (!input || !invitation) return;

    const name = (savedReply?.name || invitation.name).slice(0, 60);

    // Keep a name the guest has already typed themselves.
    if (
        !input.value.trim() ||
        input.value === input.dataset.invitationName
    ) {
        input.value = name;
        input.dataset.invitationName = name;
    }
}

function syncInvitationDetails() {
    const remaining = invitation.edits_remaining;

    editBtn.disabled = remaining <= 0;
    editBtn.textContent = remaining > 0
        ? "Change my response"
        : "Edit limit reached";

    editInfo.textContent = savedReply
        ? remaining + (
            remaining === 1
                ? " edit remaining."
                : " edits remaining."
        )
        : "You can make up to 3 edits after your first RSVP.";

    prefillMessageName();
}

function setErr(id, msg, input) {
    const p = $("#err-" + id);
    if (p) p.textContent = msg || "";

    if (input) {
        if (msg) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
    }
}

function syncAnswer() {
    selectedAnswer = $$("input[name=attending]", rForm)
        .find(input => input.checked) || null;

    yesFields.hidden =
        !selectedAnswer || selectedAnswer.value !== "yes";

    setErr("attending", "");
}

$$("input[name=attending]", rForm).forEach(input => {
    input.addEventListener("click", () => {
        if (selectedAnswer === input) {
            input.checked = false;
        }

        syncAnswer();
    });
});

rForm.addEventListener("change", e => {
    if (e.target.name === "attending") {
        syncAnswer();
    }
});

rForm.addEventListener("reset", () => {
    selectedAnswer = null;
    yesFields.hidden = true;
});

function stepGuests(amount) {
    const maximum = invitation?.max_guests || 1;
    const current = parseInt(guests.value, 10) || 1;

    guests.value = Math.max(
        1,
        Math.min(maximum, current + amount)
    );
}

$("#gMinus").addEventListener("click", () => stepGuests(-1));
$("#gPlus").addEventListener("click", () => stepGuests(1));

async function invitationRpc(fn, args) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(sb.url("rpc/" + fn), {
            method: "POST",
            headers: sb.headers({
                "Content-Type": "application/json",
                Accept: "application/json"
            }),
            body: JSON.stringify(args),
            signal: controller.signal,
            cache: "no-store"
        });

        const data = await response.json();

        if (!response.ok) {
            const error = new Error("Invitation request failed");

            if (data.code === "P0001") {
                error.userMessage = data.message;
            }

            throw error;
        }

        return data;
    } finally {
        clearTimeout(timer);
    }
}

function fillReply() {
    rForm.reset();

    const reply = savedReply;

    $("#rName").value = reply?.name || invitation.name;
    $("#rEmail").value = reply?.email || "";

    guests.max = invitation.max_guests;
    guests.value = reply?.attending ? reply.guest_count : 1;

    $("#rGuestNames").value = reply?.guest_names || "";
    $("#rDiet").value = reply?.dietary || "";
    $("#rSong").value = reply?.song || "";

    if (reply) {
        const answer = reply.attending ? "yes" : "no";

        $(
            "input[name=attending][value=" + answer + "]",
            rForm
        ).checked = true;
    }

    syncAnswer();

    rBtn.textContent = reply ? "Update my RSVP" : "Send RSVP";
    rStatus.textContent = "";

    ["name", "email", "attending", "guests"].forEach(id => {
        setErr(id, "");
    });

    $$("[aria-invalid]", rForm).forEach(input => {
        input.removeAttribute("aria-invalid");
    });
}

function showRsvpDone(focus = false) {
    const first = savedReply.name.split(/\s+/)[0];
    const updated = savedReply.edit_count > 0;
    const remaining = invitation.edits_remaining;

    const stamp = $(".stamp", rDone);

    if (stamp) {
        stamp.textContent = updated
            ? "RSVP updated"
            : "RSVP received";
    }

    $("#rsvpDoneTitle").textContent = savedReply.attending
        ? "We can't wait, " + first + "."
        : "We will miss you, " + first + ".";

    const confirmation = updated
        ? "Your RSVP has been updated: "
        : "Your RSVP has been received: ";

    const answer = savedReply.attending
        ? "attending, with " +
          savedReply.guest_count +
          (
              savedReply.guest_count === 1
                  ? " person"
                  : " people"
          ) +
          " in your party (including you). "
        : "not attending. Thank you for letting us know. ";

    const editMessage = remaining > 0
        ? "You have " +
          remaining +
          (
              remaining === 1
                  ? " edit remaining."
                  : " edits remaining."
          ) +
          " Return to this link if you need to change your response."
        : "You have used all 3 edits. Please contact the couple " +
          "if you need another change.";

    $("#rsvpDoneText").textContent =
        confirmation + answer + editMessage;

    syncInvitationDetails();

    rForm.hidden = true;
    rDone.hidden = false;

    if (focus) {
        $("#rsvpDoneTitle").setAttribute("tabindex", "-1");
        $("#rsvpDoneTitle").focus({ preventScroll: true });
    }
}

editBtn.addEventListener("click", () => {
    if (
    !invitation ||
    sendingR ||
    invitation.edits_remaining <= 0
    ) return;

    fillReply();

    rDone.hidden = true;
    rForm.hidden = false;

    $("#rName").focus({ preventScroll: true });
});

async function loadInvitation() {
    rForm.hidden = true;
    rDone.hidden = true;
    retryInvite.hidden = true;
    rBtn.disabled = true;
    invitation = null;

    if (!inviteToken) {
        inviteInfo.textContent =
            "To RSVP, please open the personal invitation link " +
            "sent to you by the couple.";
        return;
    }

    const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(inviteToken)) {
        inviteInfo.textContent =
            "This invitation link looks incomplete. " +
            "Please check the link sent to you.";
        return;
    }

    if (!sb.ready) {
        inviteInfo.textContent =
            "RSVP is not connected yet. Please contact the couple.";
        return;
    }

    inviteInfo.textContent = "Loading your invitation…";

    try {
        invitation = await invitationRpc(
            "wedding_get_invitation",
            { p_token: inviteToken }
        );

        savedReply = invitation.reply;
        syncInvitationDetails();
        loadMyNote();

        inviteInfo.textContent =
            "Invitation for " + invitation.name + ". " +
            (
                invitation.max_guests === 1
                    ? "Reserved for 1 person."
                    : "Reserved for up to " +
                      invitation.max_guests +
                      " people, including you."
            );

        fillReply();

        if (savedReply) {
            showRsvpDone();
        } else {
            rForm.hidden = false;
        }

        rBtn.disabled =
    !!savedReply && invitation.edits_remaining <= 0;

    } catch (error) {
        inviteInfo.textContent =
            error.userMessage ||
            "We couldn't load your invitation. " +
            "Check your connection and try again.";

        retryInvite.hidden = false;
    }
}

retryInvite.addEventListener("click", loadInvitation);

rForm.addEventListener("submit", async e => {
    e.preventDefault();

    if (sendingR || !invitation) return;

    if (savedReply && invitation.edits_remaining <= 0) {
    rStatus.textContent =
        "You have used all 3 RSVP edits. " +
        "Please contact the couple for further changes.";
    return;
    }


    const fd = new FormData(rForm);

    if (fd.get("website")) return;

    const nameIn = $("#rName");
    const emailIn = $("#rEmail");
    const name = nameIn.value.trim();
    const email = emailIn.value.trim();
    const att = fd.get("attending");
    const count = att === "yes" ? Number(guests.value) : 0;

    let first = null;
    let valid = true;

    const fail = (id, message, input) => {
        setErr(id, message, input);
        valid = false;
        first = first || input;
    };

    rStatus.textContent = "";

    setErr("name", "", nameIn);
    setErr("email", "", emailIn);
    setErr("attending", "");
    setErr("guests", "", guests);

    if (name.length < 2 || name.length > 80) {
        fail(
            "name",
            "Please enter your full name (2 to 80 characters).",
            nameIn
        );
    }

    if (
        email &&
        (
            email.length > 120 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        )
    ) {
        fail("email", "Please enter a valid email address.", emailIn);
    }

    if (!att) {
        fail(
            "attending",
            "Please choose one option.",
            $("input[name=attending]", rForm)
        );
    }

    if (
        att === "yes" &&
        (
            !Number.isInteger(count) ||
            count < 1 ||
            count > invitation.max_guests
        )
    ) {
        fail(
            "guests",
            "Enter a number from 1 to " + invitation.max_guests + ".",
            guests
        );
    }

    if (!valid) {
        first?.focus();
        return;
    }

    const optional = key =>
        String(fd.get(key) || "").trim() || null;

    sendingR = true;
    rBtn.disabled = true;
    rBtn.textContent = "Saving…";

    try {
        invitation = await invitationRpc("wedding_save_rsvp", {
            p_token: inviteToken,
            p_name: name,
            p_email: email || null,
            p_attending: att === "yes",
            p_guest_count: count,
            p_guest_names:
                att === "yes" ? optional("guest_names") : null,
            p_dietary:
                att === "yes" ? optional("dietary") : null,
            p_song:
                att === "yes" ? optional("song") : null
        });

        savedReply = invitation.reply;
        syncInvitationDetails();

        showRsvpDone(true);
    } catch (error) {
        rStatus.textContent =
            error.userMessage ||
            "We couldn't confirm your RSVP was saved. " +
            "Your answers are still here. Please try again; " +
            "it will update the same response.";
    } finally {
        sendingR = false;
        rBtn.disabled =
        !!savedReply && invitation.edits_remaining <= 0;
        rBtn.textContent = savedReply
            ? "Update my RSVP"
            : "Send RSVP";
    }
});

loadInvitation();

    /* ---------- One editable note per invitation ---------- */
const SAMPLES = [
    {
        name: "A friend",
        message: "So happy for you both. Counting the days until June!",
        sample: true
    },
    {
        name: "Your neighbours",
        message: "Sending love from next door. Save us a dance.",
        sample: true
    }
];

const TILTS = [-1.6, 1.4, -0.8, 1.9, -2];

let notes = [];
let messagesLoaded = false;
let sendingN = false;
let ownNote = null;
let ownNoteLoaded = false;
let loadingOwnNote = false;
let ownCard = null;

const wall = $("#notes");
const wallState = $("#wallState");
const wallRetry = $("#wallRetry");
const noteForm = $("#noteForm");
const nText = $("#nText");
const noteBtn = $("#noteBtn");

const noteInfo = el("p", "lede");
noteInfo.id = "myNoteInfo";
noteInfo.setAttribute("role", "status");
noteForm.before(noteInfo);

const noteActions = el("div", "actions");
const editMyNote = el("button", "btn", "Edit my note");
const viewMyNote = el("button", "btn ghost", "View my note");
const retryMyNote = el("button", "btn ghost", "Load my note");

editMyNote.id = "editMyNote";
viewMyNote.id = "viewMyNote";
retryMyNote.id = "retryMyNote";

[editMyNote, viewMyNote, retryMyNote].forEach(button => {
    button.type = "button";
});

noteActions.append(editMyNote, viewMyNote, retryMyNote);
noteForm.before(noteActions);

const cancelNoteEdit = el("button", "btn ghost", "Cancel editing");
cancelNoteEdit.id = "cancelNoteEdit";
cancelNoteEdit.type = "button";
noteBtn.after(cancelNoteEdit);

editMyNote.hidden = true;
viewMyNote.hidden = true;
retryMyNote.hidden = !inviteToken || !sb.ready;
cancelNoteEdit.hidden = true;
noteForm.hidden = true;
noteBtn.disabled = true;

noteInfo.textContent =
    "Open your personal invitation link to pin or edit your note.";

function ago(iso) {
    const diff = (new Date(iso).getTime() - Date.now()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(L, { numeric: "auto" });
    const a = Math.abs(diff);

    if (a < 60) return "just now";
    if (a < 3600) return rtf.format(Math.round(diff / 60), "minute");
    if (a < 86400) return rtf.format(Math.round(diff / 3600), "hour");
    if (a < 2592000) return rtf.format(Math.round(diff / 86400), "day");

    return fmt({
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(new Date(iso));
}

function renderNotes() {
    wall.replaceChildren();
    ownCard = null;

    const rows = ownNote
        ? [ownNote, ...notes.filter(n => n.id !== ownNote.id)]
        : notes;

    rows.forEach((n, i) => {
        const mine = !!ownNote && n.id === ownNote.id;
        const li = el("li", "note");

        li.style.setProperty(
            "--tilt",
            TILTS[i % TILTS.length] + "deg"
        );

        const footer = el("footer");

        footer.append(
            el("span", null, "— " + n.name),
            el(
                "span",
                null,
                n.sample
                    ? "Sample note"
                    : ago(n.updated_at || n.created_at)
            )
        );

        li.append(
            el("span", "tape"),
            el("p", null, n.message),
            footer
        );

        if (mine) {
            ownCard = li;
            li.tabIndex = -1;
            li.setAttribute("aria-label", "Your note");

            li.append(el(
                "p",
                null,
                n.approved === false
                    ? "Your note · currently hidden from the public album"
                    : "Your note"
            ));
        }

        wall.append(li);
    });

    wallState.hidden = rows.length > 0;

    if (!rows.length) {
        wallState.textContent =
            "No notes yet. Be the first to write one.";
    }
}

function scrollToNoteElement(element, focusTarget = element) {
    if (!element) return;

    requestAnimationFrame(() => {
        if (!element.isConnected) return;

        const behavior = matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches ? "auto" : "smooth";

        const scroller = element.closest(".scroll");

        focusTarget.focus({ preventScroll: true });

        if (scroller) {
            const top =
                element.getBoundingClientRect().top -
                scroller.getBoundingClientRect().top +
                scroller.scrollTop -
                16;

            scroller.scrollTo({
                top: Math.max(0, top),
                behavior
            });
        } else {
            element.scrollIntoView({
                behavior,
                block: "nearest",
                inline: "nearest"
            });
        }
    });
}

function showOwnNoteState() {
    editMyNote.hidden = !ownNote;
    viewMyNote.hidden = !ownNote;
    retryMyNote.hidden = true;
    cancelNoteEdit.hidden = !ownNote;

    noteBtn.disabled = !ownNoteLoaded || sendingN;
    noteBtn.textContent = ownNote
        ? "Save changes"
        : "Pin to the album";

    noteForm.hidden = !!ownNote;

    noteInfo.textContent = ownNote
        ? (
            ownNote.approved === false
                ? "Your note is saved and currently hidden from the public album. You can still edit it."
                : "Your note is pinned. You can edit it as often as you like."
        )
        : "One note for your invitation. You can update it whenever you like.";
}

async function loadMyNote() {
    if (loadingOwnNote || !invitation) return;

    loadingOwnNote = true;
    ownNoteLoaded = false;
    noteForm.hidden = true;
    noteBtn.disabled = true;
    retryMyNote.hidden = true;
    editMyNote.hidden = true;
    viewMyNote.hidden = true;

    noteInfo.textContent = "Loading your saved note…";

    try {
        ownNote = await invitationRpc("wedding_get_note", {
            p_token: inviteToken
        });

        ownNoteLoaded = true;

        prefillMessageName();
        showOwnNoteState();
        renderNotes();
    } catch (error) {
        noteInfo.textContent =
            error.userMessage ||
            "We couldn't load your saved note. Please try again.";

        retryMyNote.textContent = "Try loading my note again";
        retryMyNote.hidden = false;
    } finally {
        loadingOwnNote = false;
    }
}

function editOwnNote() {
    if (!ownNoteLoaded || !ownNote || sendingN) return;

    $("#nName").value = ownNote.name;
    nText.value = ownNote.message;
    $("#nCount").textContent = nText.value.length + " / 500";

    setErr("nname", "", $("#nName"));
    setErr("ntext", "", nText);
    $("#noteStatus").textContent = "";

    noteForm.hidden = false;
    noteForm.tabIndex = -1;

    scrollToNoteElement(noteForm, nText);
}

editMyNote.addEventListener("click", editOwnNote);

viewMyNote.addEventListener("click", () => {
    scrollToNoteElement(ownCard);
});

cancelNoteEdit.addEventListener("click", () => {
    if (sendingN) return;

    noteForm.hidden = true;
    scrollToNoteElement(ownCard);
});

retryMyNote.addEventListener("click", () => {
    if (invitation) loadMyNote();
    else loadInvitation();
});

async function loadMessages() {
    messagesLoaded = true;
    wallRetry.hidden = true;
    wallState.hidden = false;
    wallState.textContent = "Loading messages…";

    try {
        notes = sb.ready
            ? await sb.select(
                "messages",
                "select=id,name,message,created_at,updated_at,approved&order=created_at.desc&limit=60"
            )
            : store.get("demo-messages").concat(SAMPLES);

        renderNotes();
    } catch (error) {
        messagesLoaded = false;
        wallState.hidden = false;
        wallState.textContent = "We could not load the messages.";
        wallRetry.hidden = false;
    }
}

wallRetry.addEventListener("click", loadMessages);

nText.addEventListener("input", () => {
    $("#nCount").textContent = nText.value.length + " / 500";
});

noteForm.addEventListener("submit", async e => {
    e.preventDefault();

    if (sendingN) return;

    if (!invitation || !ownNoteLoaded) {
        $("#noteStatus").textContent =
            "Please load your personal invitation before saving a note.";
        return;
    }

    const nameIn = $("#nName");
    const name = nameIn.value.trim();
    const message = nText.value.trim();

    setErr("nname", "", nameIn);
    setErr("ntext", "", nText);
    $("#noteStatus").textContent = "";

    let first = null;

    if (!name || name.length > 60) {
        setErr(
            "nname",
            "Please enter your name (up to 60 characters).",
            nameIn
        );
        first = nameIn;
    }

    if (message.length < 2 || message.length > 500) {
        setErr(
            "ntext",
            "Write a message between 2 and 500 characters.",
            nText
        );
        first = first || nText;
    }

    if (first) {
        first.focus();
        return;
    }

    const editing = !!ownNote;

    sendingN = true;
    noteBtn.disabled = true;
    cancelNoteEdit.disabled = true;
    noteBtn.textContent = "Saving…";

    try {
        ownNote = await invitationRpc("wedding_save_note", {
            p_token: inviteToken,
            p_name: name,
            p_message: message
        });

        nText.value = "";
        $("#nCount").textContent = "0 / 500";

        renderNotes();
        showOwnNoteState();

        toast(
            ownNote.approved === false
                ? "Your note is saved and currently hidden from the public album."
                : editing
                    ? "Your note has been updated."
                    : "Your note is pinned in the album."
        );

        scrollToNoteElement(ownCard);
    } catch (error) {
        $("#noteStatus").textContent =
            error.userMessage ||
            "We couldn't confirm your note was saved. Your text is still here. Retrying will save the same note.";
    } finally {
        sendingN = false;
        noteBtn.disabled = false;
        cancelNoteEdit.disabled = false;

        noteBtn.textContent = ownNote
            ? "Save changes"
            : "Pin to the album";

        if (ownCard) {
            $$("button", ownCard).forEach(button => {
                button.disabled = false;
            });
        }
    }
});

    const hashName = location.hash.slice(1);
    setPage(0, { instant:true, focus:false, force:true, side:"left" });

    let nudgeTimer, nudgeShown=false;
    function stopNudge(){clearTimeout(nudgeTimer);viewport.classList.remove("swipe-nudge");}
    viewport.addEventListener("pointerdown",stopNudge,{passive:true});
    viewport.addEventListener("touchstart",stopNudge,{passive:true});
    viewport.addEventListener("animationend",()=>viewport.classList.remove("swipe-nudge"));
    window.WeddingIntro.start({names,onComplete:()=>{
      setPage(1,{focus:false,side:"left"});   // the cover turns like a page
      if(!nudgeShown && small() && !matchMedia("(prefers-reduced-motion:reduce)").matches){
        nudgeShown=true;
        nudgeTimer=setTimeout(()=>viewport.classList.add("swipe-nudge"),800);
      }
    }});

})();
