"use strict";
/* How good games look on this computer, how they fill the screen, and the
   numbers on screen. Joydrome looks at the computer once and picks a level;
   anything can be changed afterwards, and a console's own settings always win. */

const LEVELS = ["low", "medium", "high", "ultra"];
const LEVEL_NAMES = { low: "Light", medium: "Balanced", high: "High", ultra: "Ultra" };
const CARTS_BETTER = { nes: { fceumm_nospritelimit: "enabled" }, gen: { genesis_plus_gx_no_sprite_limit: "enabled" }, sms: { genesis_plus_gx_no_sprite_limit: "enabled" }, gg: { genesis_plus_gx_no_sprite_limit: "enabled" }, snes: { snes9x_reduce_sprite_flicker: "enabled", snes9x_overclock_superfx: "150%" } };
const TIERS = {
  low: { ps1: { pcsx_rearmed_neon_enhancement_enable: "disabled" }, psp: { ppsspp_internal_resolution: "480x272", ppsspp_texture_anisotropic_filtering: "disabled" }, ps2: { pcsx2_upscale_multiplier: "1x (Native)" },
    n3ds: { citra_resolution_factor: "1" }, vita: { vita3k_resolution_multiplier: "1", vita3k_anisotropic_filtering: "1" }, ps3: { rpcs3_resolution_scale: "75", rpcs3_shader_quality: "low", rpcs3_msaa: "disabled" }, xbox: { xemu_surface_scale: "1" }, x360: { xenia_draw_resolution_scale: "1" } },
  medium: { ps1: { pcsx_rearmed_neon_enhancement_enable: "enabled" }, psp: { ppsspp_internal_resolution: "960x544", ppsspp_texture_anisotropic_filtering: "4x" }, ps2: { pcsx2_upscale_multiplier: "2x", pcsx2_anisotropic_filtering: "4x" },
    n3ds: { citra_resolution_factor: "2" }, vita: { vita3k_resolution_multiplier: "1", vita3k_anisotropic_filtering: "4" }, ps3: { rpcs3_resolution_scale: "100", rpcs3_anisotropic_filter: "4" }, xbox: { xemu_surface_scale: "2", xemu_anisotropic_filtering: "4" }, x360: { xenia_draw_resolution_scale: "1", xenia_anisotropic_filtering: "3" } },
  high: { ...CARTS_BETTER, ps1: { pcsx_rearmed_neon_enhancement_enable: "enabled" }, psp: { ppsspp_internal_resolution: "1920x1088", ppsspp_texture_anisotropic_filtering: "16x" }, ps2: { pcsx2_upscale_multiplier: "4x", pcsx2_anisotropic_filtering: "16x", pcsx2_blending_accuracy: "Medium" },
    n3ds: { citra_resolution_factor: "4" }, vita: { vita3k_resolution_multiplier: "2", vita3k_anisotropic_filtering: "8" }, ps3: { rpcs3_resolution_scale: "150", rpcs3_anisotropic_filter: "16" }, xbox: { xemu_surface_scale: "3", xemu_anisotropic_filtering: "16" }, x360: { xenia_draw_resolution_scale: "2", xenia_anisotropic_filtering: "4" } },
  ultra: { ...CARTS_BETTER, ps1: { pcsx_rearmed_neon_enhancement_enable: "enabled" }, psp: { ppsspp_internal_resolution: "2880x1632", ppsspp_texture_anisotropic_filtering: "16x" }, ps2: { pcsx2_upscale_multiplier: "4x", pcsx2_anisotropic_filtering: "16x", pcsx2_blending_accuracy: "High" },
    n3ds: { citra_resolution_factor: "6" }, vita: { vita3k_resolution_multiplier: "4", vita3k_anisotropic_filtering: "16" }, ps3: { rpcs3_resolution_scale: "200", rpcs3_anisotropic_filter: "16", rpcs3_shader_quality: "ultra" }, xbox: { xemu_surface_scale: "4", xemu_anisotropic_filtering: "16" }, x360: { xenia_draw_resolution_scale: "3", xenia_anisotropic_filtering: "4" } },
};
TIERS.ultra.snes = Object.assign({ snes9x_mode7_hires: "4x" }, CARTS_BETTER.snes);

