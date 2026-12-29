"use strict";
/* Buttons on the glass for phones and tablets. They show while a game runs on
   this screen, follow the console that is playing, and leave as soon as a
   controller is there. Games of our own that draw the whole window bring theirs. */

const PSY = { cross: '<path d="M7 7l10 10M17 7L7 17"/>', circle: '<circle cx="12" cy="12" r="6"/>', square: '<path d="M6.500 6.500h11v11h-11z"/>', triangle: '<path d="M12 6l6.500 11h-13z"/>' };
const four = (b, r, l, t) => [["dn", ...b], ["rt", ...r], ["lt", ...l], ["up", ...t]];
const PS4 = four([0, "cross", "#7db4ff"], [8, "circle", "#ff8a8a"], [1, "square", "#f0a4dc"], [9, "triangle", "#7fe0b8"]), NIN = four([0, "B"], [8, "A"], [1, "Y"], [9, "X"]), AB = [["b", 0, "B"], ["a", 8, "A"]];
const GLASS = { // face buttons as [place, number, label, color], shoulders, sticks, and the two in the middle
  ps1: { face: PS4, top: [[12, "L2"], [10, "L1"], [11, "R1"], [13, "R2"]], sticks: 2 }, psp: { face: PS4, top: [[10, "L"], null, null, [11, "R"]], sticks: 1 },
  nes: { face: AB }, gb: { face: AB }, gbc: { face: AB }, gba: { face: AB, top: [[10, "L"], null, null, [11, "R"]] },
  snes: { face: NIN, top: [[10, "L"], null, null, [11, "R"]] }, nds: { face: NIN, top: [[10, "L"], null, null, [11, "R"]] },
  sms: { face: [["b", 0, "1"], ["a", 8, "2"]], mid: [null, [3, "Pause"]] }, gg: { face: [["b", 0, "1"], ["a", 8, "2"]], mid: [null, [3, "Start"]] },
  gen: { face: [["g0", 1, "A"], ["g1", 0, "B"], ["g2", 8, "C"], ["g3", 10, "X"], ["g4", 9, "Y"], ["g5", 11, "Z"]], mid: [[2, "Mode"], [3, "Start"]] },
  a26: { face: [["a", 0, "Fire"]], mid: [[2, "Select"], [3, "Reset"]] }, a78: { face: [["b", 0, "1"], ["a", 8, "2"]], mid: [[2, "Select"], [3, "Pause"]] },
};
const glass = { el: null, on: HAND, parts: [], held: new Map(), out: {}, key: "", shown: false, peek: 0 };
const glassSys = () => (glass.edit ? glass.edit : mode === "play" && playing ? (PD && PD.web ? "" : playing.game.system) : mode === "guest" && visiting && visiting.role !== "watch" ? (GLASS[visiting.system] ? visiting.system : "ps1") : "");
const glassOn = () => !!glass.edit || (glass.on && !pads.size && !!GLASS[glassSys()]);
const glassWay = () => glassSys() + (turn.H() > turn.W() ? "-tall" : "-wide"); // where the player put the buttons, for each console and each way of holding it
const UP_ = ([t, r, b, l]) => { const wide = innerWidth > innerHeight; return wide && t > 30 && l < 1 && r < 1 ? [0, t, Math.min(b, 21), t] : !wide && t < 1 && Math.max(l, r) > 30 ? [Math.max(l, r), 0, Math.max(b, 21), 0] : [t, r, b, l]; }; // some phones go on telling how it was before they were turned
function safeEdges() { return turn.on ? turn.edges() : UP_(turn.raw()); }

