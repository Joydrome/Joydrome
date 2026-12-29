"use strict";
/* The keyboard and mouse on Windows and Mac: which key does what in the menus, in every console and in
   Joydrome's own shortcuts. Every key can be changed. Phones and tablets never see any of this. */

// RetroPad number -> up to two keys. The left hand has the stick, the right hand the four buttons.
const GAME_KEYS = {
  19: ["KeyW"], 18: ["KeyS"], 17: ["KeyA"], 16: ["KeyD"], 4: ["ArrowUp"], 5: ["ArrowDown"], 6: ["ArrowLeft"], 7: ["ArrowRight"],
  0: ["KeyK", "KeyX"], 8: ["KeyL", "KeyC"], 1: ["KeyJ", "KeyZ"], 9: ["KeyI", "KeyV"], 10: ["KeyQ"], 11: ["KeyE"], 12: ["Digit1"], 13: ["Digit3"], 14: ["Digit2"], 15: ["Digit4"],
  3: ["Enter"], 2: ["ShiftRight", "ShiftLeft"], 23: ["KeyT", "Numpad8"], 22: ["KeyG", "Numpad5"], 21: ["KeyF", "Numpad4"], 20: ["KeyH", "Numpad6"],
};
const PALE_KEYS = { 19: ["KeyW", "ArrowUp"], 18: ["KeyS", "ArrowDown"], 17: ["KeyA", "ArrowLeft"], 16: ["KeyD", "ArrowRight"], 0: ["KeyE"], 1: ["KeyJ", "Mouse0"], 11: ["KeyK", "Mouse2"], 8: ["Space"], 13: ["ShiftLeft"], 10: ["KeyR"], 12: ["KeyH"], 9: ["KeyQ", "KeyB"], 15: ["KeyF"], 2: ["KeyM"], 3: ["Enter"] };
const PALE_SAYS = { 0: "Pick up, open, talk", 1: "Hit or shoot", 11: "Aim", 8: "Dodge", 13: "Run", 10: "Next weapon, hold to reload", 12: "Heal", 9: "Bag, making, skills", 15: "Flashlight", 2: "Map", 3: "Pause and save" };
const PLAY_KEYS = { fast: ["Tab"], back: ["Backspace"], clip: ["F9"], shot: ["F8"], stats: ["F7"], say: ["KeyY"], mic: ["KeyM"], party: ["KeyP"], notes: ["KeyN"] };
const PLAY_SAYS = { fast: "Fast forward on or off", back: "Rewind while held", clip: "Keep the last moments", shot: "Screenshot", stats: "Numbers on screen", say: "Quick message to friends", mic: "Mute your microphone", party: "Party", notes: "Notifications" };
const MENU_KEYS = { up: ["KeyW"], down: ["KeyS"], left: ["KeyA"], right: ["KeyD"], ok: ["Space"], out: ["Backspace"], prev: ["KeyQ"], next: ["KeyE"], prevc: ["Comma", "PageUp"], nextc: ["Period", "PageDown"], game: ["KeyG"], more: ["KeyB"], find: ["Slash", "KeyF"], add: ["KeyN"], settings: ["KeyO"] };
const MENU_SAYS = { up: "Up", down: "Down", left: "Left", right: "Right", ok: "Select", out: "Back", prev: "Section or page before", next: "Section or page after", prevc: "Console before", nextc: "Console after", game: "Game menu", more: "Jump to the game's buttons", find: "Search", add: "Add a game", settings: "Settings" };