/* ---------- looking at this computer ---------- */
let machine = null; // { card, cores, level }
function judgeMachine() {
  let card = "";
  try { const g = document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance" }), x = g && g.getExtension("WEBGL_debug_renderer_info"); card = String(g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : ""); const l = g && g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); } catch { /* no graphics driver */ }
  return { card: shortCard(card), cores: navigator.hardwareConcurrency || 4, level: levelOf_(card, navigator.hardwareConcurrency || 4) };
}
const shortCard = (c) => { const m = /ANGLE \([^,]*, (.+?)(?: \(0x[0-9a-f]+\))?(?: Direct3D.*| OpenGL.*|, .*)?\)?$/i.exec(c); return (m ? m[1] : c).replace(/\s*(Direct3D|D3D11|vs_|ps_|OpenGL).*$/i, "").trim() || "Unknown graphics card"; };
function levelOf_(card, cores) {
  const c = card.toLowerCase(); let l;
  if (!c || /swiftshader|llvmpipe|basic render|software/.test(c)) l = 0;
  else if (/rtx\s*(20[78]0|30[789]0|40[6789]0|50[6789]0|[a-z]?[456]\d00)|rx\s*(6[789]\d\d|7[6789]\d\d|90\d\d)|arc.*b5[78]0/.test(c)) l = 3;
  else if (/rtx|gtx\s*(9[78]0|1070|1080|166\d)|titan|rx\s*(5[67]\d\d|6\d\d\d|7\d\d\d|vega)|arc.*[ab]\d{3}|radeon\s*(pro\s*)?w\d{4}|quadro/.test(c)) l = 2;
  else if (/geforce|gtx|rx\s*\d{3}|iris|radeon\s*\(tm\)\s*\d{3}m|radeon\s*\d{3}m|arc|vega|apple|radeon/.test(c)) l = 1;
  else l = /uhd/.test(c) && cores >= 8 ? 1 : 0;
  if (cores < 6) l = Math.min(l, 1); else if (cores < 8) l = Math.min(l, 2); // the newer consoles live on the processor
  return LEVELS[l];
}
const autoLevel = () => (machine ??= judgeMachine()).level;
const levelNow = () => (LEVELS.includes(prefs.quality) ? prefs.quality : autoLevel());
// One step lighter for a console that turned out to be too much.
function tierFor(sys) { const l = levelNow(); return prefs.quality === "auto" && prefs.lighter && prefs.lighter[sys] ? LEVELS[Math.max(0, LEVELS.indexOf(l) - prefs.lighter[sys])] : l; }
function tierOptions(sys, screens) {
  let l = LEVELS.indexOf(tierFor(sys)); if (screens > 1) l = Math.max(0, l - (screens > 2 ? 2 : 1)); // several games at once share the card
  return TIERS[LEVELS[l]][sys] || {};
}
const CAN_QUICK = ["nes", "snes", "sms", "gen"]; // engines that go back to the exact same moment, sound included
const quicker = (sys) => CAN_QUICK.includes(sys) && !(playing && playing.special) && (prefs.quick === "on" || (prefs.quick === "auto" && LEVELS.indexOf(tierFor(sys)) >= 2));
function lighter(game) {
  const sys = game.sys, at = LEVELS.indexOf(tierFor(sys));
  if (prefs.quality !== "auto" || at <= 0 || game.wentLighter || game.tiles.length > 1) return;
  game.wentLighter = true; prefs.lighter = Object.assign({}, prefs.lighter, { [sys]: ((prefs.lighter || {})[sys] || 0) + 1 }); savePrefs();
  const mine_ = prefs.core[sys] || {};
  for (const [k, v] of Object.entries(TIERS[LEVELS[at - 1]][sys] || {})) if (mine_[k] === undefined) for (const t of game.tiles) t.say("O", k + " " + v);
  toast(`${SHORT[sys]} games use the ${LEVEL_NAMES[LEVELS[at - 1]]} level on this computer from now on, so they stay smooth`);
}
function qualityRows() {
  const m = (autoLevel(), machine), eased = Object.keys(prefs.lighter || {}).filter((k) => prefs.lighter[k]);
  return [h("h4", {}, "Quality"),
    field("Quality level", `This computer: ${m.card}, ${m.cores} processor threads. Joydrome suggests ${LEVEL_NAMES[m.level]}.`, choice("p-quality", [["auto", `Automatic (${LEVEL_NAMES[m.level]})`], ...LEVELS.map((l) => [l, LEVEL_NAMES[l]])], prefs.quality, (v) => { prefs.lighter = {}; setPref("quality", v); if (mode === "play") toast("The new level is used the next time a game starts"); })),
    h("p", { class: "note" }, { low: "Games draw at about their original size. For laptops and older computers.", medium: "Sharper than the consoles, with room to spare.", high: "PS2 and PSP at full HD and beyond, PS3 and Xbox above their original size, no missing sprites in older games, and quicker buttons.", ultra: "Everything drawn larger than the screen and shrunk to it, for the cleanest edges. For strong graphics cards." }[levelNow()]),
    eased.length > 0 && field("Made lighter by itself", eased.map((k) => `${SHORT[k]}: ${LEVEL_NAMES[tierFor(k)]}`).join(", "), h("button", { "data-key": "q-reset", onclick: () => setPref("lighter", {}) }, "Try the full level again")),
    field("Quicker buttons", "Shows what your press does one frame sooner than the console could, in NES, SNES, Master System and Genesis games. Applies the next time a game starts.", prefChoice("quick", [["auto", "On at High and Ultra"], ["on", "Always on"], ["off", "Off"]]))].filter(Boolean);
}

/* ---------- filling the screen ---------- */
const FITS = [["fill", "Fill the whole screen"], ["zoom", "Fill it by cutting the edges"], ["shape", "Keep the original shape"]];
const TWO = { nds: 1, n3ds: 1 };
const fitFor = (sys) => (prefs.fitOf || {})[sys] || (TWO[sys] ? "shape" : prefs.fit); // two stacked screens would be stretched beyond use
function fitChoice(sys) {
  if (!sys) return prefChoice("fit", FITS);
  return choice("ft-" + sys, [["", TWO[sys] ? "Keep the original shape" : "Same as everywhere"], ...FITS.filter(([k]) => !TWO[sys] || k !== "shape")], (prefs.fitOf || {})[sys] || "", (v) => { const f = Object.assign({}, prefs.fitOf); if (v) f[sys] = v; else delete f[sys]; setPref("fitOf", f); });
}
const NO_CUT = [0, 0, 1, 1];
function shapeTile(t, fit, a) {
  const c = t.canvas, cut = t.cut, real = cut ? a * (cut[2] / cut[3]) : a, how = cut ? prefs.bars : fit;
  c.dataset.fit = how === "stretch" ? "fill" : how; c.style.setProperty("--ar", how === "shape" ? a : real);
  // No use in moving more pixels than the screen has.
  const k = Math.min(devicePixelRatio || 1, 2), W = t.el.clientWidth * k, H = t.el.clientHeight * k; if (!W || !H) return;
  const w = Math.min(4096, Math.round(Math.max(W, H * a) * (cut ? 1 / cut[3] : 1))), hh = Math.min(4096, Math.round(w / a)), key = w + "x" + hh;
  if (t.asked_ !== key && t.info) { const b = new DataView(new ArrayBuffer(4)); b.setUint16(0, w, true); b.setUint16(2, hh, true); if (t.say("Z", b.buffer)) t.asked_ = key; }
}
// Some games draw black bars into their own picture. If you want those gone,
// this finds them once and then keeps to it: nothing that happens in the game
// changes the picture again. What it found is remembered for each game.
const barsIn = (id) => { const b = (prefs.barsOf || {})[id]; return Array.isArray(b) && b[0] > 0 && b[1] > 0.4 && b[0] + b[1] < 1 ? [0, b[0], 1, b[1]] : null; };
function findBars(t) {
  const off = prefs.bars === "keep" || t.game.tiles.length > 1 || TWO[t.game.sys];
  if (off) { if (t.cut) { t.cut = null; t.game.layout(); } t.looks = null; return; }
  if (t.cut) return;
  const id = t.game.g.id, known = barsIn(id);
  if (known) { t.cut = known; t.game.layout(); return; }
  const now = performance.now(); if (now - (t.lookedAt || 0) < 350) return; t.lookedAt = now;
  const { w, h: hh, px, fmt } = t.last, two = px instanceof Uint16Array, up = fmt === 2, N_ = 48;
  const lit = (x, y) => { const i = y * w + x; return two ? (px[i] & 0xF7DE) !== 0 : px[i * 4] > 5 || px[i * 4 + 1] > 5 || px[i * 4 + 2] > 5; };
  const row = (y) => { let n = 0, left = false, right = false; for (let k = 0; k < N_; k++) if (lit(Math.floor((k + 0.5) * w / N_), y)) { n++; if (k < N_ / 3) left = true; if (k >= N_ * 2 / 3) right = true; } return { n, wide: left && right && n >= N_ * 0.4 }; };
  const most = Math.floor(hh * 0.27); let a = 0, b = 0;
  while (a < most && !row(a).n) a++; while (b < most && !row(hh - 1 - b).n) b++;
  if (a >= most && b >= most) return; // a dark moment says nothing
  const in_ = Math.max(2, Math.round(hh * 0.008)), looks = (t.looks ??= []);
  looks.push({ top: up ? b : a, low: up ? a : b, wide: row(Math.min(hh - 1, a + in_)).wide && row(Math.max(0, hh - 1 - b - in_)).wide }); if (looks.length > 10) looks.shift();
  if (looks.length < 10) return;
  // The bars are what stayed black in all of them, with a picture as wide as
  // the screen right next to it. A logo on black does not count.
  const top = Math.min(...looks.map((l) => l.top)), low = Math.min(...looks.map((l) => l.low)), tight = looks.filter((l) => l.wide && l.top - top <= 2 && l.low - low <= 2).length;
  if (top < hh * 0.04 || low < hh * 0.04 || top > hh * 0.26 || low > hh * 0.26 || Math.abs(top - low) > hh * 0.02 + 2 || tight < 4) return;
  const cut = [(top + 1) / hh, 1 - (top + low + 2) / hh];
  prefs.barsOf = Object.assign({}, prefs.barsOf, { [id]: cut }); savePrefs();
  t.looks = null; t.cut = [0, cut[0], 1, cut[1]]; t.game.layout(); for (const l of layers) l.render();
}
// Forget what was found, for this game or for all of them, and look again.
function lookForBars() {
  const id = playing && PD && PD.native ? playing.game.id : null, all = Object.assign({}, prefs.barsOf); if (id) delete all[id];
  prefs.barsOf = id ? all : {}; savePrefs();
  if (id) for (const t of PD.tiles) { t.cut = null; t.looks = null; } if (id) PD.layout();
  toast(id ? "Looking again. It takes a few seconds of play." : "Joydrome looks again the next time you play"); for (const l of layers) l.render();
}
const barRows = () => [field("Black bars inside a game", "Some games draw their own, such as The Evil Within. Joydrome finds them once and then keeps the picture that way until you change it. Zooming hides part of the sides.", prefChoice("bars", [["keep", "Leave them"], ["zoom", "Zoom them away"], ["stretch", "Stretch them away"]])),
  prefs.bars !== "keep" && Object.keys(prefs.barsOf || {}).length > 0 && field("Not cut in the right place?", playing && barsIn(playing.game.id) ? "The bars of this game are found and locked" : null, h("button", { "data-key": "bars-again", onclick: lookForBars }, "Find the bars again"))];

/* ---------- numbers on the screen ---------- */
const stats = {
  on: false, gaps: [], bytes: 0,
  beat(t, n) { if (t.n !== 1) return; const now = performance.now(); if (this.last) { this.gaps.push(now - this.last); if (this.gaps.length > 600) this.gaps.shift(); } this.last = now; this.bytes += n; },
  check() {
    const want = prefs.stats !== "off" && mode === "play" && PD && PD.native, el = $("#stats");
    if (!want) { if (this.on) { this.on = false; clearInterval(this.timer); el.hidden = true; el.replaceChildren(); } return; }
    el.dataset.at = prefs.statsAt; el.dataset.kind = prefs.stats;
    if (this.on) return;
    this.on = true; this.gaps = []; this.last = 0; this.bytes = 0; this.was = null; el.hidden = false; this.timer = setInterval(() => this.draw(), 500);
  },
  draw() {
    if (!PD || !PD.native || !PD.tiles[0]) return;
    const t = PD.tiles[0], now = performance.now(), s = { at: now, steps: t.steps, drawn: t.drawn || 0, bytes: this.bytes }, w = this.was; this.was = s;
    if (!w || PD.paused) return;
    const sec = (s.at - w.at) / 1000, fps = (s.steps - w.steps) / sec, own = (s.drawn - w.drawn) / sec, el = $("#stats"), full = PD.tiles[0].fps || 60, near_ = (v) => (Math.abs(v - full) < 2.5 ? full : v);
    this.shown = this.shown === undefined ? fps : this.shown + (fps - this.shown) * 0.5;
    const n = Math.round(near_(this.shown)), cls = n >= full * 0.97 ? "good" : n >= full * 0.85 ? "fair" : "poor";
    const rows = [h("b", { class: cls }, `${n} FPS`)];
    if (prefs.stats === "full") {
      const g = [...this.gaps].sort((a, b) => b - a), low = g.length > 60 ? 1000 / (g.slice(0, Math.max(1, Math.round(g.length / 100))).reduce((a, b) => a + b, 0) / Math.max(1, Math.round(g.length / 100))) : 0, l = t.last || {};
      const row = (k, v) => h("span", {}, h("i", {}, k), h("em", {}, v));
      rows.push(row("New pictures", `${Math.round(own)} a second`), row("Speed", Math.round((fps / full) * 100) + "%"), row("Slowest moments", low ? `${Math.round(Math.min(full, low))} FPS` : "measuring"), row("Engine work", (t.spent / 1000).toFixed(1) + " ms"),
        row("Picture", `${l.w || 0} x ${l.h || 0}`), row("Screen", `${t.canvas.width} x ${t.canvas.height}, ${Math.round(1000 / PD.refresh)} Hz`), row("Quality", LEVEL_NAMES[PD.tier] || ""), h("canvas", { width: 240, height: 44, "data-key": "sg" }));
    }
    const old = el.querySelector("canvas"); el.replaceChildren(...rows); if (old && el.lastChild.nodeName === "CANVAS") el.lastChild.replaceWith(old);
    const c = el.querySelector("canvas"); if (c) this.graph(c);
  },
  graph(c) { // how long each picture took; a flat line is a smooth game
    const g = c.getContext("2d"), l = this.gaps.slice(-120), aim = 1000 / (PD.tiles[0].fps || 60); g.clearRect(0, 0, 240, 44); g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, 44 - 14, 240, 1);
    l.forEach((v, i) => { const k = Math.min(44, (v / aim) * 14); g.fillStyle = v < aim * 1.4 ? "#45c19c" : v < aim * 2.4 ? "#e6b455" : "#ff5d5d"; g.fillRect(i * 2, 44 - k, 2, k); });
  },
};
setInterval(() => stats.check(), 400);
const statsRows = () => [h("h4", {}, "Numbers on screen"), field("Show while playing", HAND ? "" : `${keyFor("play", "stats")} on the keyboard switches between them`, prefChoice("stats", [["off", "Nothing"], ["fps", "Only the FPS"], ["full", "Everything"]])),
  field("Where", null, prefChoice("statsAt", [["bl", "Bottom left"], ["br", "Bottom right"], ["tr", "Top right"], ["tl", "Top left"]]))];
const nextStats = () => { const l = ["off", "fps", "full"]; setPref("stats", l[(l.indexOf(prefs.stats) + 1) % 3]); stats.check(); };
