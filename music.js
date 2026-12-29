"use strict";
/* Menu music, played live from a few rules per tune, so every menu style has a
   sound of its own and nothing has to be downloaded. Also sound packs. */

// beat, key, chords as steps of the scale, scale, pad wave, lead wave, how busy, drums, echo
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], PENTA = [0, 3, 5, 7, 10, 12, 15];
const TUNES = {
  deck: ["Joydrome", 84, 50, [0, 5, 3, 4], DORIAN, "triangle", "triangle", 0.5, 1, 0.4], ps1: ["Memory", 72, 45, [0, 3, 5, 4], MINOR, "sine", "square", 0.35, 0, 0.55], ps2: ["Glass", 58, 43, [0, 4, 2, 5], LYDIAN, "sine", "sine", 0.3, 0, 0.7],
  ps3: ["Silk", 66, 48, [0, 2, 4, 3], MAJOR, "sine", "sine", 0.35, 0, 0.6], psp: ["Pocket", 96, 53, [0, 4, 5, 3], MAJOR, "triangle", "sine", 0.5, 1, 0.35], nds: ["Paper", 108, 55, [0, 3, 4, 0], MAJOR, "triangle", "triangle", 0.65, 1, 0.2],
  n3ds: ["Raised", 112, 57, [0, 4, 5, 3], LYDIAN, "triangle", "triangle", 0.6, 1, 0.3], vita: ["Bubbles", 88, 50, [0, 3, 5, 4], LYDIAN, "sine", "triangle", 0.45, 1, 0.5],
  xbox: ["Reactor", 78, 38, [0, 0, 5, 6], MINOR, "sawtooth", "sine", 0.3, 1, 0.5], x360: ["Blades", 90, 48, [0, 4, 3, 5], MAJOR, "triangle", "sine", 0.45, 1, 0.4], nes: ["Cartridge", 132, 57, [0, 5, 3, 4], MAJOR, "square", "square", 0.75, 2, 0.1],
  snes: ["Four colors", 100, 50, [0, 2, 3, 4], DORIAN, "triangle", "triangle", 0.6, 1, 0.45], gb: ["Green", 120, 60, [0, 3, 5, 4], MINOR, "square", "square", 0.7, 2, 0.1], gbc: ["See-through", 116, 57, [0, 4, 5, 3], MAJOR, "square", "triangle", 0.65, 2, 0.2],
  gba: ["Wide pocket", 104, 52, [0, 5, 1, 4], MAJOR, "triangle", "square", 0.55, 1, 0.3], sms: ["Red grid", 126, 55, [0, 3, 4, 3], MINOR, "square", "square", 0.65, 2, 0.15], gen: ["High definition", 118, 45, [0, 6, 5, 4], MINOR, "sawtooth", "sawtooth", 0.6, 2, 0.25],
  atari: ["Wood grain", 92, 40, [0, 0, 3, 4], PENTA, "square", "square", 0.4, 0, 0.2],
};
const tunes = {
  ctx: null, now: "", step: 0, at: 0, timer: 0,
  wanted() { return prefs.tune === "auto" ? (TUNES[document.body.dataset.skin] ? document.body.dataset.skin : "deck") : TUNES[prefs.tune] ? prefs.tune : "deck"; },
  allowed: () => prefsLoaded && prefs.music > 0 && mode === "browse" && !S.running && !document.hidden && !show_.on && !voice.calls.size && !crew.on && !layers.some((l) => l.el.querySelector("video")),
  check() {
    const go = this.allowed(), key = go ? this.wanted() : "";
    if (this.out && this.now) this.out.gain.setTargetAtTime(go ? prefs.music * prefs.music * 0.55 : 0, this.ctx.currentTime, go ? 0.4 : 0.25);
    if (key === this.now) return;
    this.now = key; clearInterval(this.timer);
    if (this.out) { const o = this.out; o.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3); setTimeout(() => o.disconnect(), 2500); this.out = null; }
    if (!key) return;
    try {
      this.ctx ??= new AudioContext({ latencyHint: "playback" });
      if (this.ctx.state !== "running") { this.ctx.resume().catch(() => {}); }
      const c = this.ctx, o = this.out = c.createGain(); o.gain.value = 0; o.connect(c.destination); o.gain.setTargetAtTime(prefs.music * prefs.music * 0.55, c.currentTime + 0.1, 0.9);
      const d = c.createDelay(1), f = c.createGain(), lp = c.createBiquadFilter(); d.delayTime.value = (60 / TUNES[key][1]) * 0.75; f.gain.value = TUNES[key][9]; lp.type = "lowpass"; lp.frequency.value = 2200;
      this.echo = c.createGain(); this.echo.connect(d); d.connect(lp).connect(f).connect(d); f.connect(o);
      this.step = 0; this.at = c.currentTime + 0.15; this.last = 4; this.timer = setInterval(() => this.fill_(), 120); this.fill_();
    } catch { this.now = ""; }
  },
  tone(type, note, at, len, vol, wet, cut = 3000) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = type; o.frequency.value = 440 * 2 ** ((note - 69) / 12); lp.type = "lowpass"; lp.frequency.value = cut;
    const soft = len > 1 ? len * 0.3 : 0.008; g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + soft); g.gain.setTargetAtTime(0.0001, at + Math.max(soft, len * 0.5), len * 0.28);
    o.connect(lp).connect(g); g.connect(this.out); if (wet) g.connect(this.echo); o.start(at); o.stop(at + len * 2 + 0.1);
  },
  hiss(at, len, vol, hz) {
    const c = this.ctx; if (!this.noise) { this.noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = this.noise; f.type = "highpass"; f.frequency.value = hz; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f).connect(g).connect(this.out); s.start(at); s.stop(at + len + 0.02);
  },
  fill_() {
    if (!this.out || this.ctx.state !== "running") { if (this.ctx && this.out) this.at = Math.max(this.at, this.ctx.currentTime + 0.1); return; }
    const [, bpm, key, chords, scale, pad_, lead, busy, drums] = TUNES[this.now], eighth = 30 / bpm, n7 = scale.length;
    const deg = (d) => key + scale[((d % n7) + n7) % n7] + 12 * Math.floor(d / n7);
    if (this.at < this.ctx.currentTime) this.at = this.ctx.currentTime + 0.05;
    while (this.at < this.ctx.currentTime + 0.5) {
      const s = this.step % 8, bar_ = Math.floor(this.step / 8), chord = chords[Math.floor(bar_ / 2) % chords.length], calm_ = Math.floor(bar_ / 8) % 4 === 3, t = this.at, harsh = pad_ === "square" || pad_ === "sawtooth" ? 0.45 : 1;
      if (this.step % 16 === 0) for (const [i, d] of [0, 2, 4, 6].entries()) this.tone(pad_, deg(chord + d) + (i > 1 ? 0 : 12), t, eighth * 15, 0.055 * harsh, true, 900);
      if (s % 4 === 0 || (s === 3 && drums)) this.tone("triangle", deg(chord) - 12, t, eighth * 1.6, 0.16, false, 500);
      if (!calm_ && Math.random() < busy * (s % 2 ? 0.55 : 0.95)) { // the melody wanders, but lands on the chord
        this.last = s === 0 ? chord + [7, 9, 11][Math.floor(Math.random() * 3)] : Math.max(6, Math.min(15, this.last + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
        this.tone(lead, deg(this.last) + (key > 52 ? 0 : 12), t, eighth * (Math.random() < 0.3 ? 2 : 0.9), 0.085 * (lead === "square" || lead === "sawtooth" ? 0.4 : 1), true, 2600);
      }
      if (drums && !calm_) { if (s % 2 === 0) this.hiss(t, 0.035, 0.03, 7000); if (s === 4) this.hiss(t, 0.11, 0.05, 1800); if (s === 0 || (drums > 1 && s === 5)) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.22); } }
      this.at += eighth; this.step++;
    }
  },
};
setInterval(() => tunes.check(), 700);
document.addEventListener("visibilitychange", () => tunes.check());