const GROUPS = [["Left stick", [19, 18, 17, 16]], ["D-pad", [4, 5, 6, 7]], ["Buttons", [0, 8, 1, 9, 10, 11, 12, 13, 14, 15, 3, 2]], ["Right stick", [23, 22, 21, 20]]];
const WAY = { 19: "Up", 18: "Down", 17: "Left", 16: "Right", 4: "Up", 5: "Down", 6: "Left", 7: "Right", 23: "Up", 22: "Down", 21: "Left", 20: "Right" };
const FACES = { nds: ["B", "A", "Y", "X", "L", "R"], n3ds: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR"], xbox: ["A", "B", "X", "Y", "White", "Black", "LT", "RT", "Left stick click", "Right stick click"], x360: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Left stick click", "Right stick click"], psp: [, , , , "L", "R"], vita: [, , , , "L", "R"] };
const kPad = (k) => (BUTTONS.find(([x]) => x === k) || [])[1];
// What a console's own button is called, or "" where the console has no such button.
function buttonName(p, id) {
  if (p === "palewick") return PALE_SAYS[id] || "";
  if (CART_KEYS[p]) { const f = CART_KEYS[p].find(([, k]) => kPad(k) === id); return f ? f[0] : id === 3 && !CART_KEYS[p].some(([, k]) => k === "start") ? "Start" : id === 2 && !CART_KEYS[p].some(([, k]) => k === "select") && !["sms", "gg"].includes(p) ? "Select" : ""; }
  const at = [0, 8, 1, 9, 10, 11, 12, 13, 14, 15].indexOf(id), own = FACES[p] && FACES[p][at]; if (own) return own; if (FACES[p] && at > 3 && ["nds", "psp"].includes(p)) return "";
  const b = BUTTONS.find(([, n]) => n === id); return b ? (p === "x360" ? { 2: "Back", 3: "Start" }[id] : p === "xbox" ? { 2: "Back", 3: "Start" }[id] : 0) || b[3] : "";
}
const hasSticks = (p) => (p === "all" || p === "palewick" ? 1 : CONSOLES[p] && !CONSOLES[p].cart && p !== "nds" ? 1 : 0);
const hasRight = (p) => p === "all" || (hasSticks(p) && !["psp", "palewick"].includes(p));
const canLook = (p) => !!CONSOLES[p] && hasRight(p) && !["n3ds", "vita"].includes(p); // those use the mouse as a finger
const profileOf = (g) => (g && g.made && g.made.slug === "palewick" ? "palewick" : g ? g.system : "all");
const profileNow = () => (mode === "guest" && visiting ? (CONSOLES[visiting.system] ? visiting.system : "all") : playing ? profileOf(playing.game) : "all");

const baseKeys = (p) => (p === "menu" ? MENU_KEYS : p === "play" ? PLAY_KEYS : p === "palewick" ? PALE_KEYS : p === "all" ? GAME_KEYS : Object.assign({}, GAME_KEYS, prefs.keys.all));
const keysOf_ = (p) => Object.assign({}, baseKeys(p), prefs.keys[p]);
let keyCache = {}; // profile -> Map(code -> what it does)
function whatKey(p, code) { let m = keyCache[p]; if (!m) { m = keyCache[p] = new Map(); const k = keysOf_(p); for (const id in k) for (const c of k[id]) if (c) m.set(c, [...(m.get(c) || []), id]); } return m.get(code); }
function setKeys(p, v) { const k = Object.assign({}, prefs.keys); if (v && Object.keys(v).length) k[p] = v; else delete k[p]; keyCache = {}; setPref("keys", k); }

