/* Opening sequence. All timings are in milliseconds and are copied into CSS custom properties,
   so loading.css and this file always agree.
   Tap seal -> seal cracks (crackMs) -> flaps and seal halves swing open (unfoldMs)
   -> the cover, already inside, becomes tappable (coverAtMs) -> the loading screens dissolve (leaveMs) into the album's own cover,
   which is the invitation with its developing photo -> after photoHoldMs that cover turns like a page and the first spread appears.
   Going back to the cover later shows it with "Tap to open"; it no longer opens by itself. */
(() => {
  "use strict";
  const INTRO_SETTINGS = { crackMs: 600, unfoldMs: 5500, coverAtMs: 9000, leaveMs: 2800, photoHoldMs: 8600 };   /* from the tap on the cover: the invitation's last line has appeared by about 8.8s, it stays 2 more seconds, then the cover turns */
  // The opening shower and the slower drift both sit under the flaps.
  function addPetals(coverStage) {
    const layer = document.createElement("div");
    layer.className = "intro-petals";
    layer.setAttribute("aria-hidden", "true");
    const count = window.innerWidth < 760 ? 18 : 24;
    for (let i = 0; i < count; i++) {
      const petal = document.createElement("span");
      const side = i % 2 ? 1 : -1;
      const duration = 22 + Math.random() * 10;
      const distance = i % 5 === 0 ? 8 + Math.random()*15 : 25 + Math.random()*20;
      petal.style.left = (50 + side * distance) + "%";
      petal.style.width = (9 + Math.random() * 10) + "px";
      petal.style.animationDuration = duration + "s";
      petal.style.animationDelay = -duration * (i + Math.random()) / count + "s";
      petal.style.setProperty("--flutter", (6 + Math.random() * 5) + "s");
      petal.style.setProperty("--sway", -side * (9 + Math.random() * 15) + "px");
      layer.append(petal);
    }
    coverStage.append(layer);
    return layer;
  }

  window.WeddingIntro = {
    start({ names, onComplete }) {
      const loader = document.getElementById("loader"),
        seal = document.getElementById("sealOpen"),
        envelope = document.getElementById("envelope");
      const enter = document.getElementById("enterAlbum"),
        photo = document.getElementById("introPhoto");
      const shell = document.getElementById("shell"),
        book = document.getElementById("book");
      const status = document.getElementById("introStatus");
      const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
      let petals;
      const T = INTRO_SETTINGS;
      loader.style.setProperty("--crack", T.crackMs + "ms");
      loader.style.setProperty("--unfold", T.unfoldMs + "ms");
      loader.style.setProperty("--leave", T.leaveMs + "ms");
      loader.dataset.stage = "envelope";
      const paper = loader.querySelector(".invitation-paper");
      const introNames = document.getElementById("introNames");
      introNames.textContent = "";
      names.split(" & ").flatMap((n, i) => (i ? ["&", n] : [n])).forEach((line) => {
        const row = document.createElement("span");
        row.className = "invite-line";
        row.textContent = line;
        introNames.append(row);
      });

      /* The album cover, shown inside the opened envelope. */
      const bookCover = document.querySelector(".cover-front");     // the album's own cover (found before the copy below exists)
      const coverStage = document.createElement("div");
      coverStage.className = "intro-cover";
      const cover = bookCover.cloneNode(true);
      cover.classList.remove("face", "front");
      cover.removeAttribute("aria-hidden");
      cover.removeAttribute("inert");
      cover.inert = false;
      cover.style.removeProperty("visibility");
      cover.style.removeProperty("transform");
      cover.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      const coverButton = cover.querySelector("[data-go]");
      coverButton.removeAttribute("data-go");
      coverStage.append(cover);
      envelope.append(coverStage);
      coverStage.inert = true;                         // already inside the envelope, behind the flaps

      /* Meanwhile the album's own cover becomes the invitation: photo above, words below. */
      const shade = bookCover.querySelector(".shade");
      bookCover.classList.add("book-cover");
      bookCover.replaceChildren(paper);
      if (shade) bookCover.append(shade);
      enter.hidden = false;                            // takes its place in the layout; only shown (see .tap-mode) when the cover is tapped open
      enter.textContent = "Tap to open";

      /* The seal, in two halves, each carried on a layer that turns with its own side flap. */
      const art = seal.querySelector(".seal-art");
      ["l", "r"].forEach((side) => {
        const layer = document.createElement("div");
        layer.className = "seal-layer " + side;
        layer.setAttribute("aria-hidden", "true");
        const half = document.createElement("div");
        half.className = "seal-half";
        const clip = document.createElement("div");
        clip.className = "seal-clip";
        const copy = art.cloneNode(true);
        copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
        clip.append(copy);
        half.append(clip);
        layer.append(half);
        envelope.append(layer);
      });
      const crumbs = document.createElement("div");
      crumbs.className = "seal-crumbs";
      crumbs.setAttribute("aria-hidden", "true");
      envelope.append(crumbs);

      const flecks = [];
      function buildFlecks() {                          // built ahead of the tap, so the tap itself does no layout work
        flecks.length = 0;
        crumbs.replaceChildren();
        for (let i = 0; i < 11; i++) {
          const c = document.createElement("span");
          const size = 3 + Math.random() * 6;
          c.className = "wax-crumb";
          c.style.width = c.style.height = size + "px";
          c.style.left = (Math.random() * 10 - 5) + "px";
          c.style.top = (Math.random() * 40 - 20) + "px";
          crumbs.append(c);
          flecks.push(c);
        }
      }
      buildFlecks();

      function throwCrumbs() {
        if (!crumbs.animate) return;
        flecks.forEach((c, i) => {
          const side = i % 2 ? 1 : -1;
          const dx = side * (14 + Math.random() * 44), dy = -8 + Math.random() * 54;
          const a = c.animate([
            { transform: "translate(0,0) rotate(0deg) scale(1)", opacity: 1 },
            { transform: "translate(" + dx * .7 + "px," + (dy - 16) + "px) rotate(" + side * 120 + "deg) scale(.9)", opacity: 1, offset: .45 },
            { transform: "translate(" + dx + "px," + (dy + 34) + "px) rotate(" + side * 260 + "deg) scale(.4)", opacity: 0 }
          ], { duration: 700 + Math.random() * 450, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" });
          a.onfinish = () => c.remove();
        });
      }

      /* Script lettering is lopsided: the R sweeps out to the left and the d's tail to the right, so centring the
         letter boxes leaves the visible ink off to one side. Measure the real ink and nudge each line to centre it. */
      const ruler = document.createElement("canvas").getContext("2d");
      function centreInk() {
        document.querySelectorAll(".cover-front .names>span, .invite-line").forEach((line) => {
          const cs = getComputedStyle(line);
          ruler.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
          const m = ruler.measureText(line.textContent);
          if (m.actualBoundingBoxRight == null || !m.width) return;
          const off = m.width / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
          line.style.translate = off.toFixed(1) + "px 0";
        });
      }
      centreInk();
      if (document.fonts) {
        document.fonts.ready.then(centreInk);
        document.fonts.addEventListener("loadingdone", centreInk);
      }
      let inkTimer = 0;
      window.addEventListener("resize", () => { cancelAnimationFrame(inkTimer); inkTimer = requestAnimationFrame(centreInk); });

      let autoEnterTimer;
      const scheduleEntry = () => { clearTimeout(autoEnterTimer); autoEnterTimer = setTimeout(finishIntro, reduce ? 8000 : T.photoHoldMs); };
      let opened = false, entered = false, revealed = false, coverReady = false;
      const wait = (fn, ms) => setTimeout(fn, reduce ? 0 : ms);

      function showCover() {
        coverReady = true;
        coverStage.inert = false;
        loader.dataset.stage = "cover";
        status.textContent = "";
        coverButton.focus({ preventScroll: true });
      }

      function develop() {
        if (revealed) bookCover.classList.add("developing");
      }

      /* Tap on the cover: the loading screens dissolve into the album's closed cover (already waiting underneath),
         where the invitation's words appear and the photo develops. */
      function showPhoto() {
        if (!coverReady || revealed) return;
        revealed = true;
        loader.dataset.stage = "photo";
        status.textContent = "Our next chapter begins with you.";
        book.classList.add("ready");
        bookCover.classList.add("revealed");
        loader.inert = true;
        loader.classList.add("done");
        petals?.remove();
        wait(() => { loader.hidden = true; }, T.leaveMs + 100);
        scheduleEntry();
        if (photo.complete && photo.naturalWidth) wait(() => requestAnimationFrame(develop), 500);
      }
      coverButton.addEventListener("click", showPhoto);
      // Only the cover is tap-anywhere; opening and photo stages stay separate.
      loader.addEventListener("click", (event) => {
        if(loader.dataset.stage !== "cover" || !coverReady || revealed)return;
        if(event.target.closest("a,input,textarea,select"))return;
        showPhoto();
      });

      photo.addEventListener("load", () => wait(develop, 500));
      photo.addEventListener("error", () => {
        photo.hidden = true;
        bookCover.classList.add("photo-unavailable");
      });

      seal.addEventListener("click", () => {
        if (opened) return;
        opened = true;
        seal.disabled = true;
        status.textContent = "Opening your invitation…";
        loader.classList.add("cracking");               // the seal snaps in two
        if (!reduce) requestAnimationFrame(() => {      // after the crack has started painting
          throwCrumbs();
          if (navigator.vibrate) navigator.vibrate(14);
        });
        wait(() => {
          loader.classList.add("opening");
          if (!reduce) petals = addPetals(coverStage);
        }, T.crackMs);   // then the sides carry the halves away
        wait(showCover, T.coverAtMs);
      });

      /* After photoHoldMs the cover turns like a page (script.js does the turning) and the first spread appears. */
      function finishIntro() {
        clearTimeout(autoEnterTimer);
        if (!revealed || entered) return;
        entered = true;
        shell.inert = false;
        if (onComplete) onComplete();
      }

      /* Back on the cover later (script.js calls tapToOpen), it waits for a tap instead of opening by itself. */
      window.WeddingIntro.tapToOpen = (on) => {
        if (!entered) return;
        bookCover.classList.toggle("tap-mode", !!on);
        if (on) bookCover.querySelectorAll(".invitation-copy").forEach((c) => { c.scrollTop = 0; });
      };
      bookCover.addEventListener("click", () => {
        if (entered && bookCover.classList.contains("tap-mode") && onComplete) onComplete();
      });
    },
  };
})();