// Held upright, the picture goes to the top and the buttons get the rest.
function glassFrame(el) {
  if (HAND || !glassOn() || turn.W() >= turn.H() || !PD || PD.native) return false; // phones and tablets are always wide
  const [t] = safeEdges(), a = PD.aspect && mode === "play" ? PD.aspect() : 4 / 3, w = Math.min(innerWidth, (innerHeight * 0.56) * a);
  Object.assign(el.style, { position: "absolute", top: t + "px", left: (innerWidth - w) / 2 + "px", width: w + "px", height: Math.round(w / a) + "px" }); glass.pic = [(innerWidth - w) / 2, t, w, w / a]; return true;
}
function glassLay(plain) {
  const sys = glassSys(), c = GLASS[sys], el = glass.el, W = turn.W(), H = turn.H(), [st, sr, sb, sl] = safeEdges(), tall = H > W, zoom = prefs.glassSize || 1, sticks = c.sticks && prefs.glassSticks !== "off" ? c.sticks : 0;
  if (glass.edit && !PD) glass.pic = [0, st, W, W * 0.75];
  const u0 = Math.min(tall ? Math.min(W / 9.6, H / 19) : Math.min(H / 9.4, W / 19.5), 62), own = plain ? {} : (prefs.glassMap || {})[glassWay()] || {}, spot = (key, x, y, w, hh) => { const o = own[key]; if (!o) return [x, y, w, hh, 1, false]; return [o.x < 0 ? -o.x * u0 : W - o.x * u0, o.y < 0 ? -o.y * u0 : H - o.y * u0, w * o.s, hh * o.s, o.s, !!o.off]; }, keep = (key, name, e, p, s, off, stay) => { p.key = key; p.name = name; p.s = s; p.off = off; p.stay = stay; if (off && !glass.edit) e.hidden = true; else glass.parts.push(p); };
  el.replaceChildren(); glass.parts = []; glass.held.clear(); glass.out = {}; el.style.setProperty("--ga", prefs.glassAlpha ?? 0.6);
  const u = Math.min(tall ? Math.min(W / 9.6, H / 19) : Math.min(H / 9.4, W / 19.5), 62) * zoom, add = (cls, x, y, w, hh, kids) => { const e = h("div", { class: cls, style: `left:${x}px;top:${y}px;width:${w}px;height:${hh}px` }, kids); el.append(e); return e; };
  const btn = (id, x, y, w, hh, t, color, act) => { const key = act || "b" + id; let s, off; [x, y, w, hh, s, off] = spot(key, x, y, w, hh); const e = add("gb" + (w > hh ? " pill" : ""), x, y, w, hh, PSY[t] ? svg(PSY[t], "0 0 24 24") : t); if (color) e.style.setProperty("--gc", color); if (!PSY[t]) e.style.fontSize = Math.min(hh * 0.42, (w * 1.5) / Math.max(2, t.length)) + "px"; keep(key, PSY[t] ? t[0].toUpperCase() + t.slice(1) : t, e, { id, act, x, y, w: w / 2 + u * 0.16, h: hh / 2 + u * 0.16, round: w === hh, e }, s, off, !!act); };
  const floor = H - sb * 0.7, lx = tall ? W * 0.255 : sl + u * 2.85, rx = tall ? W * 0.745 : W - sr - u * 2.85, pic = glass.pic && tall ? glass.pic[1] + glass.pic[3] : 0, topY = tall ? Math.max(pic + u * 0.75, floor - u * (sticks ? 9.8 : 8)) : st * 0.5 + u * 0.95;
  const cy = tall ? topY + u * (c.top ? 3.05 : 2.4) : floor - u * (sticks ? 5.15 : 3.1), R = u * (sticks ? 1.72 : 2.05);
  const [dx_, dy_, dw, , ds, doff] = spot("cross", lx, cy, R * 2.2, R * 2.2), cross = add("gcross", dx_, dy_, dw, dw, svg('<path d="M30 6h30v28L45 45 30 34z"/><path d="M30 84h30V56L45 45 30 56z"/><path d="M6 30v30h28l11-15-11-15z"/><path d="M84 30v30H56L45 45l11-15z"/>', "0 0 90 90")); keep("cross", "D-pad", cross, { cross: true, x: dx_, y: dy_, r: R * 1.4 * ds, e: cross }, ds, doff);
  const n = c.face.length, q = R * (n === 6 ? 0.74 : 0.78), b = R * (n === 4 ? 0.86 : n === 6 ? 0.68 : n === 2 ? 1.02 : 1.2), at = { dn: [0, q], rt: [q, 0], lt: [-q, 0], up: [0, -q], a: n === 1 ? [0, 0] : [R * 0.6, -R * 0.3], b: [-R * 0.6, R * 0.3], g0: [-q, q * 0.62], g1: [0, q * 0.42], g2: [q, q * 0.22], g3: [-q, -q * 0.34], g4: [0, -q * 0.54], g5: [q, -q * 0.74] };
  for (const [p, id, t, col] of c.face) btn(id, rx + at[p][0], cy + at[p][1], b, b, t, col);
  (c.top || []).forEach((s, i) => { if (!s) return; const w = u * 1.75, far = i === 0 || i === 3, left = i < 2; btn(s[0], tall ? (left ? u * (far ? 1.15 : 3.1) : W - u * (far ? 1.15 : 3.1)) : left ? sl + u * (far ? 1.25 : 3.2) : W - sr - u * (far ? 1.25 : 3.2), topY, w, u * 0.95, s[1]); });
  const mid = c.mid || [[2, "Select"], [3, "Start"]], my = floor - u * 0.72, mx = W / 2;
  if (mid[0]) btn(mid[0][0], mx - u * 1.15, my, u * 1.7, u * 0.72, mid[0][1]); if (mid[1]) btn(mid[1][0], mx + u * (mid[0] ? 1.15 : 0), my, u * 1.7, u * 0.72, mid[1][1]);
  btn(null, tall ? mx : W / 2, tall ? topY : st * 0.5 + u * 0.6, u * 1.7, u * 0.72, "Menu", "", "menu");
  for (let k = 0; k < sticks; k++) { let x = tall ? (k ? rx : lx) : k ? W - sr - u * 6.05 : sticks === 1 ? sl + u * 2.85 : sl + u * 6.05, y = tall ? cy + u * 3.7 : floor - u * (sticks === 1 ? 1.75 : 1.95), r = u * 1.42, s, off; [x, y, r, , s, off] = spot("stick" + k, x, y, r, r); const e = add("gstick", x, y, r * 2, r * 2, h("i")); keep("stick" + k, sticks > 1 ? (k ? "Right stick" : "Left stick") : "Stick", e, { stick: k, x, y, r: r * 1.2, len: r * 0.72, e, dx: 0, dy: 0 }, s, off); }
}
const buzz = () => { if (prefs.glassBuzz !== false) try { navigator.vibrate && navigator.vibrate(7); } catch { /* not here */ } };
function glassRead(list, first) {
  const st = {}, live = new Set(), sys = glassSys(); let penOn = false;
  for (const p of glass.parts) if (p.stick !== undefined) p.dx = p.dy = 0;
  for (const t of list) {
    const [x, y] = turn.xy(t); live.add(t.identifier); let hold = glass.held.get(t.identifier);
    const on = (p) => (p.round ? Math.hypot(x - p.x, y - p.y) < p.w : Math.abs(x - p.x) < p.w && Math.abs(y - p.y) < p.h);
    if (hold === undefined) { const b = glass.parts.find((p) => p.e && p.cross === undefined && p.stick === undefined && on(p)); hold = b ? (b.act ? b : null) : glass.parts.find((p) => (p.cross || p.stick !== undefined) && Math.hypot(x - p.x, y - p.y) < p.r) || (sys === "nds" && mode === "play" && penAt(x, y) ? "pen" : null); glass.held.set(t.identifier, hold); if (hold && hold.act) { buzz(); glassGone(); return mode === "guest" ? openGuestMenu() : openPause(); } }
    if (hold === "pen") { const p = penAt(x, y, true); PD.pen(p[0], p[1], 1); penOn = glass.penned = true; }
    else if (hold && hold.cross) { const dx = x - hold.x, dy = y - hold.y, a = (Math.atan2(dy, dx) / Math.PI) * 4; if (Math.hypot(dx, dy) > hold.r * 0.15) { if (Math.abs(a) < 1.45) st[7] = 1; if (Math.abs(a) > 2.55) st[6] = 1; if (a > 0.55 && a < 3.45) st[5] = 1; if (a < -0.55 && a > -3.45) st[4] = 1; } }
    else if (hold) { let dx = (x - hold.x) / hold.len, dy = (y - hold.y) / hold.len; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } hold.dx = dx; hold.dy = dy; const k = hold.stick * 4, put = (p, n, v) => { const z = Math.round(Math.abs(v) * 128) * 255.9 | 0; if (z > 2600) st[v > 0 ? p : n] = Math.min(32767, z); }; put(16 + k, 17 + k, dx); put(18 + k, 19 + k, dy); if (sys !== "psp" && sys !== "ps1" && !k) { if (dy < -0.5) st[4] = 1; if (dy > 0.5) st[5] = 1; if (dx < -0.5) st[6] = 1; if (dx > 0.5) st[7] = 1; } }
    else for (const p of glass.parts) if (p.id !== undefined && p.id !== null && on(p)) st[p.id] = 1; // a thumb across two buttons presses both
  }
  for (const id of [...glass.held.keys()]) if (!live.has(id)) glass.held.delete(id);
  if (glass.penned && !penOn) { glass.penned = false; if (PD && PD.pen) PD.pen(0, 0, 0); }
  if (first && Object.keys(st).some((k) => st[k] && !glass.out[k])) buzz();
  if (!same(st, glass.out)) { glass.out = st; lastInput = Date.now(); if (mode === "guest") sendGuestPad("glass", st); else if (mode === "play") feed("glass", seatOf("keys", 0), st); }
  for (const p of glass.parts) if (p.cross) [4, 5, 6, 7].forEach((b, i) => p.e.querySelectorAll("path")[i].classList.toggle("on", !!st[b])); else if (p.stick !== undefined) p.e.firstChild.style.transform = `translate(${p.dx * p.len}px,${p.dy * p.len}px)`; else p.e.classList.toggle("on", !!st[p.id]);
}
// Where a finger is on the DS picture. Only the lower screen feels it.
function penAt(x, y, always) { const r = turn.box($("#frame")), a = PD.aspect(), w = Math.min(r.width, r.height * a), hh = w / a, px = (x - r.left - (r.width - w) / 2) / w, py = (y - r.top - (r.height - hh) / 2) / hh; return always || (px >= 0 && px <= 1 && py > 0.5 && py <= 1) ? [px, Math.max(0.501, py)] : null; }
function glassGone() { if (!glass.el) return; glass.held.clear(); if (Object.keys(glass.out).length) { glass.out = {}; if (mode === "guest") sendGuestPad("glass", {}); else feed("glass", null); } }
function glassEl() { glass.el = h("div", { id: "glass" }); document.body.append(glass.el); for (const t of ["touchstart", "touchmove", "touchend", "touchcancel"]) glass.el.addEventListener(t, (e) => { e.preventDefault(); if (t === "touchend" && PD && PD.wake) PD.wake(); glassRead(e.touches, t === "touchstart"); }, { passive: false }); glass.el.addEventListener("contextmenu", (e) => e.preventDefault()); }
// A game is on the screen, or its buttons are being moved: then everything is wide (turn.js).
function turnTick() { if (HAND && turn.set(mode !== "browse" || !!glass.edit, prefs.turnWay)) window.dispatchEvent(new Event("resize")); }
function glassTick() {
  turnTick();
  if (glass.edit && glass.key === "edit") return; const on = glassOn() && !layers.length && !$("#stage").hidden, key = on ? [glassSys(), turn.W(), turn.H(), prefs.glassSize, prefs.glassAlpha, prefs.glassSticks, JSON.stringify((prefs.glassMap || {})[glassWay()] || 0), safeEdges(), PD && PD.aspect && mode === "play" ? PD.aspect().toFixed(2) : ""].join() : "";
  if (key !== glass.key) { glass.key = key; if (!on) { glassGone(); if (glass.el) glass.el.hidden = true; if (playing && mode === "play" && !PD.web) frameGame(); }
    else {
      if (!glass.el) glassEl();
      glass.el.hidden = false; if (mode === "play") frameGame(); glassLay();
    } }
  document.body.classList.toggle("glassy", glass.on && !pads.size);
  // With a controller in hand there are no buttons, but a tap still finds the way to the menu.
  const tip = $("#glassMenu"), want = glass.peek > Date.now() && !on && (mode === "play" || mode === "guest") && !layers.length && !(PD && PD.web); if (want !== !!tip) { if (tip) tip.remove(); else document.body.append(h("button", { id: "glassMenu", onclick: () => { glass.peek = 0; if (mode === "guest") openGuestMenu(); else openPause(); } }, "Menu")); }
}
setInterval(glassTick, 120); window.addEventListener("resize", () => setTimeout(glassTick, 60));
window.addEventListener("touchstart", (e) => { if (navigator.maxTouchPoints) glass.on = true; glass.peek = Date.now() + 3500; }, { capture: true, passive: true });
window.addEventListener("keydown", (e) => { if (mode === "play" && !layers.length && !HAND && whatKey(profileNow(), e.code)) glass.on = false; }, true);
$("#frame").addEventListener("touchstart", () => { glass.peek = Date.now() + 3500; }, { passive: true });

