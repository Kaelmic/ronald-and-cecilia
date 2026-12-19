/* Local background playlist. Edit these paths if your file extensions differ. */
(() => {
  "use strict";
  const MUSIC = {
    volume: 0.25,
    tracks: [
      "assets/Our Wedding Day.mp3",
      "assets/Our Wedding Day (1).mp3"
    ]
  };
  const audio = document.getElementById("weddingMusic");
  const toggle = document.getElementById("musicToggle");
  const label = document.getElementById("musicLabel");
  let track = 0, started = false, interacted = false, pending = false;
  audio.volume = MUSIC.volume;
  function update() {
    const playing = !audio.paused;
    toggle.setAttribute("aria-pressed", String(playing));
    toggle.setAttribute("aria-label", playing ? "Pause background music" : "Play background music");
    label.textContent = playing ? "Music on" : "Music off";
  }
  async function play() {
    if(pending)return;
    pending = true;
    try {
      if(!started){audio.src = MUSIC.tracks[track];started = true;}
      await audio.play();
    } catch {
      update(); // A browser restriction or missing file must never block the invitation.
    } finally {pending = false;}
  }
  toggle.addEventListener("click", () => {
    interacted = true;
    if(audio.paused)play();else audio.pause();
  });
  document.getElementById("sealOpen").addEventListener("click", () => {
    if(!interacted){interacted = true;play();}
  }, {once:true});
  audio.addEventListener("ended", () => {
    track = (track + 1) % MUSIC.tracks.length;
    audio.src = MUSIC.tracks[track];
    play();
  });
  audio.addEventListener("play", update);
  audio.addEventListener("pause", update);
  audio.addEventListener("error", () => {
    update();
    label.textContent = "Retry music";
    toggle.setAttribute("aria-label", "Retry background music");
    started = false;
  });
})();