/* ---- what a key is called, on the keyboard in front of the player ---- */
const MACKEYS = /Mac/.test(navigator.platform); let caps_ = null;
if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then((m) => { caps_ = m; setTimeout(() => { if ($(".deck,.legend,#legend")) render(); }, 1500); }, () => {});
const KEYCAP = { ArrowUp: "\u2191", ArrowDown: "\u2193", ArrowLeft: "\u2190", ArrowRight: "\u2192", Space: "Space", Enter: MACKEYS ? "Return" : "Enter", Escape: "Esc", Backspace: MACKEYS ? "Delete" : "Backspace", Tab: "Tab", CapsLock: "Caps Lock", ShiftLeft: "Left Shift", ShiftRight: "Right Shift", AltLeft: MACKEYS ? "Left Option" : "Left Alt", AltRight: MACKEYS ? "Right Option" : "Right Alt", Mouse0: "Left mouse", Mouse1: "Wheel click", Mouse2: "Right mouse", Mouse3: "Mouse 4", Mouse4: "Mouse 5", Slash: "/", Comma: ",", Period: ".", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Minus: "-", Equal: "=", Backquote: "`", PageUp: "Page Up", PageDown: "Page Down", Delete: MACKEYS ? "Forward Delete" : "Delete", NumpadEnter: "Num Enter", NumpadAdd: "Num +", NumpadSubtract: "Num -", NumpadMultiply: "Num *", NumpadDivide: "Num /", NumpadDecimal: "Num ." };
function keyName(c) { if (!c) return ""; if (KEYCAP[c] && !/^(Slash|Comma|Period|Semicolon|Quote|Bracket|Back(slash|quote)|Minus|Equal)/.test(c)) return KEYCAP[c]; const l = caps_ && caps_.get(c); if (l) return l.toUpperCase(); return KEYCAP[c] || c.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num "); }
const keyFor = (p, id) => keyName((keysOf_(p)[id] || []).find(Boolean)); // the first key of something
const NEVER = /^(Escape|F5|F11|F12|Control|Meta|OS|ContextMenu|Fn|Power|Launch|Audio|Media|Browser|PrintScreen|NumLock|ScrollLock)/; // these belong to the computer, or close the window together with others

/* ---- playing ---- */
const mlook = { x: 0, y: 0, vx: 0, vy: 0, on: false, timer: 0 };
const mouseOn = () => !HAND && (profileNow() === "palewick" || (canLook(profileNow()) && !!(prefs.mouseLook || {})[profileNow()]));
function keySend() {
  const p = profileNow(), st = {}, guest = mode === "guest"; for (const c of keysDown) for (const id of whatKey(p, c) || []) st[id] = +id > 15 ? 32767 : 1;
  for (const a of [16, 20]) if ((st[a] || st[a + 1]) && (st[a + 2] || st[a + 3])) for (let i = a; i < a + 4; i++) if (st[i]) st[i] = 24000; // slantwise is not farther
  if (!guest && playing && stickIsDpad()) for (const [s, d] of [[19, 4], [18, 5], [17, 6], [16, 7]]) if (st[s]) st[d] = 1;
  if (mlook.on && canLook(p)) for (const [v, plus, minus] of [[mlook.vx, 20, 21], [mlook.vy, 22, 23]]) { const a = Math.abs(v); if (a > 0.02) st[v > 0 ? plus : minus] = Math.round(Math.min(1, 0.22 + a * 0.78) * 32767); }
  if (guest) sendGuestPad("keys", st); else feed("keys", seatOf("keys", 0), st);
}
function playKey(e) { // answers whether the key was for the game
  if (e.metaKey || e.ctrlKey) { if (keysDown.size) { keysDown.clear(); keySend(); } return false; }
  if (!whatKey(profileNow(), e.code)) return false; if (e.repeat && !keysDown.has(e.code)) return true; const down = e.type === "keydown"; if (down === keysDown.has(e.code)) return true;
  if (down) keysDown.add(e.code); else keysDown.delete(e.code); lastInput = Date.now(); keySend(); return true;
}
window.addEventListener("blur", () => { if (keysDown.size && (mode === "play" || mode === "guest")) { keysDown.clear(); keySend(); } });
// The mouse as the right stick: a click on the picture takes it, Esc gives it back together with the menu.
function mouseTick() {
  const want = (mode === "play" || mode === "guest") && !layers.length && mouseOn() && !(PD && PD.web); let g = $("#grab");
  if (want && !g) { g = h("div", { id: "grab" }); $("#stage").append(g); g.addEventListener("mousedown", (e) => { if (!mlook.on && canLook(profileNow())) { try { const q = g.requestPointerLock({ unadjustedMovement: true }); if (q && q.catch) q.catch(() => g.requestPointerLock()); } catch { g.requestPointerLock(); } return; } press_(e, true); }); g.addEventListener("contextmenu", (e) => e.preventDefault()); }
  if (g) g.hidden = !want; if (!want && mlook.on) document.exitPointerLock();
}
function press_(e, down) { const c = "Mouse" + e.button; if (!whatKey(profileNow(), c) || down === keysDown.has(c)) return; e.preventDefault(); if (down) keysDown.add(c); else keysDown.delete(c); keySend(); }
if (!HAND) {
  setInterval(mouseTick, 200);
  window.addEventListener("mouseup", (e) => { if (keysDown.has("Mouse" + e.button)) press_(e, false); }, true);
  window.addEventListener("mousemove", (e) => { if (mlook.on) { mlook.x += e.movementX; mlook.y += e.movementY; } }, true);
  document.addEventListener("pointerlockchange", () => {
    const g = $("#grab"), on = !!g && document.pointerLockElement === g; if (on === mlook.on) return; mlook.on = on; clearInterval(mlook.timer); mlook.x = mlook.y = mlook.vx = mlook.vy = 0;
    if (on) mlook.timer = setInterval(() => { const k = (prefs.mouseSpeed || 1) / 14, ease = (v, d) => v * 0.45 + Math.max(-1, Math.min(1, d * k)) * 0.55, a = mlook.vx, b = mlook.vy; mlook.vx = ease(a, mlook.x); mlook.vy = ease(b, mlook.y); mlook.x = mlook.y = 0; if (Math.abs(mlook.vx) < 0.01) mlook.vx = 0; if (Math.abs(mlook.vy) < 0.01) mlook.vy = 0; if (a !== mlook.vx || b !== mlook.vy) keySend(); }, 16);
    else { keysDown.clear(); if (mode === "play" || mode === "guest") { keySend(); if (!layers.length) { if (mode === "guest") openGuestMenu(); else openPause(); } } }
  });
}

/* ---- Joydrome's own shortcuts while playing ---- */
function shortcutKey(e) {
  const w = (whatKey("play", e.code) || [])[0], down = e.type === "keydown"; if (!w || !PD || !PD.native || e.ctrlKey || e.altKey || e.metaKey) return false;
  if (w === "back") { if (down !== !!shortcutKey.back) { shortcutKey.back = down; setBack(down); } return true; }
  if (down && !e.repeat) ({ fast: () => setFast(!playing.fast), stats: nextStats, shot: snapshot, clip: () => reel.save(), say: () => openSay(), mic: micSwitch, notes: openNotes, party: () => crew.panel() })[w]();
  return true;
}

/* ---- the menus ---- */
const typingIn = () => { const a = document.activeElement; return a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["range", "checkbox", "color", "button", "radio"].includes(a.type)); };
function menuKey(e) { // answers whether something happened
  if (e.ctrlKey || e.metaKey || e.altKey) return false; const typing = typingIn(), arrow = e.code.startsWith("Arrow") && e.code.slice(5).toLowerCase();
  if (arrow && typing) { if (arrow === "left" || arrow === "right" || document.activeElement.tagName === "TEXTAREA") return false; }
  if (arrow) { usePad(true); move(arrow); return true; }
  if (typing) return false;
  if (e.code === "Enter" || e.code === "NumpadEnter") { if (e.repeat) return true; const a = document.activeElement; if (a && a.tagName !== "SELECT" && a.tagName !== "BODY" && a.type !== "checkbox" && a.type !== "range") return false; usePad(true); press(); return true; }
  const w = (whatKey("menu", e.code) || [])[0]; if (!w) return false; if (["up", "down", "left", "right"].includes(w)) { usePad(true); move(w); return true; }
  if (e.repeat) return true; usePad(true); if (w === "ok") press(); else if (w === "out") back(); else menuDo(w); return true;
}