// Moving the buttons: over the game that runs, or over a dark page from the settings.
let glassFor = "ps1";
function glassEdit(sys) {
  if (glass.edit || !GLASS[sys]) return; if (!glass.el) glassEl(); glass.edit = sys; turnTick(); const play_ = mode === "play" && PD && !PD.lan && !PD.mp && !PD.web; if (play_) PD.setPaused(true);
  glass.edit = sys; glass.key = "edit"; glass.el.hidden = false; document.body.classList.add("arranging"); if (mode === "play" && PD && !PD.web) frameGame(); const way = glassWay();
  const list = () => glass.parts.map((p) => { const b = { w: parseFloat(p.e.style.width) / p.s, h: parseFloat(p.e.style.height) / p.s }; return { id: p.key, name: p.name, x: p.x, y: p.y, w: b.w, h: b.h, s: p.s, off: p.off, stay: p.stay, part: p }; }), fs = (i) => parseFloat(i.part.e.style.fontSize) / i.part.s;
  glassLay(); arrange({ dim: play_ ? 0.3 : 0, items: list(), safe: safeEdges(), alpha: { get: () => prefs.glassAlpha ?? 0.6, set: (v) => { prefs.glassAlpha = v; glass.el.style.setProperty("--ga", v); } },
    put(i) { const e = i.part.e; i.fs ??= fs(i); Object.assign(e.style, { left: i.x + "px", top: i.y + "px", width: i.w * i.s + "px", height: i.h * i.s + "px" }); if (i.fs) e.style.fontSize = i.fs * i.s + "px"; }, reset: () => { glassLay(true); return list(); },
    done(items) {
      const W = turn.W(), H = turn.H(), tall = H > W, u0 = Math.min(tall ? Math.min(W / 9.6, H / 19) : Math.min(H / 9.4, W / 19.5), 62), f = (v) => Math.round(v * 1000) / 1000, m = {};
      if (glassWay() === way) { glassLay(true); for (const i of items) { const d = glass.parts.find((p) => p.key === i.id); if (Math.abs(d.x - i.x) < 1 && Math.abs(d.y - i.y) < 1 && i.s === 1 && !i.off) continue; m[i.id] = { x: i.x < W / 2 ? -f(i.x / u0) : f((W - i.x) / u0), y: i.y < H / 2 ? -f(i.y / u0) : f((H - i.y) / u0), s: i.s, off: !!i.off }; } }
      const all = Object.assign({}, prefs.glassMap); if (glassWay() === way) { if (Object.keys(m).length) all[way] = m; else delete all[way]; }
      glass.edit = null; glass.key = ""; glass.el.hidden = true; document.body.classList.remove("arranging"); setPref("glassMap", all); if (play_ && mode === "play" && PD && !layers.length) PD.setPaused(false); glassTick(); for (const l of layers) l.render();
    } });
}
function glassPage() {
  return [h("h3", {}, "Touch controls"), h("p", { class: "note" }, "They show while a game runs and hide by themselves when a controller is connected. ASHEN MERIDIAN and GRAVE TENANT have their own in their menus, under Settings."),
    field("Move and resize", "For each console", h("span", { class: "row" }, choice("g-for", Object.keys(GLASS).map((k) => [k, SHORT[k]]), glassFor, (v) => { glassFor = v; for (const l of layers) l.render(); }), h("button", { class: "main", "data-key": "g-edit", onclick: () => glassEdit(glassFor) }, "Move the buttons"))),
    field("Size", null, slider("glassSize", 0.7, 1.3, 0.05)), field("How strong they show", null, slider("glassAlpha", 0.2, 1, 0.05)),
    field("Sticks", "For PS1 and PSP. Off leaves more room for the picture", prefChoice("glassSticks", [["on", "Show them"], ["off", "Only the D-pad"]])), field("Vibrate a little", "On phones that can", prefCheck("glassBuzz")),
    h("p", { class: "note" }, "Slide a thumb between two buttons to press both. Games are always wide, so hold the device sideways."),
    HAND && field("Top of the phone when you hold it sideways", "Only for devices that do not turn the screen by themselves", prefChoice("turnWay", [["left", "On the left"], ["right", "On the right"]]))];
}

