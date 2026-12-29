"use strict";
/* PALEWICK on its own: the picture, the sound, the buttons and the save. © 2026 Alier Vega-Morales. */
const J = window.parent !== window && window.parent.WebHost, $ = (q) => document.querySelector(q), scr = $("#scr"), sx = scr.getContext("2d", { alpha: false }), glow = $("#glow").getContext("2d", { alpha: false }), small = document.createElement("canvas"); small.width = 320; small.height = 240; const st = small.getContext("2d");
const B = { sel: 1, l3: 2, r3: 4, start: 8, up: 16, right: 32, down: 64, left: 128, lt: 256, rt: 512, lb: 1024, rb: 2048, y: 4096, b: 8192, a: 16384, x: 32768 };
let m, img, cards = {}, paused = false, last = 0, owed = 0, frames = 0, dirty = 0, ctx = null, node = null, gain = null, loud = 1, sent = 0;
const mem = () => new Uint8Array(m.memory.buffer);
/* ---- the save: 1024 small pieces, only the used ones are kept ---- */
function card(n) { if (cards[n]) return cards[n]; const b = new Uint8Array(128); if (n === 0) { b[0] = 77; b[1] = 67; } else if (n < 16) { b[0] = 0xA0; b[8] = b[9] = 255; b[127] = 0xA0; } return b; }
const env = { card_get(n, p) { mem().set(card(n), p); return 0; }, card_put(n, p) { cards[n] = mem().slice(p, p + 128); if (!dirty) dirty = performance.now(); return 0; } };
const t64 = (u) => btoa(String.fromCharCode(...u)), f64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function flush() { if (!dirty) return; dirty = 0; const o = {}; for (const k in cards) o[k] = t64(cards[k]); if (J) J.save("card", JSON.stringify(o)); }
/* ---- sound ---- */
async function speaker() { try { ctx = new AudioContext({ sampleRate: 44100, latencyHint: "interactive" }); await ctx.audioWorklet.addModule("speaker.js"); node = new AudioWorkletNode(ctx, "speaker", { outputChannelCount: [2] }); gain = ctx.createGain(); gain.gain.value = loud; node.connect(gain); gain.connect(ctx.destination); } catch (e) { console.warn("no sound", e); ctx = null; } }
const wake = () => { if (ctx && ctx.state !== "running" && !document.hidden) ctx.resume().catch(() => {}); }; for (const t of ["pointerdown", "touchend", "keydown"]) addEventListener(t, wake, true);
function hear(quiet) { if (!node || ctx.state !== "running") return; const nowAt = Math.round(ctx.currentTime * 44100); if (sent < nowAt) sent = nowAt; const n = Math.min(2048, Math.round(44100 * 0.06) - (sent - nowAt)); if (n < 64) return; const a = quiet ? new Float32Array(n * 2) : new Float32Array(m.memory.buffer, m.sound(n), n * 2).slice(); sent += n; node.port.postMessage(a, [a.buffer]); }
/* ---- buttons on the glass ---- */
// name, words, from which corner, x and y from there, size; all in points for a phone lying down
const ITEMS = [["stick", "", "l", 78, 86, 124], ["a", "Use", "r", 45, 50, 62], ["x", "Hit", "r", 113, 76, 70], ["b", "Dodge", "r", 46, 122, 56], ["y", "Bag", "r", 112, 148, 54], ["rb", "Aim", "r", 46, 188, 54], ["lt", "Heal", "l", 45, 190, 50], ["lb", "Gun", "l", 105, 190, 50], ["r3", "Light", "tr", 42, 72, 50], ["sel", "Map", "tr", 104, 24, 50], ["start", "Menu", "tr", 42, 24, 54]];
const NAME = { rb: "RB", lt: "LT", lb: "LB", r3: "", sel: "", start: "", a: "A", b: "B", x: "X", y: "Y" }, WIDE = new Set(["sel", "start", "r3"]);
let place = {}, alpha = 0.75, list = [], stick = { x: 0, y: 0 }, held = {}, fixing = null; const touch = $("#touch"), way = () => (innerHeight > innerWidth ? "tall" : "wide"), safe = () => (J ? J.safe() : [0, 0, 0, 0]);
const size = () => (innerHeight > innerWidth ? Math.min(1.35, innerWidth / 390) : Math.max(0.82, Math.min(1.25, innerHeight / 390)));
function usual() { const [t, r, b, l] = safe(), W = innerWidth, H = innerHeight, tall = H > W, k = size(); return ITEMS.map(([id, word, c, x, y, s]) => { if (tall && c === "tr") { x = id === "start" ? 44 : id === "sel" ? 108 : 172; y = 246; c = "r"; } const w = (WIDE.has(id) ? s * 1.05 : s) * k, h = (WIDE.has(id) ? 34 : s) * k; return { id, word, name: word || "Stick", w, h, s: 1, stay: id === "start", x: c === "l" ? l * (tall ? 1 : 0.55) + x * k : W - r * (tall ? 1 : 0.55) - x * k, y: c === "tr" ? t + y * k + 6 : H - Math.max(b, 8) - y * k }; }); }
function lay() {
  const [t, r, b, l] = safe(), W = innerWidth, H = innerHeight, on = touching(), tall = H > W; let w, h; if (tall) { w = Math.min(W, (H - t - (on ? 44 + 280 * size() : 0)) * 4 / 3); } else { w = Math.min(W, H * 4 / 3); if (on) w = Math.min(w, Math.max(W * 0.6, W - 2 * (152 * size() + Math.max(l, r) * 0.55))); } h = w * 0.75;
  const d = Math.min(devicePixelRatio || 1, 3), n = Math.max(1, Math.ceil(w * d / 320)); if (scr.width !== 320 * n) { scr.width = 320 * n; scr.height = 240 * n; } sx.imageSmoothingEnabled = false; Object.assign(scr.style, { width: w + "px", height: h + "px", left: (W - w) / 2 + "px", top: (tall && on ? t + 44 : (H - h) / 2) + "px" });
  Object.assign($("#home").style, { left: Math.max(l, 6) + "px", top: Math.max(t, 4) + "px" }); touch.hidden = !on; list = usual(); const mine = place[way()]; if (mine) for (const i of list) { const q = mine[i.id]; if (q) { i.x = q.x * W; i.y = q.y * H; i.s = q.s; i.off = q.off; } }
  touch.style.setProperty("--a", alpha); touch.replaceChildren(...list.map((i) => { const e = i.el = document.createElement("div"); e.className = "b" + (WIDE.has(i.id) ? " p" : ""); if (i.id === "stick") { const k = i.knob = document.createElement("div"); k.className = "b"; Object.assign(k.style, { left: "50%", top: "50%", width: "42%", height: "42%" }); e.append(k); } else { if (NAME[i.id]) { const q = document.createElement("b"); q.textContent = NAME[i.id]; e.append(q); } e.append(i.word); } show(i); return e; })); if (J && w) redraw();
}
function show(i) { Object.assign(i.el.style, { left: i.x + "px", top: i.y + "px", width: i.w * i.s + "px", height: i.h * i.s + "px", fontSize: Math.max(11, Math.min(i.w, i.h * 1.6) * i.s * 0.2) + "px", display: i.off ? "none" : "" }); }
const can = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0, touching = () => can && !(J && J.held()); let wasTouching = null;
const fingers = new Map();
function hit(x, y, free) { let b = null, bd = 1e9; for (const i of list) { if (i.off) continue; const d = Math.hypot(Math.max(0, Math.abs(x - i.x) - i.w * i.s / 2), Math.max(0, Math.abs(y - i.y) - i.h * i.s / 2)) + Math.hypot(x - i.x, y - i.y) * 0.1; if (d < bd) bd = d, b = i; } return b && bd < (b.id === "stick" ? 34 : 16) ? b : null; }
function feel() { held = {}; stick.x = stick.y = 0; const on = new Set(); for (const f of fingers.values()) { if (!f.i) continue; on.add(f.i); if (f.i.id === "stick") { const R = f.i.w * f.i.s / 2; let x = (f.x - f.i.x) / R, y = (f.y - f.i.y) / R; const d = Math.hypot(x, y); if (d > 1) x /= d, y /= d; stick.x = d < 0.18 ? 0 : x; stick.y = d < 0.18 ? 0 : y; if (d > 0.92) held.rt = 1; } else held[f.i.id] = 1; } for (const i of list) { i.el.classList.toggle("on", on.has(i) && i.id !== "stick"); if (i.knob) { i.knob.style.left = 50 + stick.x * 32 + "%"; i.knob.style.top = 50 + stick.y * 32 + "%"; } } }
touch.addEventListener("pointerdown", (e) => { e.preventDefault(); try { touch.setPointerCapture(e.pointerId); } catch { /* gone */ } fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, i: hit(e.clientX, e.clientY) }); feel(); });
touch.addEventListener("pointermove", (e) => { const f = fingers.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (!f.i || f.i.id !== "stick") { const i = hit(f.x, f.y); if (i && i.id !== "stick") f.i = i; } feel(); });
for (const t of ["pointerup", "pointercancel"]) touch.addEventListener(t, (e) => { fingers.delete(e.pointerId); feel(); });
document.addEventListener("touchmove", (e) => { if (!fixing) e.preventDefault(); }, { passive: false }); document.addEventListener("contextmenu", (e) => e.preventDefault());
$("#home").onclick = () => J && J.menu && J.menu(); if (J && J.hand === false) $("#home").hidden = true;
function arrangeThem() { if (fixing) return; fixing = 1; touch.hidden = false; const keep = () => { const o = {}; for (const i of list) o[i.id] = { x: i.x / innerWidth, y: i.y / innerHeight, s: i.s, off: !!i.off }; return o; }; game.setPaused(true); arrange({ dim: 0.35, items: list, safe: safe(), alpha: { get: () => alpha, set: (v) => { alpha = v; touch.style.setProperty("--a", v); } }, put: show, reset() { delete place[way()]; lay(); fixed = false; return list; }, done() { if (fixed) place[way()] = keep(); fixing = null; if (J) J.save("buttons", JSON.stringify({ place, alpha })); game.setPaused(false); lay(); } }); fixed = true; }
let fixed = false;
/* ---- controllers, keys and the mouse ---- */
const PADMAP = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "sel", "start", "l3", "r3", "up", "down", "left", "right"], keys = new Set();
// The same numbers as in Joydrome's key settings, which can change every one of them.
const SAYS = { 0: "a", 8: "b", 1: "x", 9: "y", 10: "lb", 11: "rb", 12: "lt", 13: "rt", 15: "r3", 2: "sel", 3: "start" }, KEYS = { 19: ["KeyW", "ArrowUp"], 18: ["KeyS", "ArrowDown"], 17: ["KeyA", "ArrowLeft"], 16: ["KeyD", "ArrowRight"], 0: ["KeyE"], 1: ["KeyJ", "Mouse0"], 11: ["KeyK", "Mouse2"], 8: ["Space"], 13: ["ShiftLeft"], 10: ["KeyR"], 12: ["KeyH"], 9: ["KeyQ", "KeyB"], 15: ["KeyF"], 2: ["KeyM"], 3: ["Enter"] };
const keysNow = () => (J && J.keys ? J.keys() : KEYS), down = (k, id) => (k[id] || []).some((c) => keys.has(c)), used = (c) => Object.values(keysNow()).some((l) => l.includes(c));
addEventListener("keydown", (e) => { if (e.code === "Escape") { e.preventDefault(); return J && J.menu && J.menu(); } if (e.ctrlKey || e.metaKey) return; if (used(e.code)) { e.preventDefault(); keys.add(e.code); } }); addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && !fixing && !e.target.closest("#home,.b") && used("Mouse" + e.button)) keys.add("Mouse" + e.button); }); addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") for (const c of ["Mouse0", "Mouse1", "Mouse2"]) keys.delete(c); }); addEventListener("mousemove", (e) => { if (J && J.mouse) J.mouse(e.clientX, e.clientY); });
const dead = (v) => (Math.abs(v || 0) < 0.22 ? 0 : v);
// Everybody at this device has a place: the first is for the keys, the glass and whichever controller is used first. Another controller only
// comes in when somebody presses Start on it (or A where the game asks who is playing), so one that just lies there never takes your place.
const places = [{ pad: null }], resting = new Set(); let asking = false;
const some = (p) => p.buttons.some((q) => q.pressed || q.value > 0.5) || [0, 1, 2, 3].some((i) => Math.abs(p.axes[i] || 0) > 0.6), press = (p, i) => !!(p.buttons[i] && p.buttons[i].pressed);
async function comeIn(p, b) { asking = true; try { if (J && J.join) await J.join(p.index); } finally { asking = false; } if (places.some((s) => s.pad === p.index) || !padsNow().some((q) => q.index === p.index)) return; const s = places.find((x) => x.pad === null) || (places.length < 4 && {}); if (!s) return; s.pad = p.index; s.tap = 14; s.with = b; if (!places.includes(s)) places.push(s); }
const padsNow = () => (J ? J.pads() : [...navigator.getGamepads()]).filter((p) => p && p.connected);
function read() { // one entry for each person at this device
  const g = padsNow(), by = (i) => g.find((p) => p.index === i);
  for (const s of places) if (s.pad !== null && !by(s.pad)) { const t = J && J.twin ? J.twin(s.pad) : null; s.pad = t !== null && by(t) && !places.some((x) => x.pad === t) ? t : null; }
  for (const p of g) { if (places.some((s) => s.pad === p.index)) continue; if (!some(p)) { resting.add(p.index); continue; } const fresh = resting.delete(p.index); if (places[0].pad === null) { places[0].pad = p.index; continue; } if (!fresh || asking) continue; const setup = !game.mp && m.where() === 1; if (press(p, 9) && !press(p, 8)) comeIn(p, B.start); else if (setup && press(p, 0)) comeIn(p, B.a); }
  const out = places.map((s, k) => { const p = s.pad === null ? null : by(s.pad); if (!p) return k ? null : [0, 0, 0, 0, 0]; let b = 0; PADMAP.forEach((n, i) => { const q = p.buttons[i]; if (q && (q.pressed || q.value > 0.35)) b |= B[n]; }); if (b & B.sel && b & B.start) b = 0; if (s.tap > 0) b = --s.tap < 8 && s.tap > 2 ? s.with : 0; return [b, dead(p.axes[0]), dead(p.axes[1]), dead(p.axes[2]), dead(p.axes[3])]; });
  const f = out[0]; for (const k in held) f[0] |= B[k]; if (stick.x || stick.y) { f[1] = stick.x; f[2] = stick.y; } if (keys.size) { const q = keysNow(); for (const id in SAYS) if (down(q, id)) f[0] |= B[SAYS[id]]; const kx = down(q, 16) - down(q, 17), ky = down(q, 18) - down(q, 19); if (kx || ky) { f[1] = kx; f[2] = ky; } } return out;
}
// The name over somebody's head is the one of their account. Without one the game's own name stays.
const plain = (n) => String(n || "").normalize("NFKD").replace(/[^ -~]/g, "").trim().slice(0, 20);
function nick(k) { const s = places[k]; if (!J || !s) return ""; const q = J.person && s.pad !== null ? J.person(s.pad) : null; return plain(k === 0 && !(q && q.as) ? (J.names() || [])[0] : q ? q.name : ""); }
function names() { const l = game.mp ? game.mp.nicks : [0, 1, 2, 3].map(nick), at = m.nicks(), u = mem(); for (let i = 0; i < 4; i++) { const n = plain(l[i]); for (let c = 0; c < 21; c++) u[at + i * 21 + c] = c < 20 && c < n.length ? n.charCodeAt(c) : 0; } }
const IDS = [[0, 14], [1, 15], [2, 0], [3, 3], [4, 4], [5, 6], [6, 7], [7, 5], [8, 13], [9, 12], [10, 10], [11, 11], [12, 8], [13, 9], [14, 1], [15, 2]];
function give(l) {
  game.players = l.length; if (game.mp) return l.forEach((p, k) => { const o = {}; p ||= [0, 0, 0, 0, 0]; for (const [id, bit] of IDS) if (p[0] >> bit & 1) o[id] = 1; for (let i = 0; i < 4; i++) { o[16 + i * 2] = Math.max(0, p[i + 1]) * 32767; o[17 + i * 2] = Math.max(0, -p[i + 1]) * 32767; } game.mp.local(k, o); });
  const d = new DataView(m.memory.buffer, m.seats(), 32); for (let i = 0; i < 4; i++) { const p = l[i]; d.setUint8(i * 8, p ? 1 : 0); d.setUint8(i * 8 + 1, 1); d.setUint16(i * 8 + 2, p ? p[0] : 0, true); const s = (k) => (p ? Math.round(Math.max(-1, Math.min(1, p[k])) * 127) : 0); d.setInt8(i * 8 + 4, s(3)); d.setInt8(i * 8 + 5, s(4)); d.setInt8(i * 8 + 6, s(1)); d.setInt8(i * 8 + 7, s(2)); }
}
/* ---- each picture ---- */
function redraw() { if (!m) return; const p = m.picture(); if (!img || img.data.buffer !== m.memory.buffer) img = new ImageData(new Uint8ClampedArray(m.memory.buffer, p, 320 * 240 * 4), 320, 240); st.putImageData(img, 0, 0); sx.drawImage(small, 0, 0, scr.width, scr.height); if (frames % 6 === 0 || paused) glow.drawImage(small, 0, 0, 16, 12); }
function loop(t) {
  requestAnimationFrame(loop); if (touching() !== wasTouching) { wasTouching = touching(); fingers.clear(); lay(); feel(); } const dt = Math.min(100, t - last); last = t; if (dirty && t - dirty > 700) flush(); if (paused && !game.mp) { hear(true); return; }
  owed += dt * 0.06; let n = Math.floor(owed + 0.02); if (Math.abs(owed - 1) < 0.12) n = 1, owed = 1; owed -= n; if (n <= 0) return; n = Math.min(n, 6); give(paused ? places.map((s, k) => (k && s.pad === null ? null : [0, 0, 0, 0, 0])) : read()); names();
  if (game.mp) { game.mp.before(n); for (let i = 0; i < n; i++) m.step(1); } else m.step(Math.min(n, 4)); frames += n; hear(false); redraw();
}
const tile = {
  get frames() { return frames; }, async ask(k, d) { const at = m.box(); if (k === "X") return "1"; if (k === "J") { const v = new DataView(d.buffer, d.byteOffset), a = v.getUint32(0, true), n = v.getUint32(4, true); return mem().slice(at + a, at + a + n).buffer; } if (k === "S") return mem().slice().buffer; if (k === "L") { if (d.length !== mem().length) return "0"; mem().set(d); return "1"; } },
  say(k, d) { if (k === "P") mem().set(d.subarray(4), m.box() + new DataView(d.buffer, d.byteOffset).getUint32(0, true)); },
};
/* ---- with others ---- */
const wait = (t) => { $("#wait").textContent = t; $("#wait").hidden = !t; };
let over = false; const gone = (t) => { if (over) return; over = true; if (J) { J.quit(); J.toast(t); } };
// The room and the turns belong together; whatever arrives before the turns are ready waits for them.
function seat() {
  let l = null; const early = [], to = (k) => (...a) => (l ? l[k](...a) : early.push([k, ...a])), r = J.room({ join: (p) => { if (r.host) to("joined")(p); }, leave: (p) => { if (p.host) return gone(`${p.name} closed the game`); if (r.host) to("left")(p); else J.toast(`${p.name} left`); }, msg: to("msg"), bytes: to("bytes"), big: to("big"), progress: (k) => { if (!l || !l.inside) wait(`Getting the game from the host, ${Math.round(k * 100)}%`); } });
  return { r, async go(host) { const q = new Lockstep(game, r, host); q.tile = tile; if (host) await q.begin(tile); else q.opened = () => wait(""); l = game.mp = q; for (const [k, ...a] of early.splice(0)) await l[k](...a); if (J.joined) J.joined(r); } };
}
async function make(open) { if (game.mp) return; const s = seat(); try { await s.r.create(open, 4); await s.go(true); } catch (e) { s.r.close(); throw e; } }
async function enter(how) {
  const s = seat(); wait(how.quick ? "Looking for others" : "Connecting"); try { const q = how.quick ? await s.r.quick(4) : (await s.r.enter(how.code), "joined"); await s.go(q === "opened"); if (q === "opened") { wait(""); J.toast("Nobody else is waiting right now. Your game is open, and others can join while you play"); } } catch (e) { s.r.close(); gone(e.message); }
}
const game = { mp: null, tile, nick, places, players: 1, bare: true, make, says: (t) => J && J.toast(t), gone, setPaused(v) { paused = !!v || !!fixing; keys.clear(); fingers.clear(); feel(); }, setVolume(v) { loud = v * v; if (gain) gain.gain.value = loud; }, flush, arrange: can ? arrangeThem : null, close() { over = true; if (game.mp) game.mp.close(); flush(); if (ctx) ctx.close().catch(() => {}); } }; window.pale = game;
(async () => {
  const [wasm, c, b] = await Promise.all([fetch("palewick.wasm").then((r) => r.arrayBuffer()), J ? J.load("card") : null, J ? J.load("buttons") : null]); try { const o = JSON.parse(c || "{}"); for (const k in o) cards[k] = f64(o[k]); } catch { cards = {}; } try { const o = JSON.parse(b || "{}"); place = o.place || {}; alpha = o.alpha || alpha; } catch { /* the usual places */ }
  m = (await WebAssembly.instantiate(wasm, { env })).instance.exports; m.boot(); addEventListener("resize", () => { fingers.clear(); lay(); }); lay(); speaker(); last = performance.now(); requestAnimationFrame(loop); if (J) { J.ready(game); const st = J.start && J.start(); if (st && (st.quick || st.code)) await enter(st); else if (st && st.make) try { await make(false); } catch (e) { J.toast(e.message); } }
})().catch((e) => { console.error(e); if (J) J.failed("PALEWICK could not start: " + e.message); });