/* ---- the page ---- */
let keyPage = "", keyAsk = null; const OWN_KEYS = { ashen: ["ASHEN MERIDIAN", "Game"], tenant: ["GRAVE TENANT", "Settings"] };
const keyProfiles = () => [["menu", "Joydrome's menus"], ["play", "Shortcuts while you play"], ["all", "Every console"], ...ORDER.map((k) => [k, SYS[k]]), ...S.games.filter((g) => g.made).map((g) => [g.made.slug, g.title])].filter(([k]) => k !== "play" || !WEB);
function keyRows(p) {
  if (p === "menu") return [["", Object.entries(MENU_SAYS)]]; if (p === "play") return [["", Object.entries(PLAY_SAYS)]];
  if (p === "palewick") return [["Walk", [19, 18, 17, 16].map((i) => [i, WAY[i]])], ["Do", Object.keys(PALE_SAYS).map((i) => [i, PALE_SAYS[i]])]];
  return GROUPS.map(([n, l]) => [n, n === "Left stick" && !hasSticks(p) ? (prefs.stickDpad ? l.map((i) => [i, WAY[i]]) : []) : n === "Right stick" && !hasRight(p) ? [] : l.map((i) => [i, WAY[i] || buttonName(p, i)]).filter(([, x]) => x)]).map(([n, l]) => [n === "Left stick" && !hasSticks(p) ? "Moving with the left hand" : n, l]).filter(([, l]) => l.length);
}
function askKey(p, id, slot) { keyAsk = { p, id: String(id), slot }; layers.at(-1).render(); }
function gotKey(code) { // the key that was just pressed for keyAsk
  const { p, id, slot } = keyAsk; if (NEVER.test(code)) return toast(/^(Control|Meta|OS)/.test(code) ? "That key belongs to the computer. Together with others it can close the window" : "That key is already taken by Joydrome or the computer", true);
  keyAsk = null; const all = keysOf_(p), was = (all[id] || [])[slot] || "", mine = Object.assign({}, prefs.keys[p]), put = (i, s, c) => { const l = [...(mine[i] || all[i] || [])]; while (l.length <= s) l.push(""); l[s] = c; mine[i] = l; };
  let other = null; for (const i in all) { const s = all[i].indexOf(code); if (s >= 0 && !(i === id && s === slot)) { other = i; put(i, s, i === id || was ? was : ""); } }
  put(id, slot, code); setKeys(p, mine); const say = (i) => (keyRows(p).flatMap(([, l]) => l).find(([x]) => String(x) === i) || [])[1] || "another button"; toast(`${say(id)} is now ${keyName(code)}` + (other && other !== id ? `. ${say(other)} ${was ? "got " + keyName(was) : "lost that key"}` : ""));
}
window.addEventListener("mousedown", (e) => { if (!keyAsk || e.target.closest("[data-key=kb-stop]")) return; const p = keyAsk.p; if (p !== "palewick" && !canLook(p) && e.button === 0) { keyAsk = null; return layers.at(-1).render(); } e.preventDefault(); e.stopImmediatePropagation(); if (!e.button) { const no = (c) => { c.preventDefault(); c.stopImmediatePropagation(); }; window.addEventListener("click", no, true); window.addEventListener("mouseup", () => setTimeout(() => window.removeEventListener("click", no, true)), { once: true, capture: true }); } gotKey("Mouse" + e.button); }, true);
function keysPage() {
  if (!keyPage) { const q = playing && profileOf(playing.game); keyPage = q && q !== "web" ? q : "all"; } const p = keyPage, list = keyProfiles(), own = prefs.keys[p], k = OWN_KEYS[p] ? {} : keysOf_(p);
  const cap = (id, s) => { const on = keyAsk && keyAsk.id === String(id) && keyAsk.slot === s, c = (k[id] || [])[s]; return h("button", { class: "cap" + (on ? " wait" : c ? "" : " none"), "data-key": `kb-${id}-${s}`, "aria-label": c ? keyName(c) : "Add a key", onclick: () => askKey(p, id, s) }, on ? "Press a key" : c ? keyName(c) : "+"); };
  return [h("h3", {}, "Keyboard and mouse"), h("p", { class: "note" }, "Pick a key to change it, then press the new one. Two keys can do the same thing. If a key is already used, the two trade places."),
    field("Keys for", null, choice("kb-for", list, p, (v) => { keyPage = v; keyAsk = null; for (const l of layers) l.render(); })),
    keyAsk && h("p", { class: "note asking" }, "Waiting for a key. ", h("button", { "data-key": "kb-stop", onclick: () => { keyAsk = null; layers.at(-1).render(); } }, "Cancel")),
    OWN_KEYS[p] ? h("p", { class: "note" }, `${OWN_KEYS[p][0]} keeps its own keys. Open its menu with Esc while you play and choose ${OWN_KEYS[p][1]}, then Keys.`) : [
      p === "menu" && h("p", { class: "note" }, "The arrows, Enter and Esc always work too, and F11 is fullscreen."),
      p === "all" && h("p", { class: "note" }, "These count for every console. Choose a single console above to give it keys of its own."),
      p === "play" && h("p", { class: "note" }, "If a game uses the same key, the game gets it."),
      canLook(p) && [field("Mouse moves the right stick", "Click the picture to look around, Esc gives the mouse back", h("input", { type: "checkbox", "data-key": "kb-mouse", checked: !!(prefs.mouseLook || {})[p], onchange: (e) => setPref("mouseLook", Object.assign({}, prefs.mouseLook, { [p]: e.target.checked })) })), (prefs.mouseLook || {})[p] && field("Mouse speed", null, slider("mouseSpeed", 0.3, 3, 0.1))],
      keyRows(p).map(([n, l]) => [n && h("h4", {}, n), h("ul", { class: "caps" }, l.map(([id, t]) => h("li", {}, h("span", {}, t), cap(id, 0), cap(id, 1))))]),
      h("div", { class: "row", style: "margin:16px 0" }, own && h("button", { "data-key": "kb-reset", onclick: () => { keyAsk = null; setKeys(p, null); toast("Back to the usual keys"); } }, ORDER.includes(p) ? "Same as every console" : "Reset these keys"), Object.keys(prefs.keys).length > 1 && careful("kb-all", "Reset all keys", "Press again to reset all", () => { keyCache = {}; keyAsk = null; setPref("keys", {}); toast("All keys are back to normal"); }))]].flat(9);
}