/* ---------- the browser version: storage, saves and putting it on the Home Screen ---------- */
let room_ = null;
function storagePage() {
  if (!room_) { room_ = {}; JOY.space().then((s) => { room_ = s || {}; for (const l of layers) l.render(); }); setTimeout(() => { room_ = null; }, 8000); }
  const mine_ = S.games.filter((g) => !g.made);
  return [h("h3", {}, "Games and storage"), h("p", { class: "note" }, "Your games stay on this device. Nothing is uploaded." + (room_.used ? ` Joydrome uses ${size(room_.used)} of the ${size(room_.all)} this browser allows.` : "")),
    h("div", { class: "row", style: "margin:12px 0" }, h("button", { class: "main", "data-key": "st-add", onclick: () => openBrowser("game") }, "Add games")),
    h("p", { class: "note" }, "Plays PS1, PSP, DS, NES, SNES, Game Boy, GBA, Sega and Atari files, also from a zip. For a PS1 game with a CUE file, choose the CUE and its BIN files together."),
    mine_.length > 0 && h("ul", { class: "people" }, mine_.map((g) => h("li", {}, h("span", {}, h("strong", {}, g.title), h("small", {}, [SHORT[g.system], size(g.size)].filter(Boolean).join(", "))), careful("st-rm" + g.id, "Remove", "Press again to remove it", guard(async () => { adopt(await api("/api/game/" + g.id, {}, "DELETE")); room_ = null; render(); for (const l of layers) l.render(); toast("Removed. Its saves are kept"); }))))),
    h("h4", {}, "Your saves"), h("p", { class: "note" }, "Memory cards and save states are kept on this device. A backup is one file you can store anywhere and bring to another phone, tablet or computer."),
    h("div", { class: "row" }, h("button", { "data-key": "st-out", onclick: guard(saveOut) }, "Back up saves"), h("button", { "data-key": "st-in", onclick: () => openBrowser("console", guard(async (path) => { const r = await api("/api/backup", { path }); await refresh(); toast(r.files === 1 ? "1 file brought back" : r.files + " files brought back"); })) }, "Bring back a backup")),
    !JOY.installed() && h("div", {}, h("h4", {}, "Put Joydrome on this device"), installSteps())].flat();
}
async function saveOut() {
  await JOY.quiet(); const b = await (await fetch("/api/backup")).blob(), name = `Joydrome saves ${new Date().toISOString().slice(0, 10)}.zip`, f = new File([b], name, { type: "application/zip" });
  if (HAND && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {});
  const a = h("a", { href: URL.createObjectURL(f), download: name }); document.body.append(a); a.click(); a.remove();
}
const APPLE = ["Open this page in Safari.", "Tap Share, the square with an arrow. If you don't see it, tap the three dots first.", "Scroll down and tap Add to Home Screen.", "Leave Open as Web App on, and tap Add."];
function installSteps(brief) {
  const k = JOY.kind; if (JOY.canAsk) return h("div", {}, !brief && h("p", { class: "note" }, "It gets its own icon, opens on the whole screen and also works without a connection."), h("button", { class: "main", "data-key": "in-go", onclick: guard(async () => { if (await JOY.ask()) toast("Joydrome is on your device"); for (const l of layers) l.render(); }) }, "Install Joydrome"));
  const s = { iphone: APPLE, ipad: APPLE, android: ["Open this page in Chrome.", "Tap the three dots at the top.", "Choose Add to Home screen, then Install."], mac: ["In Safari, choose File > Add to Dock.", "In Chrome or Edge, press the install icon at the end of the address bar."] }[k] || ["In Chrome or Edge, press the install icon at the end of the address bar."];
  return h("div", {}, !brief && h("p", { class: "note" }, "It gets its own icon, opens on the whole screen and also works without a connection. Games you added here stay in this browser, so install it first and add your games after that."), h("ol", { class: "steps" }, s.map((t) => h("li", {}, t))));
}
// In a browser tab on a phone or tablet, installing comes first: only the installed app gets the whole screen.
function installPage() {
  let kept = false; const l_ = openLayer((l) => h("div", { class: "panel small held" }, h("section", {}, h("h3", {}, "Install Joydrome"), h("p", { class: "note" }, "As an app it has its own icon and uses the whole screen, with no browser around it. It also works without a connection and updates itself."), installSteps(true),
    kept && h("div", {}, h("h4", {}, "You already played here"), h("p", { class: "note" }, "The app starts empty. Save a backup now, then open the app and choose Settings, Games and storage, Bring back a backup."), h("button", { "data-key": "in-save", onclick: guard(saveOut) }, "Back up saves")),
    h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: JOY.canAsk ? "" : "main", "data-first": true, "data-key": "in-ok", onclick: () => l.close() }, "Play in the browser for now")))));
  fetch("/saves/web/ashen/hero0.json").then((r) => { kept = r.ok || S.games.some((g) => !g.made); if (kept && layers.includes(l_)) l_.render(); }, () => {});
  window.addEventListener("beforeinstallprompt", () => setTimeout(() => { if (layers.includes(l_)) l_.render(); }, 0), { once: true });
}
if (WEB) window.addEventListener("joyready", () => setTimeout(function ask() { if (JOY.installed() || (!HAND && prefs.askedInstall)) return; if (layers.length || mode !== "browse" || S.running) { setTimeout(ask, 700); return; } if (!HAND) setPref("askedInstall", true); installPage(); }, 900));