/* ---- sound packs ---- */
Object.assign(VOICES, { soft: ["sine", 520, [520, 660], 0.09], wood: ["triangle", 240, [240, 360], 0.03], bell: ["sine", 1568, [1047, 1568, 2093], 0.16], coin: ["square", 988, [988, 1319, 1976], 0.05], robot: ["sawtooth", 330, [330, 247, 494], 0.05], bubble: ["sine", 380, [380, 620, 900], 0.035], tape: ["sawtooth", 130, [130, 196], 0.04] });
const PACKS = [["auto", "The menu style's own"], ["soft", "Soft"], ["wood", "Wood taps"], ["bell", "Bells"], ["coin", "Arcade"], ["bubble", "Bubbles"], ["robot", "Robot"], ["tape", "Low hum"], ["deck", "Joydrome"], ["ps2", "Glass"], ["gb", "Tiny speaker"], ["xbox", "Reactor"]];
function fanfare() {
  if (!prefs.uiSound) return;
  try { ear ??= new AudioContext({ latencyHint: "interactive" }); const t = ear.currentTime; [659, 784, 988, 1319].forEach((f, i) => { const o = ear.createOscillator(), g = ear.createGain(), at = t + i * 0.09; o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(prefs.uiSound * 0.28, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + (i === 3 ? 0.6 : 0.16)); o.connect(g).connect(ear.destination); o.start(at); o.stop(at + 0.7); }); } catch { /* no sound device */ }
}
function musicPage() {
  return [h("h3", {}, "Menu music and sounds"),
    field("Menu music", "Stops by itself when a game starts", h("input", { type: "range", "data-key": "p-music", min: 0, max: 1, step: 0.05, value: prefs.music, oninput: (e) => { prefs.music = +e.target.value; tunes.check(); }, onchange: (e) => setPref("music", +e.target.value) })),
    field("Tune", null, prefChoice("tune", [["auto", "One for each menu style"], ...Object.entries(TUNES).map(([k, t]) => [k, t[0]])])),
    field("Menu sounds", "How loud moving and choosing is", slider("uiSound", 0, 1, 0.05)),
    field("Sound pack", null, choice("p-soundPack", PACKS, prefs.soundPack, (v) => { setPref("soundPack", v); chime("ok"); })),
    h("h4", {}, "Showcase"),
    h("p", { class: "note" }, "When nobody touches anything, Joydrome plays your clips and shows off your games, like a machine in an arcade. Any button brings the menu back."),
    field("Start it after", null, prefChoice("showcase", [["0", "Never"], ["1", "1 minute"], ["3", "3 minutes"], ["5", "5 minutes"], ["10", "10 minutes"], ["20", "20 minutes"]])),
    h("button", { "data-key": "mu-show", onclick: () => { while (layers.length) layers.at(-1).close(true); setTimeout(() => show_.start(), 50); } }, "Start it now")];
}
