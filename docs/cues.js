// Shared by the portfolio and the two standalone lab documents.
(() => {
  const toggle = document.querySelector("[data-sound]");
  if (!toggle || !window.AudioContext) return;
  const key = "ku.sound";
  let enabled = true;
  try {
    enabled = localStorage.getItem(key) !== "off";
  } catch {}
  let context;
  function render() {
    toggle.hidden = false;
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.setAttribute("aria-label", enabled ? "Mute sound" : "Enable sound");
    toggle.title = toggle.getAttribute("aria-label");
  }
  render();

  function unlock() {
    if (!enabled) return;
    try {
      context ??= new AudioContext();
      if (context.state === "suspended") context.resume().catch(() => {});
    } catch {
      toggle.hidden = true;
    }
  }
  const voices = {
    tick: [1240, 810, 0.038, 0.027],
    press: [620, 230, 0.082, 0.05],
    open: [340, 760, 0.14, 0.045],
    close: [740, 290, 0.13, 0.04],
    pass: [530, 430, 0.065, 0.022],
  };
  function cue(name) {
    if (!enabled || !context || document.hidden || context.state === "closed")
      return;
    const [from, to, length, level] = voices[name];
    const osc = context.createOscillator();
    const gain = context.createGain();
    const time = context.currentTime;
    osc.type = "sine";
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + length);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    osc.connect(gain).connect(context.destination);
    osc.start(time);
    osc.stop(time + length + 0.01);
  }
  document.addEventListener("pointerdown", unlock, true);
  document.addEventListener(
    "keydown",
    (e) => {
      unlock();
      if (e.key === "Escape" && document.querySelector("dialog[open]"))
        cue("close");
    },
    true,
  );
  const controls = "a,button,select,summary";
  let last = -Infinity;
  document.addEventListener("pointerover", (e) => {
    const target = e.target.closest(controls);
    if (
      e.pointerType !== "mouse" ||
      !target ||
      target.contains(e.relatedTarget) ||
      e.timeStamp - last < 75
    )
      return;
    last = e.timeStamp;
    cue("tick");
  });
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target.closest(controls);
      if (!target) return;
      if (target === toggle) {
        enabled = !enabled;
        try {
          localStorage.setItem(key, enabled ? "on" : "off");
        } catch {}
        render();
        unlock();
        cue("open");
        return;
      }
      unlock();
      cue(
        /close|back/i.test(target.textContent)
          ? "close"
          : target.matches(".print,nav button,.more > *,a,.snake")
            ? "open"
            : "press",
      );
    },
    true,
  );
  document.addEventListener("change", () => cue("press"));
  document.addEventListener("ku:section", () => cue("pass"));
})();