/* ---------- moving through the menus with a finger ---------- */
// Consoles and lists follow the finger exactly, run on when it lets go, and come to rest on one of them.
const ring = {
  busy: false, pos: 0, to: 0, v: 0, raf: 0, what: null, last: 0,
  // what moves: how many there are, how far one step is, whether it goes round, and what to do when another one is in the middle
  deck() { const l = [...document.querySelectorAll(".deck .console")]; return { l, box: $(".deck"), n: l.length, step: Math.max(90, l[0] ? l[0].offsetWidth * 0.62 : 120), round: true, at: () => deckAt, set: (i) => { deckTo(i, true); chime("move"); } }; },
  list() { const box = $(".items"), l = [...box.children], cross = document.body.dataset.layout === "cross"; return { l, box, n: l.length, step: cross && l[0] ? l[0].offsetHeight : 74, at: () => current.indexOf(here()), set: (i) => highlight(current[i].key) }; },
  put(p) {
    const w = this.what, n = w.n; this.pos = p;
    const near = w.round ? ((Math.round(p) % n) + n) % n : Math.max(0, Math.min(n - 1, Math.round(p))); if (near !== w.at()) w.set(near);
    if (!w.round) w.box.style.setProperty("--at", p.toFixed(3));
    for (let k = 0; k < n; k++) { let o = k - p; if (w.round) { o = ((o % n) + n) % n; if (o > n / 2) o -= n; } else if (Math.abs(o) > 12) { if (w.l[k].far_) continue; w.l[k].far_ = 1; } if (Math.abs(o) <= 12) w.l[k].far_ = 0; w.l[k].style.setProperty("--o", o.toFixed(3)); if (w.round) { w.l[k].style.zIndex = 50 - Math.round(Math.abs(o) * 2); w.l[k].style.visibility = Math.abs(o) > 3.6 ? "hidden" : ""; } }
  },
  begin(what) { cancelAnimationFrame(this.raf); const was = this.busy ? this.pos : null; this.what = what; this.pos = was ?? what.at(); this.busy = true; document.body.classList.add("sliding"); },
  drag(p) { const w = this.what; if (!w.round) { if (p < 0) p *= 0.35; else if (p > w.n - 1) p = w.n - 1 + (p - w.n + 1) * 0.35; } this.want = p; if (!this.raf_) this.raf_ = requestAnimationFrame(() => { this.raf_ = 0; if (this.busy && this.want !== null) this.put(this.want); }); },
  // v: steps in a second as the finger left
  end(v) { cancelAnimationFrame(this.raf_); this.raf_ = 0; if (this.want != null) this.pos = this.want; this.want = null; const w = this.what; let to = Math.round(this.pos + Math.max(-4, Math.min(4, v * 0.16))); if (!w.round) to = Math.max(0, Math.min(w.n - 1, to)); this.glide(to, v); },
  glide(to, v = 0) { cancelAnimationFrame(this.raf); this.to = to; this.v = v; this.last = performance.now(); const go = (now) => { const dt = Math.min(0.034, Math.max(0.001, (now - this.last) / 1000)); this.last = now; const k = 190, c = 27; for (let i = 0; i < 2; i++) { this.v += (-(this.pos - to) * k - this.v * c) * (dt / 2); this.pos += this.v * (dt / 2); } if (Math.abs(this.pos - to) < 0.004 && Math.abs(this.v) < 0.05) return this.rest(to); this.put(this.pos); this.raf = requestAnimationFrame(go); }; this.raf = requestAnimationFrame(go); },
  rest(to) { this.put(to); this.busy = false; const w = this.what; for (const e of w.l) e.far_ = 0; this.what = null; document.body.classList.remove("sliding"); if (w.round) deckTo(w.at(), true); else if (w.box.isConnected) place(); },
  go(i) { this.begin(this.deck()); const n = this.what.n; let d = (((i - this.pos) % n) + n) % n; if (d > n / 2) d -= n; this.glide(Math.round(this.pos + d)); },
  drop() { cancelAnimationFrame(this.raf); this.busy = false; this.what = null; this.want = null; document.body.classList.remove("sliding"); },
};
{
  let from = null; const area = $("#viewport");
  const up = () => { const f = from; from = null; if (!f || !f.live) return; const l = f.trail, a = l[0], b = l.at(-1), dt = (b.t - a.t) / 1000; const still = performance.now() - b.t > 70; ring.end(still || dt < 0.008 ? 0 : -(b.p - a.p) / dt / ring.what.step); };
  area.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (from && from.live) up(); from = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, way: "", held: ring.busy } : null; }, { passive: true });
  area.addEventListener("touchend", up, { passive: true }); area.addEventListener("touchcancel", up, { passive: true });
  area.addEventListener("touchmove", (e) => {
    if (!from || layers.length || S.running || e.touches.length > 1) return; const t = e.touches[0], dx = t.clientX - from.x, dy = t.clientY - from.y, grid = document.body.dataset.layout === "grid" || document.body.dataset.skin === "nds", deck = view === "consoles";
    if (!from.way) { if (Math.hypot(dx, dy) < 9) return; from.way = Math.abs(dx) > Math.abs(dy) ? "x" : "y"; from.info = !!e.target.closest(".info"); from.cats = !!e.target.closest(".cats"); }
    const live = deck ? from.way === "x" : from.way === "y" && !grid && !from.info && !from.cats && current.length > 1;
    if (live) { e.preventDefault(); const p = deck ? t.clientX : t.clientY; if (!from.live) { from.live = true; ring.begin(deck ? ring.deck() : ring.list()); from.p0 = p; from.pos0 = ring.pos; from.trail = []; } from.trail.push({ t: performance.now(), p }); while (from.trail.length > 2 && from.trail.at(-1).t - from.trail[0].t > 90) from.trail.shift(); ring.drag(from.pos0 - (p - from.p0) / ring.what.step); return; }
    if (deck) return;
    if (from.way === "x") { if (from.info) return; e.preventDefault(); if (Math.abs(dx) > 60 && !from.done) { from.done = true; const i = CATS.findIndex(([c]) => c === cat) - Math.sign(dx); if (CATS[i]) setCat(CATS[i][0]); } }
  }, { passive: false });
}
