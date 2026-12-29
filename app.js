"use strict";
/* Joydrome interface: library, controller handling, pause menu and settings. */

const $ = (s, el = document) => el.querySelector(s);
// Every console in one table, and every one plays inside Joydrome. To add a
// console, add a line here and one to nativeCores in native.go. "option" is a
// separate emulator the player may choose instead, "big" means its engine is
// downloaded the first time, "pads" is how many can play on one screen, and
// "states" is false when its engine has no save states. "cart" consoles play
// small cartridge files, also from a zip, and need nothing else.
const CONSOLES = {
  ps1: { name: "PlayStation", short: "PS1", maker: "Sony", color: "#c884e8", pads: 4 },
  ps2: { name: "PlayStation 2", short: "PS2", maker: "Sony", color: "#5b86ff", option: "pcsx2", big: true, pads: 4 },
  ps3: { name: "PlayStation 3", short: "PS3", maker: "Sony", color: "#b79af0", option: "rpcs3", big: true, pads: 4, states: false },
  psp: { name: "PSP", short: "PSP", maker: "Sony", color: "#2fb8c9", option: "ppsspp" },
  vita: { name: "PS Vita", short: "Vita", maker: "Sony", color: "#4f8dfd", option: "vita3k", big: true, pads: 4, states: false },
  nes: { name: "Nintendo NES", short: "NES", maker: "Nintendo", color: "#ff5a52", cart: true, pads: 4, files: ".nes" },
  snes: { name: "Super Nintendo", short: "SNES", maker: "Nintendo", color: "#a48bf0", cart: true, pads: 4, files: ".sfc and .smc" },
  gb: { name: "Game Boy", short: "GB", maker: "Nintendo", color: "#a5c63b", cart: true, files: ".gb" },
  gbc: { name: "Game Boy Color", short: "GBC", maker: "Nintendo", color: "#c86bff", cart: true, files: ".gbc" },
  gba: { name: "Game Boy Advance", short: "GBA", maker: "Nintendo", color: "#7f8cff", cart: true, files: ".gba" },
  nds: { name: "Nintendo DS", short: "DS", maker: "Nintendo", color: "#46b4f0", option: "melonds" },
  n3ds: { name: "Nintendo 3DS", short: "3DS", maker: "Nintendo", color: "#e0454f", option: "azahar", big: true },
  sms: { name: "Sega Master System", short: "Master System", maker: "Sega", color: "#ff4d5e", cart: true, pads: 2, files: ".sms and .sg" },
  gg: { name: "Sega Game Gear", short: "Game Gear", maker: "Sega", color: "#3fb6ff", cart: true, files: ".gg" },
  gen: { name: "Sega Genesis", short: "Genesis", maker: "Sega", color: "#ffc23d", cart: true, pads: 4, files: ".md, .gen, .smd and .bin" },
  xbox: { name: "Xbox", short: "Xbox", maker: "Microsoft", color: "#8fdc2c", option: "xemu", big: true, pads: 4, states: false },
  x360: { name: "Xbox 360", short: "360", maker: "Microsoft", color: "#7fc241", option: "xenia", big: true, pads: 4, states: false },
  a26: { name: "Atari 2600", short: "Atari 2600", maker: "Atari", color: "#ff8a3c", cart: true, pads: 2, files: ".a26 and .bin" },
  a78: { name: "Atari 7800", short: "Atari 7800", maker: "Atari", color: "#ff6f61", cart: true, pads: 2, files: ".a78" },
};
// In a browser (phones, tablets, Macs) window.JOY is there, and these are the consoles whose engines run in one.
const WEB = !!window.JOY, WEB_RUNS = ["ps1", "psp", "nes", "snes", "gb", "gbc", "gba", "nds", "sms", "gg", "gen", "a26", "a78"];
const HAND = WEB && document.documentElement.classList.contains("hand"); // a phone or tablet
const fingers = () => HAND && !pads.size; // only fingers: no buttons and no keys to talk about
const menuWay = () => (pads.size ? `Hold ${label("select")} + ${label("start")} for the menu` : HAND ? "Tap the screen, then Menu, for the menu" : "Press Esc for the menu");
const ALL_ = Object.keys(CONSOLES), ORDER = WEB ? ALL_.filter((k) => WEB_RUNS.includes(k)) : ALL_;
const hasStates = (sys) => !CONSOLES[sys] || CONSOLES[sys].states !== false;
const SYS = Object.fromEntries(ALL_.map((k) => [k, CONSOLES[k].name]));
const SHORT = Object.fromEntries(ALL_.map((k) => [k, CONSOLES[k].short]));
// A shelf of its own for the games made for Joydrome (originals.go). It behaves like a console in the menus.
const MADE = { name: "Joydrome Originals", short: "Originals", maker: "Joydrome", color: "#f0b429" };
SYS.made = MADE.name; SHORT.made = MADE.short;
// Originals that run in the window itself. Not a console of its own, so it stays out of every list.
Object.defineProperty(CONSOLES, "web", { value: { name: MADE.name, short: MADE.short, maker: MADE.maker, color: MADE.color, pads: 4, states: false } }); SYS.web = MADE.name; SHORT.web = MADE.short;
const onTab = (g, t = tab) => t === "all" || (t === "made" ? !!g.made : g.system === t && !g.made);
// What each separate emulator needs, in the order a player has to do it.
const EMULATORS = {
  pcsx2: { name: "PCSX2", site: "pcsx2.net", url: "https://pcsx2.net/downloads",
    steps: ["Open it once and follow its setup. It asks for a BIOS file copied from your own PS2.", "Open its controller settings and use Automatic Mapping for your pad."],
    saves: "PCSX2 keeps its own memory cards and save states. Its usual keys are F1 to save a state and F3 to load it." },
  rpcs3: { name: "RPCS3", site: "rpcs3.net", url: "https://rpcs3.net/download",
    steps: ["Download the PS3 system software from Sony's website and install it with File > Install Firmware.", "Open Pads and choose your controller.", "Games work as folders or ISO files. An encrypted ISO also needs its disc key."],
    saves: "RPCS3 keeps PS3 saves in its own folder. Games save the way they did on the console." },
  ppsspp: { name: "PPSSPP", site: "ppsspp.org", url: "https://www.ppsspp.org/download", steps: [], saves: "PPSSPP keeps its own saves." },
  melonds: { name: "melonDS", site: "melonds.kuribo64.net", url: "https://melonds.kuribo64.net/downloads.php", steps: ["Open Config > Input and hotkeys once and choose your controller's buttons."], saves: "melonDS keeps DS saves beside each game file." },
  xemu: { name: "xemu", site: "xemu.app", url: "https://xemu.app",
    steps: ["In Machine > Settings > System, choose the boot ROM and BIOS copied from your own Xbox, and a hard disk image. xemu's site has a blank disk image.", "Games need to be in the xemu disc format. The free extract-xiso tool converts full disc copies."],
    saves: "Xbox games save to xemu's hard disk image, the way they did on the console." },
  azahar: { name: "Azahar", site: "azahar-emu.org", url: "https://azahar-emu.org",
    steps: ["Open Emulation > Configure > Controls once and choose Auto Map for your controller.", "Games have to be decrypted copies from your own 3DS."], saves: "Azahar keeps its own 3DS saves." },
  vita3k: { name: "Vita3K", site: "vita3k.org", url: "https://vita3k.org",
    steps: ["Open it once and follow its setup. It asks for the PS Vita system software from Sony's website.", "Install your games in it with File > Install."], saves: "Vita3K keeps its own Vita saves." },
  xenia: { name: "Xenia", site: "xenia.jp", url: "https://xenia.jp/download",
    steps: ["Extract it to a folder of its own. Xenia Canary is the version to get.", "Xbox controllers work without any setup."],
    saves: "Xenia keeps Xbox 360 saves itself. Games save the way they did on the console." },
};
const ENGINE = Object.fromEntries(Object.entries(EMULATORS).map(([k, e]) => [k, e.name]));

// Settings that follow your account to other computers.
const SYNCED = ["looks", "pads", "keys", "mouseLook", "mouseSpeed", "volume", "filter", "grade", "reactive", "uiSound", "intro", "glow", "playFx", "rumble", "askPlayers", "ps1Pad", "stickDpad", "deadzone", "core", "shelves", "sortBy", "quickResume", "rewind", "hotkey", "clipLen", "bezel", "bezelOf", "bezelWhole", "music", "tune", "soundPack", "showcase", "phrases", "gifts", "ra", "crewVol", "fit", "fitOf", "bars", "stats", "statsAt", "quick", "notes"];

/* ---------- tiny DOM helper ---------- */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) listen(el, k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value" || k === "checked") { el[k] = v; if (k === "value") el.given = String(v); }
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

/* ---------- changing what is on screen without redrawing it ----------
   Every screen is built from scratch when something changes, and then compared
   with what is already there. Only the parts that differ are touched, so
   pictures do not reload, animations do not start over, and nothing flashes. */
function listen(el, type, fn) {
  if (!el.does) el.does = {};
  if (!(type in el.does)) el.addEventListener(type, (e) => {
    if (!el.does[type]) return;
    const r = el.does[type](e);
    // Whatever needs a moment shows at once that it heard you.
    if (type === "click" && el.nodeName === "BUTTON" && r && r.finally) { el.waits = (el.waits || 0) + 1; el.dataset.busy = ""; r.catch(() => {}).finally(() => { if (!--el.waits) delete el.dataset.busy; }); }
    return r;
  });
  el.does[type] = fn;
}
// These keep hold of their own input or picture, so they change as one piece.
const WHOLE = "svg, canvas, .entry, .iconview, .preview";
const keyOf = (n) => (n.nodeType === 1 ? n.dataset.key || n.dataset.cat || n.id || "" : "");
const matches = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b) && (a.nodeType !== 1 || a.type === b.type);
function patch(old, now) { // returns whichever of the two belongs on screen
  if (old === now) return old;
  if (!matches(old, now)) { old.replaceWith(now); return now; }
  if (old.nodeType !== 1) { if (old.data !== now.data) old.data = now.data; return old; }
  if (now.matches(WHOLE) || old.matches(WHOLE)) {
    if (!now.matches(".iconview, canvas") && old.isEqualNode(now)) return old;
    old.replaceWith(now); return now;
  }
  for (const { name } of [...old.attributes]) if (!now.hasAttribute(name) && name !== "data-busy") old.removeAttribute(name);
  for (const { name, value } of now.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  if (old.does || now.does) { for (const t of Object.keys(old.does || {})) if (!now.does || !now.does[t]) old.does[t] = null; for (const [t, fn] of Object.entries(now.does || {})) listen(old, t, fn); }
  patchAll(old, [...now.childNodes]);
  if (old.nodeName === "INPUT" || old.nodeName === "SELECT") {
    if (old.checked !== now.checked) old.checked = now.checked;
    // What someone is typing stays, unless the program itself changed it.
    if (/^(text|password)$/.test(old.type) ? old.given !== now.given : old.value !== now.value) old.value = now.value;
    old.given = now.given;
  }
  return old;
}
function patchAll(el, list) {
  const keep = new Set(list.map(keyOf).filter(Boolean)), byKey = new Map();
  for (const n of [...el.childNodes]) { const k = keyOf(n); if (!k || list.includes(n)) continue; if (keep.has(k) && !byKey.has(k)) byKey.set(k, n); else n.remove(); }
  let at = el.firstChild;
  for (const n of list) {
    const k = keyOf(n);
    let old = list.includes(at) && at !== n ? null : k ? byKey.get(k) : at && !keyOf(at) && matches(at, n) ? at : null;
    if (at === n) old = n;
    if (!old) { el.insertBefore(n, at); continue; }
    if (old !== at) el.insertBefore(old, at);
    at = patch(old, n).nextSibling;
  }
  while (at) { const next = at.nextSibling; at.remove(); at = next; }
}
const fill = (el, ...kids) => patchAll(el, kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false).map((k) => (k.nodeType ? k : document.createTextNode(k))));
// A different screen comes in whole; the same one is only brought up to date.
function show(el, now) { const old = el.firstElementChild; if (old && el.childNodes.length === 1 && old.className.split(" ")[0] === now.className.split(" ")[0]) patch(old, now); else el.replaceChildren(now); }

/* ---------- messages: one stacked column, so they never overlap ---------- */
function toast(text, bad) {
  const box = $("#toasts");
  // Good news clears old complaints.
  for (const t of [...box.children]) if (t.textContent === text || (!bad && t.classList.contains("bad") && Date.now() - t.at > 2500)) t.remove();
  const el = h("div", { class: "toast" + (bad ? " bad" : "") }, text);
  el.at = Date.now(); box.append(el);
  setTimeout(() => el.remove(), bad ? 7000 : 3200);
}

async function api(path, data, method) {
  const opt = data === undefined && !method ? {} : {
    method: method || "POST", headers: { "X-Joydrome": "1" },
    body: data instanceof Blob ? data : JSON.stringify(data || {}),
  };
  let r;
  try { r = await fetch(path, opt); } catch { throw new Error("Joydrome's background program has stopped. Close this window and open Joydrome again."); }
  const text = await r.text();
  const out = text ? JSON.parse(text) : null;
  if (!r.ok) { const e = new Error((out && out.error) || "That did not work."); e.code = r.status; throw e; }
  return out;
}
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };

/* ---------- state ---------- */
const DEFAULTS = {
  volume: 0.8, filter: "sharp", ps1Pad: "dualshock", stickDpad: true, deadzone: 0.15, bios: "auto",
  core: {}, lockDays: "7", newsSeen: "", askPlayers: true, rumble: true, ps1Engine: "builtin", pspEngine: "builtin", ndsEngine: "builtin", autoEase: true, extFullscreen: true, startFullscreen: false, pads: {}, keys: {}, mouseLook: {}, mouseSpeed: 1, turnWay: "left",
  looks: {}, online: true, relays: "", grade: "natural", allSound: false, reactive: "sparks", uiSound: 0.35, intro: true, glow: false, playFx: false,
  quality: "auto", lighter: {}, quick: "auto", fit: "fill", fitOf: {}, bars: "keep", barsOf: {}, stats: "off", statsAt: "bl", detail: "auto", shareGame: true, peerServer: "",
  shelves: { fav: {}, lists: {} }, sortBy: "played", quickResume: true, rewind: true, hotkey: "select", clipLen: "30", bezel: "auto", bezelOf: {}, bezelWhole: false, music: 0.25, tune: "auto", soundPack: "auto", showcase: "5", phrases: [], glassSize: 1, glassAlpha: 0.6, glassSticks: "on", glassBuzz: true, gifts: true, ra: true, micId: "", voiceVol: 1, crewVol: {}, notes: "on",
};
let S = { games: [], states: [], folders: [], engines: {}, bios: [], wallpapers: {}, running: "" };
let prefs = structuredClone(DEFAULTS);
let tab = "all"; // a console, or "all"
let mode = "browse"; // browse, loading, play, or guest (in a friend's game)

let prefsLoaded = false;
function adopt(state) {
  S = state;
  if (prefsLoaded) return; // after start-up this window holds the newest settings
  prefsLoaded = true;
  startFull();
  prefs = Object.assign(structuredClone(DEFAULTS), state.prefs);
  if (state.prefs && !state.prefs.since58) prefs.glow = false; // games fill the screen now; the light around them is a choice
  prefs.since58 = true;
  prefs.core = Object.assign(Object.fromEntries(ORDER.map((k) => [k, {}])), prefs.core);
}
let prefTimer;
function savePrefs() {
  clearTimeout(prefTimer);
  prefTimer = setTimeout(guard(() => api("/api/prefs", prefs)), 250);
}
// Every setting goes through here, so each place that shows it stays in step.
function setPref(key, value) {
  prefs[key] = value;
  if (SYNCED.includes(key)) prefs.changedAt = Date.now();
  savePrefs();
  if (PD) { PD.setVolume(prefs.volume); if (mode === "play") { PD.setPicture(prefs); if (/^bezel|^glow|^looks|^fit|^bars/.test(key)) frameGame(); if (/^clip/.test(key)) reel.start(PD); } }
  if (key === "music" || key === "tune") tunes.check();
  render();
}

const gameById = (id) => S.games.find((g) => g.id === id);
const visible = () => onShelf(S.games.filter((g) => onTab(g)));
const size = (n) => (n > 1e9 ? (n / 1e9).toFixed(1) + " GB" : n > 1e6 ? Math.round(n / 1e6) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
// The same, but it keeps counting while it is on the screen.
const ago = (t) => h("span", { "data-at": t }, when(t));
setInterval(() => { for (const e of document.querySelectorAll("[data-at]")) { const t = when(e.dataset.at); if (e.textContent !== t) e.textContent = t; } }, 5000);
function when(t) {
  const d = new Date(t), m = (Date.now() - d) / 6e4;
  if (m < 1) return "just now";
  if (m < 60) return Math.floor(m) + " min ago";
  if (d.toDateString() === new Date().toDateString()) return "today, " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

/* ---------- home ---------- */
// Two screens: "consoles" picks a machine, "home" is that machine's menu,
// with categories across and the chosen category's items going down.
let view = "consoles";
let cat = "games";
const spot = {}; // which item is highlighted in each category

function svg(paths, box = "0 0 48 48") {
  const t = document.createElement("template");
  t.innerHTML = `<svg class="line" viewBox="${box}" aria-hidden="true">${paths}</svg>`;
  return t.content.firstChild;
}
const ICON = {
  settings: '<path d="M6 14h20M36 14h6M6 34h6M22 34h20"/><circle cx="31" cy="14" r="5"/><circle cx="17" cy="34" r="5"/>',
  games: '<rect x="5" y="8" width="38" height="26" rx="4"/><path d="M20 15l10 6-10 6zM16 41h16"/>',
  saves: '<path d="M12 6h24v36L24 32 12 42z"/>',
  clips: '<rect x="5" y="12" width="28" height="24" rx="4"/><path d="M33 21l10-6v18l-10-6z"/>',
  find: '<circle cx="21" cy="21" r="12"/><path d="M30 30l11 11"/>',
  star: '<path d="M24 6l5.500 11.500L42 19l-9 8.500L35.500 40 24 33.500 12.500 40 15 27.500 6 19l12.500-1.500z"/>',
  talk: '<path d="M7 9h34v23H22l-9 8v-8H7z"/><path d="M15 17h18M15 24h12"/>',
  trophy: '<path d="M14 7h20v12a10 10 0 0 1-20 0zM24 29v9M15 41h18"/>',
  eye: '<path d="M4 24c5-9 12-14 20-14s15 5 20 14c-5 9-12 14-20 14S9 33 4 24z"/><circle cx="24" cy="24" r="6"/>',
  eyeoff: '<path d="M4 24c5-9 12-14 20-14s15 5 20 14c-5 9-12 14-20 14S9 33 4 24z"/><circle cx="24" cy="24" r="6"/><path d="M8 42 40 6"/>',
  bell: '<path d="M12 34c3-3 3-7 3-13a9 9 0 0 1 18 0c0 6 0 10 3 13zM20 39a4 4 0 0 0 8 0"/>',
  mic: '<rect x="18" y="6" width="12" height="22" rx="6"/><path d="M11 23a13 13 0 0 0 26 0M24 36v7"/>',
  hushed: '<rect x="18" y="6" width="12" height="22" rx="6"/><path d="M11 23a13 13 0 0 0 26 0M24 36v7M8 8l32 32"/>',
  phone: '<rect x="14" y="4" width="20" height="40" rx="4"/><path d="M21 38h6"/>',
  consoles: '<rect x="6" y="7" width="36" height="14" rx="3"/><rect x="6" y="27" width="36" height="14" rx="3"/><path d="M13 14h8M13 34h8"/>',
  add: '<path d="M24 9v30M9 24h30"/>',
  pad: '<path d="M14 14h20c7 0 9 18 6 21s-7-5-10-6H18c-3 1-7 9-10 6s-1-21 6-21z"/><path d="M13 22h7M16.500 18.500v7M31 22h.1"/>',
  picture: '<rect x="5" y="9" width="38" height="25" rx="3"/><path d="M17 41h14"/>',
  friends: '<circle cx="17" cy="17" r="7"/><path d="M5 40c0-9 5-14 12-14s12 5 12 14"/><circle cx="34" cy="20" r="5"/><path d="M34 29c6 0 9 4 9 11"/>',
  wins: '<path d="M14 7h20v12a10 10 0 0 1-20 0zM14 11H6c0 8 4 11 9 11M34 11h8c0 8-4 11-9 11M24 29v9M15 41h18"/>',
  look: '<path d="M24 6C13 6 5 14 5 24s8 18 18 18c4 0 5-3 3-6s0-6 4-6h6c4 0 7-3 7-8C43 12 34 6 24 6z"/><circle cx="15" cy="21" r="2"/><circle cx="23" cy="14" r="2"/><circle cx="33" cy="18" r="2"/>',
  full: '<path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30"/>',
};
// Real photographs of the consoles (see licenses/console-photos.txt). "All games" and Joydrome's own games show a few things at once.
const photo = (t) => h("img", { class: "photo", src: `consoles/${t}.webp`, alt: "", draggable: "false" });
const fan = (list) => h("span", { class: "fan", style: `--n:${list.length}` }, list.map((e, i) => { e.style.setProperty("--i", i - (list.length - 1) / 2); return e; }));
function consoleFace(t) {
  if (t === "all") return fan(["snes", "psp", "ps1"].map(photo));
  if (t === "made") { const l = S.games.filter((g) => g.made && g.hasArt).slice(0, 3); return l.length ? fan(l.map((g) => h("img", { class: "photo box", src: `/art/${g.id}?v=${g.artVersion}`, alt: "", draggable: "false" }))) : svg(ICON.star); }
  return photo(t);
}
const isMachine = (t) => t === "all" || t === "made" || !!CONSOLES[t];
const CATS = [["settings", "Settings"], ["games", "Games"], ["saves", "Saved games"], ["clips", "Clips"], ["friends", "Friends"], ["wins", "Achievements"], ["consoles", "Consoles"]];

function art(g, text) {
  return h("div", { class: "art", "data-sys": g.system },
    g.hasArt ? h("img", { src: `/art/${g.id}?v=${g.artVersion}`, alt: "" }) : h("b", {}, text || SHORT[g.system] || "?"));
}
const facts = (g) => g.made ? [tab === "all" && MADE.short, g.made.tagline].filter(Boolean).join(". ") : [tab === "all" && SHORT[g.system], g.region, g.format, size(g.size), g.discs.length > 1 && g.discs.length + " discs"].filter(Boolean).join(", ");
const slotName = (s) => (s === "auto" ? "Where you last quit" : "Slot " + s);

function items(c) {
  const list = visible();
  if (c === "clips") return clipItems();
  if (c === "games") return [
    ...(S.games.length > 1 ? [findItem(list.length)] : []),
    ...list.map((g) => ({
      key: "g-" + g.id, game: g, title: g.title, pic: () => art(g), sub: (isFav(g.id) ? "\u2605 " : "") + facts(g), run: () => chooseGame(g),
      info: () => [art(g), h("h2", {}, g.title), g.made && h("p", { class: "tagline" }, g.made.tagline), g.made && h("p", {}, g.made.about),
        h("p", {}, ...[g.made ? g.made.players : g.system ? SYS[g.system] : "Joydrome could not tell which console this is for", g.serial, g.lastPlayed > "0002" && ["Played ", ago(g.lastPlayed)], played(g.id) > 60 && spent(played(g.id)) + " in total", g.note].filter(Boolean).flatMap((x, i) => (i ? [". ", x] : [x])).flat()),
        h("div", { class: "row" },
          h("button", { class: "main", tabindex: "-1", onclick: () => chooseGame(g) }, g.system ? "Play" : "Choose its console"),
          WAYS[g.system] && !g.made && h("button", { tabindex: "-1", onclick: () => openSplit(g) }, "Split screen"),
          onlineKind(g) && h("button", { tabindex: "-1", onclick: () => openTogether(g) }, "Play online"),
          hasOnline(g.system) && !g.made && h("button", { tabindex: "-1", onclick: () => openOnline(g) }, "Play online"),
          g.made && h("button", { tabindex: "-1", onclick: () => openMade(g) }, "About and controls"),
          h("button", { tabindex: "-1", onclick: () => openGameMenu(g) }, "Game menu"))],
    })),
    tab === "made" ? { key: "more", title: "More games to come", sub: "They arrive here with updates", pic: () => svg(ICON.star), run: () => openSettings("news"),
      info: () => [h("h2", {}, "Joydrome Originals"), h("p", {}, "Games made for Joydrome, built in and free. New ones, and new versions of these, arrive with updates by themselves.")] } :
    { key: "add", title: "Add a game", sub: WEB ? "Choose game files on this device" : "Or drop the file anywhere on this window", pic: () => svg(ICON.add), run: openAdd,
      info: () => [h("h2", {}, list.length ? "Add a game" : "No games here yet"),
        h("p", {}, "Choose a game file. Joydrome copies it in, works out the console and lists it under Games."),
        h("p", {}, "Anything you put in the games folder yourself shows up within a few seconds too.")] },
  ];
  if (c === "saves") {
    const out = S.states.map((s) => [s, list.find((g) => g.id === s.id)]).filter(([, g]) => g && !engineFor(g)).map(([s, g]) => {
      const pic = `/states/${s.id}/${s.slot}.jpg?v=${Date.parse(s.time)}`, go = () => play(g, `/states/${s.id}/${s.slot}.state`);
      return { key: `s-${s.id}-${s.slot}`, game: g, title: g.title, sub: slotName(s.slot) + ", " + when(s.time), run: go,
        pic: () => (s.thumb ? h("img", { src: pic, alt: "" }) : art(g)),
        info: () => [s.thumb ? h("img", { src: pic, alt: "" }) : art(g), h("h2", {}, g.title), h("p", {}, slotName(s.slot) + ". Saved " + when(s.time) + "."),
          h("button", { class: "main", tabindex: "-1", onclick: go }, "Continue from here")] };
    });
    const eng = tab !== "all" && engineFor({ system: tab });
    if (eng) out.push({ key: "s-ext", title: `${SHORT[tab]} saves are kept by ${ENGINE[eng]}`, sub: "They stay there between sessions", pic: () => svg(ICON.saves), run: () => openSettings(tab),
      info: () => [h("h2", {}, SHORT[tab] + " saves"), h("p", {}, EMULATORS[eng].saves)] });
    else if (tab !== "all" && !hasStates(tab)) out.push({ key: "s-in", title: `${SHORT[tab]} games save by themselves`, sub: "Use the game's own save menu", pic: () => svg(ICON.saves), run: () => setCat("games"),
      info: () => [h("h2", {}, SHORT[tab] + " saves"), h("p", {}, `Save inside the game, the way you did on the console. Joydrome keeps a separate set for each person who signs in.`)] });
    else if (!out.length) out.push({ key: "s-none", title: "Nothing saved yet", sub: "Save and quit keeps your place", pic: () => svg(ICON.saves), run: () => setCat("games"),
      info: () => [h("h2", {}, "Nothing saved yet"), h("p", {}, "While playing, open the menu and choose Save state, or Save and quit. Each save then appears here with a picture.")] });
    return out;
  }
  if (c === "friends") return friendItems();
  if (c === "wins") return winItems(list);
  if (c === "consoles") return DECK.map((t) => ({
    key: "c-" + t, title: t === "all" ? "All games" : SYS[t], sub: count(t) + (t === tab ? ", open now" : ""),
    pic: () => consoleFace(t), run: () => openConsole(t),
    info: () => [h("h2", {}, t === "all" ? "All games" : SYS[t]), h("p", {}, t === "all" ? "Every console in one list." : t === "made" ? "Games made for Joydrome. New ones arrive with updates." : "Plays inside Joydrome.")] }));
  return [
    ...PAGE_GROUPS.flatMap(([, ps]) => ps).map(([p, name, sub, ic]) => ({ key: "set-" + p, title: name, sub,
      pic: () => (isMachine(p) ? consoleFace(p) : svg(ICON[ic])), run: () => openSettings(p), info: () => [h("h2", {}, name), h("p", {}, sub + ".")] })),
    { key: "set-full", title: "Fullscreen", sub: HAND ? "Uses the whole screen" : "F11 on the keyboard", pic: () => svg(ICON.full), run: toggleFullscreen, info: () => [h("h2", {}, "Fullscreen"), h("p", {}, "Fills the screen, or goes back to a window.")] },
  ];
}
const count = (t) => { const n = S.games.filter((g) => onTab(g, t)).length; return n === 1 ? "1 game" : n + " games"; };

let current = []; // the items on screen
const here = () => current.find((i) => i.key === spot[cat]) || (cat === "games" && current.find((i) => i.game)) || current[0];

function render() {
  const key = document.activeElement && document.activeElement.dataset.key, inLayer = layers.some((l) => l.el.contains(document.activeElement));
  const w = $("#where");
  w.hidden = view === "consoles";
  w.textContent = tab === "all" ? "All games" : SYS[tab];
  w.dataset.sys = tab;
  if (S.running) show($("#screen"), runningScreen());
  else if (view === "consoles") { show($("#screen"), consolePicker()); deckTo(deckAt, true); }
  else drawHome();
  renderPadChip();
  renderMe();
  applyLook();
  renderLegend();
  for (const l of layers) l.render();
  if (key && !inLayer && mode === "browse") focusGame();
}

/* ---- the first screen: a ring of consoles ---- */
const DECK = ["made", ...ORDER, "all"];
let lastConsole = "ps1", deckAt = 0;
const waits = {}; const later_ = (k, f, ms) => { clearTimeout(waits[k]); waits[k] = setTimeout(f, ms); };

function consolePicker() {
  deckAt = Math.max(0, DECK.indexOf(peek || lastConsole));
  const recent = recentGames().slice(0, 1);
  const el = h("div", { class: "pick" },
    h("div", { class: "deck" }, DECK.map((t, i) => h("button", { class: "console", "data-sys": t, "data-key": "k-" + t, onfocus: () => deckTo(i), onclick: (e) => { if (e.detail && deckAt !== i) return deckTo(i); openConsole(t); } },
      h("span", { class: "machine" }, consoleFace(t)), h("b", {}, t === "all" ? "All games" : SHORT[t]), h("span", {}, count(t))))),
    h("div", { class: "nameplate" }, h("h2", {}), h("p", {})),
    recent.length > 0 && h("div", { class: "resumes" }, recent.map((g, i) => h("button", { class: "resume", "data-key": i ? "resume" + i : "resume", onclick: () => chooseGame(g) }, h("span", { class: "pic" }, lastShot(g)), h("span", {}, h("small", {}, "Last played ", ago(g.lastPlayed)), h("strong", {}, g.title))))));
  return el;
}
function deckTo(i, quiet) {
  if (HAND && !quiet && !ring.busy && i !== deckAt && document.querySelector(".deck .console")) return ring.go(i);
  const all = document.querySelectorAll(".deck .console");
  if (!all.length) return;
  const moved = i !== deckAt; deckAt = i;
  // The ring closes: from the last console, right goes to the first.
  all.forEach((b, k) => { let o = k - i; const n = all.length; if (o > n / 2) o -= n; if (o < -n / 2) o += n; b.style.setProperty("--o", o); b.style.zIndex = 50 - Math.abs(o); b.toggleAttribute("data-on", !o); });
  const t = DECK[i]; peek = t; if (t !== "all") lastConsole = t;
  const np = $(".nameplate");
  if (np) { $("h2", np).textContent = t === "all" ? "Everything" : SYS[t]; $("p", np).textContent = t === "all" ? `${count("all")} in one list` : S.games.some((g) => onTab(g, t)) ? count(t) + (t === "made" ? ", made for Joydrome" : "") : "No games yet. Open it to add one."; if (moved) { np.classList.remove("in"); void np.offsetWidth; np.classList.add("in"); } }
  if (HAND && moved) later_("look", function wait() { if (ring.busy) later_("look", wait, 110); else applyLook(); }, 170); else applyLook();
  if (moved && !quiet) { chime("move"); if (document.activeElement !== all[i]) all[i].focus({ preventScroll: true }); }
}
function openConsole(t) {
  const entering = view === "consoles" || t !== tab;
  tab = peek = t; if (t !== "all") lastConsole = t; cat = "games"; spot.games = null; view = "home";
  $("#screen").replaceChildren(); render(); focusGame();
  if (entering) { chime("open"); splash(t); }
}
// A short curtain in the console's own style. It never blocks the buttons.
let splashTimer;
function splash(t) {
  const el = $("#splash");
  clearTimeout(splashTimer); el.hidden = true;
  if (!prefs.intro || calm.matches || layers.length || mode !== "browse") return;
  el.replaceChildren(h("div", { class: "curtain" }, h("i", {}), h("i", {}), h("i", {}), h("i", {}), h("i", {})), h("strong", {}, t === "all" ? "All games" : SYS[t]));
  void el.offsetWidth; el.hidden = false;
  splashTimer = setTimeout(() => { el.hidden = true; }, 1150);
}

// The menu stays in the page while you move, so everything can glide.
function drawHome() {
  let el = $(".home");
  if (!el) {
    el = h("div", { class: "home", onwheel: (e) => { const l = document.body.dataset.layout; if (l !== "grid" && Math.abs(e.deltaY) > 4 && !e.target.closest(".info")) { const n = performance.now(); if (n - (el.wheeled || 0) > 55) { el.wheeled = n; step(e.deltaY > 0 ? 1 : -1); } } } },
      h("div", { class: "cats" }, CATS.map(([c, name], i) => h("button", { "data-cat": c, style: `--n:${i}`, tabindex: "-1", onclick: () => setCat(c) }, svg(ICON[c]), h("span", {}, name)))),
      h("div", { class: "below" }, h("div", { class: "items" }), h("div", { class: "info" })));
    $("#screen").replaceChildren(el);
  }
  el.dataset.sys = tab;
  const at = CATS.findIndex(([c]) => c === cat);
  el.style.setProperty("--i", at);
  for (const b of el.querySelectorAll("[data-cat]")) { b.setAttribute("aria-current", String(b.dataset.cat === cat)); b.classList.toggle("after", CATS.findIndex(([c]) => c === b.dataset.cat) > at); }
  current = items(cat);
  spot[cat] = here().key;
  const list = $(".items", el), same_ = list.dataset.cat === cat + tab, top = same_ ? list.scrollTop : 0;
  list.dataset.cat = cat + tab;
  fill(list, current.map((it) => h("button", { class: "item", "data-key": it.key, "aria-current": String(it.key === spot[cat]),
    onpointerdown: () => { wasHere = it.key === spot[cat]; }, onfocus: () => highlight(it.key),
    // With the mouse, the first click on a game shows it and the second opens it.
    onclick: (e) => { if (e.detail === 0 || wasHere || (HAND && $(".info").offsetParent === null) || !it.game) pick(it); else highlight(it.key); } },
  h("span", { class: "pic" }, it.pic()), h("span", { class: "words" }, h("strong", {}, it.title), h("small", {}, it.sub)))));
  if (list.scrollTop !== top) list.scrollTop = top;
  if (!same_) { el.classList.remove("in"); void el.offsetWidth; el.classList.add("in"); }
  place();
}
let wasHere = false; // the press began on the highlighted item
function pick(it) { burst($(`.item[data-key="${CSS.escape(it.key)}"]`), true); chime("ok"); if (HAND && it.game && $(".info").offsetParent === null) return openGameMenu(it.game); it.run(); }
// Tells every item how far it is from the highlighted one; the styles do the rest.
function place() {
  const at = current.indexOf(here()), list = $(".items");
  list.style.setProperty("--at", at);
  [...list.children].forEach((b, i) => { b.style.setProperty("--o", i - at); b.setAttribute("aria-current", String(i === at)); });
  const it = here(), el = $(".home");
  // While a finger is moving through the list only the list moves. The page beside it follows once it rests.
  if (HAND && ring.busy) return;
  // Another item slides in; the same one only changes what is new.
  const info = $(".info"), of = tab + cat + it.key, same_ = info.dataset.of === of;
  info.dataset.of = of;
  if (same_) fill(info, it.info().flat()); else info.replaceChildren(...it.info().flat().filter(Boolean));
  el.style.setProperty("--pic", it.game && it.game.hasArt ? `url("/art/${it.game.id}?v=${it.game.artVersion}")` : "none");
}
function highlight(key) {
  if (spot[cat] === key) return;
  spot[cat] = key; place(); chime("move");
}
function step(by) { highlight(current[Math.max(0, Math.min(current.length - 1, current.indexOf(here()) + by))].key); focusGame(); }
function setCat(c) { if (c !== cat) chime("move"); cat = c; drawHome(); focusGame(); }

function runningScreen() {
  const r = gameById(S.running), name = (r && ENGINE[engineFor(r)]) || "its emulator";
  return h("div", { class: "empty" },
    h("h2", {}, `${r ? r.title : "Your game"} is running in ${name}`),
    h("p", {}, `Use ${name}'s own menu to save or change settings. This screen comes back when you close it.`),
    h("button", { "data-key": "stop", onclick: guard(() => api("/api/stop", {})) }, "Close game"));
}

// What happens when you press a game: straight in, or a short menu if there
// is a save to continue from.
function chooseGame(g) {
  if (!g.system) return openGame(g.id);
  const eng = engineFor(g), who = lastPerson(), as = who.kind === "acc" ? "?as=" + who.acc.pk : who.kind === "guest" ? "?as=guest" : "";
  if (eng && !S.engines[eng]) return openSetup(g, eng);
  if (eng || !hasStates(g.system)) return play(g, undefined, undefined, who);
  if (as && !isNative(g)) return play(g);
  const open_ = (saves) => {
   if (!saves.length) return play(g, undefined, undefined, who);
   if (prefs.quickResume && saves[0].slot === "auto") return resume(g, `/states/${g.id}/auto.state${as}`, who);
   openLayer((layer) => {
    const go = (state) => () => { layer.close(); play(g, state, undefined, who); };
    return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, g.title), as && h("p", { class: "note" }, `Saves of ${nameFor(who)}`),
      h("div", { class: "menu" },
        saves.map((s, i) => h("button", { class: i ? "" : "main", "data-first": !i, "data-key": "go-" + s.slot, onclick: go(`/states/${g.id}/${s.slot}.state${as}`) },
          `${i ? "" : "Continue: "}${slotName(s.slot)}, ${when(s.time)}`)),
        h("button", { "data-key": "go-new", onclick: go() }, "Start from the beginning"),
        h("button", { class: "quiet", "data-key": "go-back", onclick: () => layer.close() }, "Back"))));
   });
  };
  if (as) api(`/api/states/${g.id}${as}`).then(open_, (e) => toast(e.message, true)); else open_(S.states.filter((s) => s.id === g.id));
}

// Everything about one game in one list, so a controller reaches all of it.
function openGameMenu(g) {
  const eng = engineFor(g), saves = eng ? [] : S.states.filter((s) => s.id === g.id);
  openLayer((layer) => {
    const item = (k, t, fn, cls) => h("button", { "data-key": "gm-" + k, class: cls || "", "data-first": cls === "main", onclick: () => { layer.close(); fn(); } }, t);
    return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, g.title), h("p", { class: "note" }, [SYS[g.system], played(g.id) > 60 && spent(played(g.id)) + " played", "Level " + gameLevel(g).level].filter(Boolean).join(", ")),
      h("div", { class: "menu" },
        item("play", saves.length ? `Continue, ${when(saves[0].time)}` : g.system ? "Play" : "Choose its console", () => (saves.length ? play(g, `/states/${g.id}/${saves[0].slot}.state`) : chooseGame(g)), "main"),
        saves.length > 0 && item("saves", "All save states", () => chooseGame(g)),
        saves.length > 0 && item("new", "Start from the beginning", () => play(g)),
        item("fav", isFav(g.id) ? "Remove from favorites" : "Add to favorites", () => setFav(g, !isFav(g.id))),
        item("lists", "Collections", () => openLists(g)),
        CHEATS[g.system] && !eng && item("codes", "Cheat codes", () => openCheats(g)),
        WAYS[g.system] && !g.made && item("split", "Split screen", () => openSplit(g)),
        g.made && item("made", "About and controls", () => openMade(g)),
        onlineKind(g) && item("together", "Play online", () => openTogether(g)),
        hasOnline(g.system) && !g.made && item("online", "Play online", () => openOnline(g)),
        item("wins", "Achievements and goals", () => openWins(g.id)),
        item("name", "Name, console and cover", () => openGame(g.id)),
        g.system && item("sys", SHORT[g.system] + " settings", () => openSettings(g.system)),
        h("button", { class: "quiet", "data-key": "gm-back", onclick: () => layer.close() }, "Back"))));
  });
}

// A game made for Joydrome: what it is and how to play it.
function openMade(g) {
  const m = g.made;
  openLayer((layer) => h("div", { class: "panel one" }, h("section", { class: "madeof" }, h("h3", {}, g.title), h("p", { class: "tagline" }, m.tagline), h("p", {}, m.about),
    h("div", { class: "row", style: "margin:16px 0" }, h("button", { class: "main", "data-first": true, "data-key": "made-play", onclick: () => { layer.close(); chooseGame(g); } }, "Play"), h("button", { class: "quiet", "data-key": "made-back", onclick: () => layer.close() }, "Back")),
    h("ul", {}, (m.features || []).map((f) => h("li", {}, f))), h("p", {}, m.players),
    h("h4", {}, "Controls"), h("dl", { class: "keys" }, (m.controls || []).filter(([k]) => !(HAND && /keyboard/i.test(k))).flatMap(([k, t]) => [h("dt", {}, k), h("dd", {}, t)])), m.rights && h("p", { class: "note", style: "margin-top:18px" }, m.rights))));
}

function openSetup(g, eng) {
  const e = EMULATORS[eng];
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {},
    h("h3", {}, `${g.title} needs ${e.name}`),
    h("p", { class: "note" }, CONSOLES[g.system].option ? `You chose to run ${SHORT[g.system]} games in ${e.name}. Set it up once:`
      : `${SYS[g.system]} games are too demanding to run inside this window, so Joydrome starts them in ${e.name} and comes back when you finish. You set it up once:`),
    S.canInstall && h("div", { class: "row", style: "margin-bottom:16px" }, h("button", { class: "main", "data-first": true, "data-key": "inst", onclick: () => { layer.close(); installEngine(eng); } }, `Install ${e.name} for me`)),
    h("ol", {},
      h("li", {}, S.canInstall ? "Or get it yourself from " : "Get it from ", h("a", { href: e.url, target: "_blank", rel: "noopener" }, e.site), "."),
      e.steps.map((t) => h("li", {}, t)),
      h("li", {}, "Come back and press Find it.")),
    h("div", { class: "row" },
      h("button", { class: S.canInstall ? "" : "main", "data-first": !S.canInstall, "data-key": "find", onclick: guard(async () => { adopt(await api("/api/engine", { name: eng, path: "" })); layer.close(); render(); toast(e.name + " is ready"); }) }, "Find it"),
      h("button", { "data-key": "locate", onclick: () => { layer.close(); openSettings(g.system); } }, "Choose the program file"),
      h("button", { class: "quiet", "data-key": "later", onclick: () => layer.close() }, "Not now")))));
}

/* ---- adding games ---- */
function openAdd() { openBrowser("game"); }

function upload(file, card, label) {
  return new Promise((ok, bad) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `/api/import/${encodeURIComponent(file.name)}?system=${tab === "all" || tab === "made" ? "" : tab}`);
    x.setRequestHeader("X-Joydrome", "1");
    x.upload.onprogress = (e) => { const p = Math.round(e.loaded / Math.max(1, e.total) * 100); card.textContent = p < 100 ? `${label} ${p}%` : `Finishing ${file.name}`; };
    x.onload = () => { if (x.status === 204) return ok(); let m; try { m = JSON.parse(x.response).error; } catch { m = file.name + " could not be added."; } bad(new Error(m)); };
    x.onerror = () => bad(new Error(file.name + " could not be copied."));
    x.send(file);
  });
}
let adding = false;
async function addFiles(list) {
  const files = [...list];
  if (!files.length) return;
  if (WEB) return addPicked(await JOY.put(files));
  if (adding) return toast("Wait for the current game to finish copying", true);
  adding = true;
  const before = new Set(S.games.map((g) => g.id)), card = h("div", { class: "toast" });
  $("#toasts").append(card);
  let failed = 0;
  for (const [i, f] of files.entries()) {
    const label = `Adding ${f.name}` + (files.length > 1 ? ` (${i + 1} of ${files.length})` : "") + ",";
    card.textContent = label;
    try { await upload(f, card, label); } catch (e) { failed++; toast(e.message, true); }
  }
  card.remove(); adding = false;
  if (failed === files.length) return;
  try { adopt(await api("/api/scan", {})); } catch (e) { return toast(e.message, true); }
  const fresh = S.games.filter((g) => !before.has(g.id));
  if (fresh.length) announce(fresh);
  else toast(files.some((f) => /\.(bin|cue)$/i.test(f.name)) ? "Copied, but no game could be read. Add the BIN and CUE files together." : "Copied, but Joydrome could not read a game in it.", true);
  if (mode === "browse") showNew(fresh);
}
function announce(fresh) { toast(fresh.length === 1 ? `${fresh[0].title} is in Games` + (fresh[0].system ? ` under ${SHORT[fresh[0].system]}` : "") : fresh.length + " games added"); }
function showNew(fresh) {
  // The screen goes to the section the game landed in, also behind an open
  // panel, so it is right there when the panel closes.
  if (fresh.length && mode === "browse") {
    const g = fresh.at(-1), kinds = new Set(fresh.map((x) => (x.made ? "made" : x.system || "all")));
    if (view === "consoles" || (tab !== "all" && [...kinds].some((k) => k !== tab))) tab = kinds.size === 1 ? [...kinds][0] : "all";
    peek = tab; if (tab !== "all") lastConsole = tab;
    view = "home"; cat = "games"; spot.games = "g-" + g.id;
  }
  render();
  if (!layers.length) focusGame();
}

const rescan = guard(async () => {
  adopt(await api("/api/scan", {}));
  render();
  toast(S.games.length === 1 ? "1 game found" : S.games.length + " games found");
});

/* ---------- starting a game ---------- */
function engineFor(g) {
  const c = CONSOLES[g.system] || {};
  if (WEB) return null;
  return c.option && prefs[g.system + "Engine"] === c.option ? c.option : null;
}

let PD = null;       // the player inside the iframe
let playing = null;  // { game, discs, players }
let pending = null;

const isCart = (sys) => !!(CONSOLES[sys] && CONSOLES[sys].cart);
const isNative = (g) => (S.native || []).includes(g.system) && (isCart(g.system) || prefs[g.system + "Engine"] !== "browser" && !/^(ZIP|7Z)$/.test(g.format));
// Gets the engine and console files a game needs. False means the player has
// something to do first, and has been shown what.
async function prepare(g, again) {
  const c = CONSOLES[g.system];
  if (WEB) { if (g.system === "web" || WEB_RUNS.includes(g.system)) return true; toast(`${SHORT[g.system]} games play in Joydrome for Windows. ${HAND ? "Phones and tablets" : "Browsers"} cannot run that engine.`, true); return false; }
  if (c.cart) { // part of Joydrome; only fetched again if the file went missing
    if ((S.native || []).includes(g.system)) return true;
    if (!S.canInstall) { toast(`The ${SHORT[g.system]} engine needs Windows.`, true); return false; }
    return getCore(g.system);
  }
  if (!c.big) return true;
  if (/^(ZIP|7Z)$/.test(g.format)) { toast("Extract this game first, then add the file inside.", true); return false; }
  if (!(S.native || []).includes(g.system)) {
    if (!S.canInstall) { toast(`The ${SHORT[g.system]} engine needs Windows.`, true); return false; }
    if (!(await getCore(g.system))) return false;
  }
  const list = await api("/api/needs/" + g.system);
  if (list.every((n) => n.have)) return true;
  openNeeds(g.system, list, again);
  return false;
}
const play = guard(async (g, state, split, who, special) => {
  if (mode !== "browse" || S.running) return;
  if (!g.system) return openGame(g.id);
  const eng = engineFor(g);
  if (eng) {
    if (!S.engines[eng]) return openSetup(g, eng);
    await api("/api/launch/" + g.id, { fullscreen: prefs.extFullscreen, disc: 0 });
    S.running = g.id; render(); shareStatus();
    return;
  }
  if (!(await prepare(g, () => play(g, state, split, who, special))) || mode !== "browse") return;
  // Whose saves: everyone with a seat, or whoever pressed Play.
  who = split ? split.seats.map(personOf) : [who || lastPerson()];
  if (!isNative(g) && g.system !== "web") who = [ME];
  mode = "loading"; playing = { game: g, discs: 1, split: split || null, who, special: special || null, lead: document.body.classList.contains("pad-nav") && pads.has(lastPad) ? lastPad : undefined };
  pending = { id: g.id, prefs, state };
  $("#loadTitle").textContent = g.title;
  PlayerHost.progress("Getting the player ready", 0);
  $("#loading").hidden = false;
  $("#stage").hidden = false;
  frameGame();
  $("#browse").inert = true;
  if (document.activeElement) document.activeElement.blur();
  if (HAND) sideways();
  if (g.system === "web") return startWeb(g);
  if (!isNative(g)) { $("#player").src = "player.html"; return; }
  const game = PD = new NativeGame(g, Object.assign({ who: split || !CONSOLES[g.system].pads ? who : table(who[0]) }, split));
  try {
    for (const p of signedPlayers(who)) if (p.busy) { PlayerHost.progress(`Getting ${p.acc.name}'s saves`, 0); await Promise.race([p.busy, new Promise((r) => setTimeout(r, 30000))]); }
    PlayerHost.progress(CONSOLES[g.system].big ? "Starting. The first time can take several minutes while the engine prepares the game" : "Starting", 0);
    await game.start(state);
    if (PD !== game) return;
    game.running = true;
    PlayerHost.started(null, game.tiles[0].info.discs);
  } catch (e) {
    if (PD !== game) return;
    game.close(); PD = null;
    if (e.message === "needs") { PlayerHost.failed(""); return prepare(g, () => play(g, state, split, undefined, special)); }
    if (e.message === "runtime") { PlayerHost.failed(""); return openRuntime(() => play(g, state, split, undefined, special)); }
    if (CONSOLES[g.system].big) return PlayerHost.failed(e.message === "missing" ? "The engine file is missing. Try again to download it." : e.message);
    if (e.message !== "missing" || split) return PlayerHost.failed(e.message === "missing" ? "This game's file type cannot be played in split screen. Extract it first." : e.message);
    $("#player").src = "player.html"; // the in-browser engine can still read this one
  }
});

// Made during a tap, so that a game's sound may start (see player.js).
let spare = null, lentOut = null;
window.joyTap = null; window.joyConnect = AudioNode.prototype.connect; // kept here, so that a game that ended is not kept with it
if (WEB) AudioNode.prototype.connect = function (to, ...r) { if (window.joyTap && to === this.context.destination) window.joyTap(this); return window.joyConnect.call(this, to, ...r); };
if (WEB) for (const t of ["touchend", "click", "keydown"]) window.addEventListener(t, () => { if (mode !== "browse") return; if (!spare) try { spare = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } if (spare.state !== "running") spare.resume().catch(() => {}); }, true);
// Called by player.js.
window.PlayerHost = {
  ready(pd) { PD = pd; pd.start(pending).catch((e) => PlayerHost.failed(e.message)); },
  progress(text, part) {
    $("#loadBar").style.width = Math.round(Math.min(1, part) * 100) + "%";
    $("#loadText").textContent = text + (part > 0 && part < 1 ? " " + Math.round(part * 100) + "%" : "");
  },
  started(info, discs) {
    mode = "play"; playing.discs = discs || 1;
    $("#loading").hidden = true;
    document.body.classList.add("gaming"); // the menus are not drawn at all while you play
    muteUntilReleased();
    frameGame(); setTimeout(frameGame, 2500);
    shareStatus(); inviteSeats(); countPlayers(playing.game, 0, true); began();
    if (playing.special) return playing.special.began();
    const p1 = playing.who[0];
    if (glassOn() || (PD && PD.web && fingers())) return;
    toast((p1.kind !== "me" && !playing.split ? `Playing as ${nameFor(p1)}. ` : "") + menuWay());
  },
  failed(msg) { if (msg) toast(msg, true); leave(); },
  warn(msg) { toast(msg, true); },
  mouse(x, y) { mouseMoved(x, y); }, sound() { const c = spare; spare = null; lentOut = c; return c && c.state !== "closed" ? c : null; }, touch() { fingerAt = Date.now(); glass.on = true; glass.peek = Date.now() + 3500; },
  slow(still) { gameIsSlow(still); },
  key(e) { onKey(e); },
};

async function leave() {
  const special = playing && playing.special, last_ = playing && playing.game.id;
  ended();
  const played_ = signedPlayers(playing && playing.who);
  if (PD && PD.lan) closeRoom();
  peopleAt = 0;
  endSharing();
  $("#player").src = "about:blank";
  if (PD && (PD.native || PD.web)) PD.close();
  PD = null; playing = null; mode = "browse";
  window.joyTap = null; if (lentOut) { lentOut.close().catch(() => {}); lentOut = null; }
  if (awake) { awake.release().catch(() => {}); awake = null; }
  if (HAND) { try { screen.orientation.unlock(); } catch { /* never locked */ } setTimeout(turnTick, 0); }
  while (layers.length) layers[layers.length - 1].close(true);
  $("#stage").hidden = true;
  document.body.classList.remove("gaming");
  $("#browse").inert = false;
  muteUntilReleased();
  if (last_) await api("/api/time/" + last_, { seconds: 0 }).catch(() => {});
  await refresh();
  shareStatus();
  checkWins();
  focusGame();
  syncSoon();
  if (special) special.left();
  lookSoon();
  setTimeout(() => { for (const p of played_) bring(p); }, 1500); // the engine needs a moment to write its files
}
const refresh = guard(async () => {
  const before = new Set(S.games.map((g) => g.id)), first = !prefsLoaded;
  adopt(await api("/api/state"));
  const fresh = S.games.filter((g) => !before.has(g.id));
  render();
  if (first || !fresh.length || adding) return;
  announce(fresh); checkWins();
  if (view === "home" && !layers.length && fresh.some((g) => onTab(g))) { cat = "games"; spot.games = "g-" + fresh.at(-1).id; render(); focusGame(); }
});
// The program looks through the game folders right away and says so if it
// finds something, instead of waiting for its next round.
const lookNow = () => fetch("/api/look", { method: "POST", headers: { "X-Joydrome": "1" } }).catch(() => {});
// Puts the highlight back where it belongs on the current screen.
function focusGame() {
  if (layers.length) return;
  const key = S.running ? "stop" : view === "consoles" ? "k-" + DECK[deckAt] : here() && here().key;
  const el = $("#browse").querySelector(`[data-key="${key}"]`);
  if (el) { el.focus({ preventScroll: true }); if (view === "home" && document.body.dataset.layout === "grid") el.scrollIntoView({ block: "nearest" }); }
}

/* ---------- panels ---------- */
const layers = []; // last one is on top
function openLayer(build, onClose) {
  const back = document.activeElement && document.activeElement.dataset.key;
  const el = h("div", { class: "layer", role: "dialog", "aria-modal": "true" });
  // On a phone, a tap beside a window closes it, unless it needs an answer.
  if (HAND) { let on_ = false; el.addEventListener("pointerdown", (e) => { on_ = e.target === el; }); el.addEventListener("pointerup", (e) => { if (on_ && e.target === el && !$(".held", el) && layers.at(-1) === layer) { e.preventDefault(); setTimeout(() => layer.close(), 0); } on_ = false; }); }
  const layer = {
    el,
    render() {
      const key = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      const sec = $("section", el), top = sec ? sec.scrollTop : 0;
      show(el, build(layer));
      if ($("section", el) && $("section", el).scrollTop !== top) $("section", el).scrollTop = top;
      if (key && layers.at(-1) === layer && !(el.contains(document.activeElement) && document.activeElement.dataset.key === key)) {
        // Keep the highlight somewhere sensible even if its button is gone.
        const f = el.querySelector(`[data-key="${CSS.escape(key)}"]`) || $("[data-first]", el) || $("section button", el) || $("button", el);
        if (f) f.focus({ preventScroll: true });
      }
    },
    close(silent) {
      const i = layers.indexOf(layer);
      if (i < 0) return;
      layers.splice(i, 1); el.remove(); if (!layers.some((l) => l.el.querySelector("[data-secret]"))) bared.clear(); capture = null; renderHint(); if (!silent && !hushed) chime("back");
      if (onClose && !silent) onClose();
      if (!layers.length) setTimeout(resumeAfter, 0);
      const f = back && document.querySelector(`[data-key="${CSS.escape(back)}"]`);
      // On the home page the highlight may have moved on, to a game just added.
      if (!layers.length && mode === "browse" && (!f || f.classList.contains("item"))) focusGame(); else if (f) f.focus();
    },
  };
  if (layers.length || mode === "browse") chime("ok"); else chime("menu");
  layers.push(layer);
  $("#layers").append(el);
  layer.render();
  setTimeout(renderHint, 0);
  const first = $("[data-first]", el) || $("button", el);
  if (first) first.focus();
  return layer;
}

/* An eye next to every password box. What you typed stays hidden until you
   press it, and is hidden again when the window closes. */
const bared = new Set();
function secretBox(input) {
  const key = input.dataset.key, face_ = () => svg(bared.has(key) ? ICON.eyeoff : ICON.eye), says = () => (bared.has(key) ? "Hide the password" : "Show the password");
  input.dataset.secret = "1"; input.type = bared.has(key) ? "text" : "password"; input.setAttribute("spellcheck", "false");
  return h("span", { class: "peek" }, input, h("button", { type: "button", "data-key": key + "-eye", "aria-label": says(), title: says(), onmousedown: (e) => e.preventDefault(), onclick: (e) => {
    const b = e.currentTarget, i = b.parentElement.querySelector("input"); if (!bared.delete(key)) bared.add(key);
    i.type = bared.has(key) ? "text" : "password"; b.setAttribute("aria-label", says()); b.title = says(); b.replaceChildren(face_());
  } }, face_()));
}
// For codes that only have capitals: small letters turn into them as you type.
function capitals(input) {
  input.dataset.upper = "1"; input.setAttribute("autocapitalize", "characters");
  const was = input.does && input.does.input;
  listen(input, "input", (e) => { const i = e.target, up = i.value.toUpperCase(); if (up !== i.value) { const a = i.selectionStart, b = i.selectionEnd; i.value = up; if (a !== null) i.setSelectionRange(a, b); } if (was) was(e); });
  return input;
}
function field(title, note, control) { return h("label", { class: "field" }, h("span", {}, title, note && h("small", {}, note)), control); }
function choice(key, options, value, set) {
  return h("select", { "data-key": key, onchange: (e) => set(e.target.value) },
    options.map(([v, t]) => { const o = h("option", { value: v }, t); if (String(v) === String(value)) o.selected = true; return o; }));
}
const prefChoice = (key, options) => choice("p-" + key, options, prefs[key], (v) => setPref(key, v));
const prefCheck = (key) => h("input", { type: "checkbox", "data-key": "p-" + key, checked: prefs[key], onchange: (e) => setPref(key, e.target.checked) });
function slider(key, min, max, step) {
  return h("input", { type: "range", "data-key": "p-" + key, min, max, step, value: prefs[key],
    oninput: (e) => { prefs[key] = +e.target.value; savePrefs(); if (PD) PD.setVolume(prefs.volume); },
    onchange: (e) => setPref(key, +e.target.value) });
}

/* ---- settings ---- */
let page = "games";
const PAGE_GROUPS = [
  ["General", [WEB ? ["games", "Games and storage", "Your games on this device", "games"] : ["games", "Game folders", "Where Joydrome looks for games", "games"], ["glass", "Touch controls", "Size, strength and feel of the buttons on the screen", "pad"], ["pad", "Controller", "Test and change your buttons", "pad"], ["keys", "Keyboard and mouse", "Change what every key does", "pad"], ["picture", "Picture and sound", "Volume and how the image looks", "picture"], ["extras", "While you play", "Quick resume, rewind, clips and shortcuts", "clips"], ["music", "Menu music and sounds", "Tunes, sound packs and the showcase", "picture"], ["smooth", "Smoothness", "Check the speed and fix stutter", "full"]]],
  ["You", [["account", "Account", "Sign in and keep your progress everywhere", "friends"], ["icon", "App icon", "Pick your own picture", "look"], ["look", "Look", "Wallpapers, colors and effects", "look"], ["online", "Friends and privacy", "Your name, code and what friends see", "friends"], ["ra", "RetroAchievements", "Real achievements in older games", "wins"], ["nets", "PlayStation and Xbox", "Play newer games online with friends", "friends"], ["news", "Updates and what's new", "Your version, and everything that changed", "look"]]],
  ["Consoles", ORDER.map((t) => [t, SYS[t], { ps1: "BIOS and controller type", psp: "Choose how PSP games run", nds: "Screens and stylus", n3ds: "Screens, touch and engine", vita: "Engine, touch and system software", gb: "Screen color and options" }[t] || (CONSOLES[t].cart ? "Buttons and options" : "Engine, console files and picture"), "consoles"])],
].map(([g, l]) => [g, l.filter(([k]) => (k !== "glass" || navigator.maxTouchPoints > 0) && !(HAND && k === "keys") && !(WEB && ["icon", "nets", "ra", "smooth"].includes(k)))]);
function openSettings(p) {
  if (p) page = p;
  openLayer((layer) => h("div", { class: "panel" },
    h("aside", {}, h("h2", {}, "Settings"),
      PAGE_GROUPS.map(([group, ps]) => [h("h5", {}, group), ps.map(([k, t]) => h("button", { "data-key": "page-" + k, "data-first": k === page, "aria-pressed": String(k === page), onclick: () => { page = k; capture = null; keyAsk = null; if (k === "keys") keyPage = ""; layer.render(); $("section", layer.el).scrollTop = 0; } }, t))]).flat(2),
      h("button", { class: "end", "data-key": "done", onclick: () => layer.close() }, "Done")),
    h("section", {}, pages[page]())));
}

function pathEntry(key, placeholder, kind, submit) {
  const input = h("input", { type: "text", "data-key": key, placeholder, spellcheck: "false", onkeydown: (e) => { if (e.key === "Enter") go(); } });
  const go = guard(async () => { if (input.value.trim()) await submit(input.value); });
  return h("div", { class: "entry" }, input,
    h("button", { "data-key": key + "-go", onclick: go }, kind === "folder" ? "Add" : "Use"),
    h("button", { class: "main", "data-key": key + "-pick", onclick: () => openBrowser(kind, guard(submit)) }, "Browse"));
}

const pages = {
  glass: () => glassPage(),
  games: () => WEB ? storagePage() : [
    h("h3", {}, "Game folders"),
    h("p", { class: "note" }, "Joydrome looks through these folders and everything inside them. It works out the console from the disc itself. It reads ISO, BIN and CUE, CHD, CSO, PBP, NDS, XEX and ZAR files, PS3 game folders, zipped PS1 games, and cartridge files such as NES, SFC, GB, GBC, GBA, SMS, GG, MD, A26 and A78, zipped or not."),
    h("ul", { class: "paths" },
      h("li", {}, h("code", {}, S.home), h("button", { "data-key": "o-games", onclick: () => openBrowser("game", null, S.home) }, "Open")),
      S.folders.map((f, i) => h("li", {}, h("code", {}, f), h("button", { "data-key": "rm-" + i, onclick: guard(async () => { adopt(await api("/api/folders", { remove: f })); render(); }) }, "Remove")))),
    pathEntry("addfolder", "Paste a folder path", "folder", async (p) => { adopt(await api("/api/folders", { add: p })); render(); toast(S.games.length + " games in the library"); }),
    h("h4", {}, "Opening games from Windows"),
    h("p", { class: "note" }, "Download a game anywhere, then double-click it, or right-click it and choose Open with > Joydrome. Joydrome files it under the right console and starts it. NDS, CSO, PBP and CHD files open in Joydrome by themselves. For ISO, BIN, CUE and ZIP files, choose Open with > Choose another app, pick Joydrome and tick Always."),
    h("h4", {}, "Your saves"),
    h("p", { class: "note" }, "Memory cards and save states are normal files in Joydrome's folder, so you can back them up by copying them."),
    h("div", { class: "row" },
      h("button", { "data-key": "o-saves", onclick: guard(() => api("/api/open", { which: "saves" })) }, "Open memory cards"),
      h("button", { "data-key": "o-states", onclick: guard(() => api("/api/open", { which: "states" })) }, "Open save states"),
      h("button", { "data-key": "scan", onclick: rescan }, "Look for new games")),
  ],
  pad: padPage,
  keys: () => keysPage(),
  picture: () => [
    h("h3", {}, "Picture and sound"),
    h("p", { class: "note" }, "These apply to every game that plays inside Joydrome and change right away, even in the middle of a game."),
    field("Volume", null, slider("volume", 0, 1, 0.05)),
    field("Size on the screen", "Consoles before 2005 were made for squarer screens, so filling stretches them a little", fitChoice("")),
    ...barRows(),
    ...qualityRows(), ...statsRows(), h("h4", {}, "Style"),
    field("Picture style", "How the image is drawn", prefChoice("filter", [["sharp", "Sharp pixels"], ["smooth", "Smooth"], ["clean", "Clean edges"], ["crt", "Old TV"], ["scan", "Scanlines"], ["lcd", "Handheld screen"], ["dots", "Round dots"]])),
    field("Color style", null, prefChoice("grade", [["natural", "Natural"], ["vivid", "Vivid"], ["warm", "Warm"], ["cool", "Cool"], ["dream", "Dreamy glow"], ["mono", "Black and white"], ["sepia", "Old photo"], ["neon", "Neon outlines"]])),
    field("Glow around the game", "Lights empty edges with the game's own colors, when the original shape is kept", prefCheck("glow")),
    field("Art around the game", "Fills the empty edges when the original shape is kept. Each console can have its own under Look.", bezelChoice("")),
    field("Show the whole frame", "Makes the picture a little smaller so the art fits around it", prefCheck("bezelWhole")),
    field("Particles around the game", "In the empty edges, never over the picture", prefCheck("playFx")),
    field("Hear every screen in split screen", "Off means you hear player 1. Applies the next time you start.", prefCheck("allSound")),
    !WEB && field("Open Joydrome in fullscreen", "Every time it opens, and after updates. F11 switches at any time.", h("input", { type: "checkbox", "data-key": "p-startFullscreen", checked: prefs.startFullscreen, onchange: (e) => { setPref("startFullscreen", e.target.checked); if (e.target.checked && !isFull()) goFull(); } })),
  ],
  ps1: () => WEB ? [h("h3", {}, "PS1"), h("p", { class: "note" }, "PS1 games need no BIOS. A few start more reliably with the file from your own console."),
    field("BIOS", S.bios.length ? null : "None added", choice("p-bios", [["auto", S.bios.length ? "Match the game's region" : "Built-in replacement"], ...S.bios.map((b) => [b, b]), ...(S.bios.length ? [["none", "Built-in replacement"]] : [])], prefs.bios, (v) => setPref("bios", v))),
    h("div", { class: "row" }, h("button", { "data-key": "w-bios", onclick: () => openBrowser("console", guard(async (path) => { await api("/api/needs/ps1", { path, id: "bios" }); await refresh(); for (const l of layers) l.render(); toast(S.bios.length ? "BIOS added" : "That is not a PS1 BIOS file", !S.bios.length); })) }, "Add a BIOS file")),
    h("h4", {}, "Controller type"), field("PS1 sees", "Very early games may only accept the original pad", prefChoice("ps1Pad", [["dualshock", "DualShock"], ["digital", "Original digital pad"]])),
    field("Left stick also works as the D-pad", "In PS1 games and on every console without a stick", prefCheck("stickDpad")), coreSection("ps1")] : [
    h("h3", {}, "PS1"),
    h("p", { class: "note" }, "Runs inside the window. A BIOS file is optional: games start without one, but a few are more reliable with the real thing. Copy it from your own console into the BIOS folder."),
    field("BIOS", S.bios.length ? null : "None found yet",
      choice("p-bios", [["auto", S.bios.length ? "Match the game's region" : "Built-in replacement"], ...S.bios.map((b) => [b, b]), ...(S.bios.length ? [["none", "Built-in replacement"]] : [])], prefs.bios, (v) => setPref("bios", v))),
    h("div", { class: "row" }, h("button", { "data-key": "o-bios", onclick: guard(() => api("/api/open", { which: "bios" })) }, "Open BIOS folder"), h("button", { "data-key": "scanbios", onclick: refresh }, "Check again"), !S.bios.length && findButton("ps1", async () => { await refresh(); repaintFind(); }, "")), findBox("ps1", S.bios.length > 0),
    field("Run PS1 games in", null, prefChoice("ps1Engine", [["builtin", "Joydrome"], ["browser", "The older built-in player"]])),
    h("h4", {}, "Controller type"),
    field("PS1 sees", "Very early games may only accept the original pad", prefChoice("ps1Pad", [["dualshock", "DualShock"], ["digital", "Original digital pad"]])),
    field("Left stick also works as the D-pad", "In PS1 games and on every console without a stick", prefCheck("stickDpad")),
    coreSection("ps1"),
  ],
  nds: () => WEB ? [h("h3", {}, "Nintendo DS"), h("p", { class: "note" }, "Needs no BIOS. Touch the lower screen with your finger or the mouse. On a controller, the right stick moves a stylus and R2 presses it."), coreSection("nds")] : [
    h("h3", {}, "Nintendo DS"),
    h("p", { class: "note" }, "Runs inside the window and needs no BIOS. Touch the lower screen with your mouse. On a controller, the right stick moves a stylus and R2 presses it."),
    field("Run DS games in", null, prefChoice("ndsEngine", [["builtin", "Joydrome"], ["melonds", "melonDS (separate program)"], ["browser", "The older built-in player"]])),
    prefs.ndsEngine === "melonds" && engineBlock("melonds"),
    coreSection("nds"),
  ],
  look: () => lookPage(),
  extras: () => extrasPage(),
  music: () => musicPage(),
  ra: () => raPage(),
  account: () => accountPage(),
  icon: () => iconPage(),
  smooth: () => smoothPage(),
  online: () => onlinePage(),
  nets: () => netsPage(),
  news: () => newsPage(),
  psp: () => WEB ? [h("h3", {}, "PSP"), h("p", { class: "note" }, "PSP is the heaviest console here. It draws without the graphics chip in a browser, so simple games run well and big 3D ones run slowly. On a Mac, use Chrome or Edge for it. CSO files need less memory than ISO."), coreSection("psp")] : [
    h("h3", {}, "PSP"),
    h("p", { class: "note" }, "PSP games run on the PPSSPP engine, built into Joydrome. It uses your processor and graphics card directly and needs no BIOS."),
    field("Run PSP games in", null, prefChoice("pspEngine", [["builtin", "Joydrome"], ["ppsspp", "PPSSPP (separate program)"], ["browser", "The older built-in player"]])),
    prefs.pspEngine === "ppsspp" && engineBlock("ppsspp"),
    coreSection("psp"),
  ],
};

/* ---- cartridge consoles ---- */
// What each original button is on your controller, as named on the controller.
const CART_KEYS = {
  nes: [["A", "circle"], ["B", "cross"], ["Turbo A", "triangle"], ["Turbo B", "square"]], snes: [["B", "cross"], ["A", "circle"], ["Y", "square"], ["X", "triangle"], ["L", "l1"], ["R", "r1"]],
  gb: [["A", "circle"], ["B", "cross"]], gbc: [["A", "circle"], ["B", "cross"]], gba: [["A", "circle"], ["B", "cross"], ["L", "l1"], ["R", "r1"]],
  sms: [["1", "cross"], ["2", "circle"], ["Pause", "start"]], gg: [["1", "cross"], ["2", "circle"], ["Start", "start"]], gen: [["A", "square"], ["B", "cross"], ["C", "circle"], ["X", "l1"], ["Y", "triangle"], ["Z", "r1"], ["Mode", "select"]],
  a26: [["Fire", "cross"], ["Reset", "start"], ["Select", "select"], ["Left difficulty A / B", "l1"], ["Right difficulty A / B", "r1"]], a78: [["Fire 1", "cross"], ["Fire 2", "circle"], ["Pause", "start"], ["Select", "select"]],
};
const GB_COLORS = [["GB - DMG", "Original green"], ["GB - Pocket", "Pocket gray"], ["GB - Light", "Light, blue-green"], ["GBC - Grayscale", "Black and white"], ["GBC - Blue", "Blue"], ["GBC - Red", "Red"], ["GBC - Orange", "Orange"], ["GBC - Yellow", "Yellow"], ["GBC - Green", "Green"], ["GBC - Brown", "Brown"], ["GBC - Pastel Mix", "Pastel"], ["GBC - Inverted", "Inverted"]];
for (const t of ORDER) if (CONSOLES[t].cart) pages[t] = () => {
  const ready = WEB || (S.native || []).includes(t);
  return [h("h3", {}, SYS[t]),
    h("p", { class: "note" }, `Plays ${CONSOLES[t].files} files, also from a zip. No BIOS needed.` + (WAYS[t].some(([k]) => k === "link") ? " In split screen, two consoles can be joined with a link cable." : "")),
    !ready && S.canInstall && h("button", { class: "main", "data-key": "core-get", onclick: guard(() => getCore(t)) }, "Get the missing engine file"),
    t === "gb" && field("Screen color", "Changes right away", choice("gb-color", GB_COLORS, prefs.core.gb.gambatte_gb_internal_palette || "GB - DMG", (v) => { prefs.core.gb.gambatte_gb_internal_palette = v; if (mode === "play" && playing.game.system === "gb") PD.setOption("gambatte_gb_internal_palette", v); setPref("core", prefs.core); })),
    h("h4", {}, "Buttons"),
    h("ul", { class: "people keys_" }, CART_KEYS[t].map(([n, k]) => h("li", {}, h("strong", {}, n), h("kbd", {}, label(k))))),
    h("p", { class: "note" }, (prefs.stickDpad ? "The left stick works as the D-pad too. " : "") + "Change any button under Settings > Controller."),
    coreSection(t)];
};

/* ---- consoles whose engine is fetched the first time ---- */
const needsOf = {}; // what each one has and still wants, as last asked
const askNeeds = guard(async (sys) => { needsOf[sys] = await api("/api/needs/" + sys); if (page === sys && layers.length) layers.at(-1).render(); });
async function getCore(sys) {
  await api("/api/core/" + sys, {});
  let ok = false;
  await followJob(async (j) => { adopt(await api("/api/state")); ok = !j.error; render(); });
  if (ok) toast(`The ${SHORT[sys]} engine is ready`);
  return ok && (S.native || []).includes(sys);
}
function needRows(sys, list, redraw) {
  const put = (n) => openBrowser("console", guard(async (path) => { redraw(await api("/api/needs/" + sys, { id: n.id, path })); toast(n.name + " is in place"); }));
  const sony = guard(async () => { await api("/api/firmware?sys=" + sys, {}); await followJob(async (j) => { if (!j.error) { toast(`The ${SHORT[sys]} system software is in place`); if (finding.busy) api("/api/find", {}, "DELETE").catch(() => {}); } redraw(await api("/api/needs/" + sys)); }); });
  return h("ul", { class: "people needs" }, list.map((n) => h("li", { class: n.have ? "got" : "" }, h("span", {}, h("strong", {}, n.name), h("small", {}, n.have ? "In place" : n.why)),
    h("div", { class: "row" }, !n.have && n.kind === "download" && h("button", { class: "main", "data-first": true, "data-key": "nd-dl", onclick: sony }, "Get it from Sony"),
      h("button", { "data-key": "nd-" + n.id, class: n.have ? "quiet" : "", onclick: () => put(n) }, n.have ? "Replace" : "Choose the file")))));
}
// Looking through the whole computer for the files consoles need (find.go).
let finding = { busy: false }, findSys = "", findWatch = false;
const searched = new Set();
async function startFind(sys, redraw) {
  findSys = sys; searched.add(sys);
  await api("/api/find/" + sys, {});
  finding = { busy: true, files: 0, seconds: 0, where: "", found: [], notes: [] }; repaintFind();
  if (findWatch) return;
  findWatch = true;
  let had = 0;
  try {
    for (;;) {
      await new Promise((r) => setTimeout(r, 300));
      finding = await api("/api/find");
      const n = (finding.found || []).length;
      if (n !== had) { had = n; redraw(await api("/api/needs/" + findSys)); }
      if (!finding.busy) break;
      repaintFind();
    }
    redraw(await api("/api/needs/" + findSys));
  } catch (e) { finding = { busy: false }; toast(e.message, true); }
  findWatch = false; repaintFind();
}
const repaintFind = () => { if (layers.length) layers.at(-1).render(); };
const shortPath = (p) => { const l = String(p || "").split(/[\\/]/); return l.length > 5 ? [l[0], l[1], "\u2026", ...l.slice(-2)].join(p.includes("\\") ? "\\" : "/") : p; };
function findBox(sys, done) {
  const f = finding;
  if (findSys !== sys || (!f.busy && !f.found)) return null;
  return h("div", { class: "finder", role: "status", "data-key": "finder" },
    f.busy ? [h("p", {}, "Searching your whole computer"), h("div", { class: "bar run" }, h("i", {})), h("p", { class: "note" }, `${f.files.toLocaleString()} files so far. `, h("span", { class: "where" }, shortPath(f.where)))]
      : h("p", {}, done ? "Everything is in place." : f.stopped ? "The search was stopped before the end." : `Looked at ${f.files.toLocaleString()} files on this computer, also inside zips, and the file is not there.`),
    (f.found || []).map((x) => h("p", { class: "note" }, `Found the ${x.name} at ${x.from}. A copy is kept in ${x.to}.`)),
    (f.notes || []).map((n) => h("p", { class: "note warn" }, n)));
}
const findButton = (sys, redraw, cls, first) => (finding.busy && findSys === sys ? h("button", { "data-key": "nd-find", onclick: guard(() => api("/api/find", {}, "DELETE")) }, "Stop searching")
  : h("button", { class: cls, "data-first": first, "data-key": "nd-find", onclick: guard(() => startFind(sys, redraw)) }, searched.has(sys) ? "Search again" : "Find it for me"));
const openBios = () => h("button", { class: "quiet", "data-key": "nd-dir", onclick: guard(() => api("/api/open", { which: "bios" })) }, "Open the bios folder");
// Shown when a game cannot start yet. It starts looking by itself.
function openNeeds(sys, list, again) {
  const layer = openLayer((layer) => {
    const all = list.every((n) => n.have), get = list.some((n) => n.kind === "download" && !n.have);
    return h("div", { class: "panel one", style: "height:auto" }, h("section", {}, h("h3", {}, all ? "Ready to play" : `One more step for ${SHORT[sys]}`),
      h("p", { class: "note" }, sys === "ps3" || sys === "vita" ? `${SHORT[sys]} games need the console's system software. Sony gives it away for free.` : `${SYS[sys]} games need the start-up files from a real console. They belong to the console's maker, so they cannot come with Joydrome. Copy them from your own.`),
      needRows(sys, list, redraw), findBox(sys, all),
      h("div", { class: "row" }, all ? h("button", { class: "main", "data-first": true, "data-key": "nd-go", onclick: () => { layer.close(); again && again(); } }, "Play")
        : findButton(sys, redraw, get ? "" : "main", !get),
        openBios(), h("button", { class: "quiet", "data-key": "nd-x", onclick: () => layer.close() }, "Not now"))));
  });
  function redraw(l) { list = l; needsOf[sys] = l; if (layers.includes(layer)) { const was = list.every((n) => n.have); layer.render(); if (was && layers.at(-1) === layer) { const b = $("[data-key=nd-go]", layer.el); if (b) b.focus(); } } }
  if (!searched.has(sys)) startFind(sys, redraw).catch((e) => toast(e.message, true));
}
function openRuntime(again) {
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Windows needs one more part"), h("p", { class: "note" }, "This engine uses Microsoft's free Visual C++ runtime, which is not on this computer yet. Joydrome can get it from Microsoft. Windows then asks for your permission."),
    h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "rt-go", onclick: guard(async () => { layer.close(); await api("/api/runtime", {}); await followJob(async (j) => { if (!j.error) again(); }); }) }, "Install it"), h("button", { class: "quiet", "data-key": "rt-x", onclick: () => layer.close() }, "Not now")))));
}
const HOW_TOUCH = {
  n3ds: ["Touch the lower screen with your mouse. On a controller, the right stick moves the stylus and pressing it (R3) touches."],
  vita: ["Touch the screen with your mouse. On a controller, hold R2, move the finger with the right stick, and press that stick (R3) to touch.", "Hold L2 while you touch to use the pad on the back."],
};
const SCREENS_3DS = [["default", "One above the other"], ["large_screen", "Large and small"], ["side_by_side", "Side by side"], ["single_screen", "Only one"]];
const PS2_DRAW = [["Vulkan", "Fast, sharper than a PS2"], ["paraLLEl-GS", "Most accurate, needs a strong card"], ["Software (SW)", "No graphics card needed"]];
for (const t of ORDER) if (CONSOLES[t].big) pages[t] = () => {
  const opt = CONSOLES[t].option, outside = prefs[t + "Engine"] === opt, ready = (S.native || []).includes(t), list = needsOf[t];
  if (!list) { needsOf[t] = []; askNeeds(t); }
  return [h("h3", {}, SYS[t]),
    h("p", { class: "note" }, `${SYS[t]} games play inside Joydrome, with your controller${CONSOLES[t].pads ? ", your friends and up to four players" : ""}. Joydrome gets the engine by itself the first time.`),
    field(`Run ${SHORT[t]} games in`, null, prefChoice(t + "Engine", [["builtin", "Joydrome"], [opt, `${ENGINE[opt]} (separate program)`]])),
    outside ? [engineBlock(opt), field("Open games in fullscreen", "Applies to every separate emulator", prefCheck("extFullscreen")), h("p", { class: "note" }, EMULATORS[opt].saves)] : [
      h("h4", {}, "Engine"),
      h("div", { class: "row" }, h("span", {}, ready ? "Installed" : "Not downloaded yet"), S.canInstall && h("button", { class: ready ? "" : "main", "data-key": "core-get", onclick: guard(() => getCore(t)) }, ready ? "Get the newest version" : "Get it now")),
      (list || []).length ? [h("h4", {}, "From the console"), needRows(t, list, (l) => { needsOf[t] = l; render(); }), findBox(t, list.every((n) => n.have)), h("div", { class: "row" }, !list.every((n) => n.have) && findButton(t, (l) => { needsOf[t] = l; repaintFind(); }, ""), openBios())] : null,
      t === "ps2" && field("Drawing", "Applies the next time a game starts", choice("ps2-draw", PS2_DRAW, prefs.core.ps2.pcsx2_renderer || "Vulkan", (v) => { prefs.core.ps2.pcsx2_renderer = v; setPref("core", prefs.core); })),
      HOW_TOUCH[t] && [h("h4", {}, "Touch"), HOW_TOUCH[t].map((x) => h("p", { class: "note" }, x))],
      t === "n3ds" && field("Screens", "Changes right away. In a game, L3 swaps the two", choice("n3ds-lay", SCREENS_3DS, prefs.core.n3ds.citra_layout_option || "default", (v) => { prefs.core.n3ds.citra_layout_option = v; if (PD && PD.native && PD.sys === "n3ds") PD.setOption("citra_layout_option", v); setPref("core", prefs.core); })),
      h("p", { class: "note", style: "margin-top:14px" }, t === "n3ds" ? "Save inside the game, or keep a save state at any moment. Games have to be decrypted copies from your own 3DS." : t === "vita" ? "Save inside the game. Its engine has no save states and is still experimental, so some games do not run yet. Updates and add-ons in the game's own folder are used by themselves." : t === "ps2" ? "Each game gets a memory card of its own. Saves made in PCSX2 are copied in the first time." : `Save inside the game. Its engine has no save states. ${{ ps3: "RPCS3", xbox: "xemu", x360: "Xenia" }[t]} saves made before are copied in the first time.`),
      coreSection(t)]].flat(2);
};

function engineBlock(name) {
  const { url, site } = EMULATORS[name], p = S.engines[name];
  const use = async (path) => { adopt(await api("/api/engine", { name, path })); render(); toast(ENGINE[name] + " is ready"); };
  return h("div", {}, h("h4", {}, ENGINE[name]),
    p ? h("ul", { class: "paths" }, h("li", {}, h("code", {}, p)))
      : h("p", { class: "note" }, "Not found yet. Get it from ", h("a", { href: url, target: "_blank", rel: "noopener" }, site), ", then press Find it."),
    pathEntry("eng-" + name, "Or paste the path to its program file", "program", use),
    h("div", { class: "row", style: "margin:12px 0 18px" }, S.canInstall && h("button", { class: p ? "" : "main", "data-key": "inst-" + name, onclick: () => installEngine(name) }, p ? "Install the newest version" : `Install ${ENGINE[name]} for me`), h("button", { "data-key": "find-" + name, onclick: guard(() => use("")) }, "Find it")));
}

// Online play and raw hardware settings that do nothing useful here.
const NOISE = /mac_address|ad_hoc|wlan|upnp|port_offset|minimum_timeout|forced_first|memstick_inserted|ppsspp_backend|rearmed_bios$|gun|crosshair|_hint$|patch_|_log|pcsx2_bios|python|gb_link|show_gb_link|bootloader|use_bios|fceumm_ramstate|game_genie|hdpacks|zapper|arkanoid|mouse|_layer_|sndchan|lightgun|show_adv|_bram|_add_on|cd_latency|cdda|palette_twb|stelladaptor|citra_(graphics_api|use_libretro|use_virtual|dump_|input_type|analog_|enable_|layout_|frontend_|use_fastinterp|use_shader_jit|render_3d|factor_3d|motion)|vita3k_(backend|storage|remove|z|trophy|account|camera|front_|back_|http|adhoc|module|psn|compile|content|pkg|audio_volume)/;
// The emulator's own options can only be listed while a game is running.
function coreSection(sys) {
  if (mode !== "play" || playing.game.system !== sys) {
    const n = Object.keys(prefs.core[sys]).length;
    return h("div", {}, h("h4", {}, "Emulator options"),
      h("p", { class: "note" }, "Start a game and open this page from the pause menu to change resolution, frame skip and the rest." + (n ? ` You have changed ${n} so far.` : "")),
      n > 0 && h("button", { "data-key": "core-clear", onclick: () => { prefs.core[sys] = {}; setPref("core", prefs.core); toast("Emulator options are back to normal"); } }, "Reset to defaults"));
  }
  return h("div", {}, h("h4", {}, "Emulator options"),
    h("p", { class: "note" }, `Saved for all ${SHORT[sys]} games. Some only take effect the next time a game starts.`),
    PD.coreOptions().filter((o) => !NOISE.test(o.key)).map((o) => {
      const name = o.name || o.key.replace(/^(pcsx_rearmed|ppsspp|melonds|pcsx2|rpcs3|xemu|xenia|fceumm|snes9x|gambatte|mgba|genesis_plus_gx|stella2014|prosystem|citra|vita3k)_/, "").replace(/_/g, " ");
      return field(name[0].toUpperCase() + name.slice(1), o.info || null, choice("c-" + o.key, o.values.map((v) => (Array.isArray(v) ? v : [v, v])), prefs.core[sys][o.key] ?? (NATIVE_OPTIONS[sys] || {})[o.key] ?? o.def, (v) => {
        prefs.core[sys][o.key] = v; PD.setOption(o.key, v); setPref("core", prefs.core);
      }));
    }));
}

/* ---- options for one game ---- */
function openGame(id) {
  openLayer((layer) => {
    const g = gameById(id);
    if (!g) return h("div");
    const title = h("input", { type: "text", "data-key": "title", value: g.title });
    const pickCover = () => openBrowser("image", guard(async (path) => {
      adopt(await api("/api/cover/" + id, await imageFrom(path), "PUT")); render(); toast("Cover saved");
    }));
    return h("div", { class: "panel small" }, h("section", {},
      h("h3", {}, g.title), !g.made && h("p", { class: "note", style: "overflow-wrap:anywhere" }, g.discs.join("\n")),
      g.note && h("p", { class: "note" }, g.note),
      h("label", {}, "Name", title),
      !g.made && field("Console", g.detected ? "Detected as " + SHORT[g.detected] : "Joydrome could not tell from the file",
        choice("sys", [["", g.detected ? "Detected" : "Choose"], ...ORDER.map((t) => [t, SYS[t]])], g.system === g.detected ? "" : g.system,
          guard(async (v) => { adopt(await api("/api/game/" + id, { system: v })); if (tab !== "all" && v) { tab = v; spot.games = "g-" + id; } render(); }))),
      h("div", { class: "row", style: "margin-top:14px" },
        h("button", { class: "main", "data-key": "ok", "data-first": true, onclick: guard(async () => {
          const name = $("[data-key=title]", layer.el).value;
          if (name.trim() !== g.title) adopt(await api("/api/game/" + id, { title: name }));
          layer.close(); render();
        }) }, "Done"),
        h("button", { "data-key": "cover", onclick: pickCover }, "Choose cover image"))));
  });
}

/* ---- pause menu ---- */
let shot = null, shotReady = Promise.resolve(), opening = false; // the picture for a save, and when it is done
async function openPause() {
  if (mode !== "play" || layers.length || opening) return;
  opening = true; // until the menu is really there, so holding the button cannot open a second one
  releaseAll();
  // The picture is taken now and packed while the menu is already open.
  shot = null; const mine_ = shotReady = PD.thumbnail().then((b) => { if (shotReady === mine_) shot = b; }, () => {});
  if (!PD.native) await mine_;
  opening = false;
  if (mode !== "play" || layers.length) return;
  if (!PD.lan && !PD.mp) { PD.setPaused(true); tellGuests({ t: "paused", on: true }); } // friends on the same system link keep playing
  PD.flushSaves();
  if (playing.special) return playing.special.pause();
  // The menu opens at once and the saves fill in. Until they have, no slot can be pressed, so nothing is overwritten unseen.
  const as = PD.as || "", own = ownScreen(), states = []; let known = false;
  const can = !own && hasStates(playing.game.system);
  let view = can ? "save" : "friends", armed = null, stamp = Date.now(), fast = !!playing.fast;

  const slotList = (layer) => {
    const slots = ["1", "2", "3", "4", "5", "6"];
    if (view === "load" && states.find((s) => s.slot === "auto")) slots.unshift("auto");
    return h("div", { class: "slots" }, slots.map((n) => {
      const s = states.find((x) => x.slot === n);
      return h("button", { class: "slot", "data-key": "slot-" + n, disabled: !known || (view === "load" && !s), onclick: guard(async () => {
        if (view === "load") {
          await PD.loadState(n);
          layer.close(); toast(n === "auto" ? "Loaded where you last quit" : "Loaded slot " + n);
          return;
        }
        if (s && armed !== n) { armed = n; layer.render(); return; }
        armed = null;
        await shotReady; await PD.saveState(n, shot);
        const fresh = { slot: n, time: new Date().toISOString(), thumb: !!shot };
        if (s) Object.assign(s, fresh); else states.push(fresh);
        stamp = Date.now(); layer.render(); toast("Saved to slot " + n);
      }) },
      h("span", { class: "pic" }, s && s.thumb ? h("img", { src: `/states/${playing.game.id}/${n}.jpg?v=${stamp}&as=${as}`, alt: "" }) : s ? "Saved" : known ? "Empty" : "Looking"),
      h("span", {}, armed === n ? "Press again to overwrite" : n === "auto" ? "When you last quit" : "Slot " + n, h("small", {}, s ? when(s.time) : "\u00a0")));
    }));
  };
  const views = {
    save: (l) => [h("h3", {}, "Save"), h("p", { class: "note" }, "Keeps this exact moment. The game's own memory card is saved separately and always kept."), slotList(l)],
    load: (l) => [h("h3", {}, "Load"), h("p", { class: "note" }, "Goes back to a saved moment. Anything since then is lost unless you save first."), slotList(l)],
    friends: (l) => sharePanel(l),
    clip: (l) => capturePanel(l),
    codes: () => cheatPanel(playing.game),
    players: () => playersPanel(),
    discs: (l) => [h("h3", {}, "Change disc"), h("p", { class: "note" }, "Do this when the game asks for another disc."),
      h("div", { class: "row" }, Array.from({ length: playing.discs }, (_, i) => h("button", { class: PD.disc() === i ? "main" : "", "data-key": "disc-" + i, onclick: () => { PD.setDisc(i); l.close(); toast(`Disc ${i + 1} is in`); } }, "Disc " + (i + 1))))],
  };
  const menu = openLayer((layer) => {
    const item = (k, t, fn, props) => h("button", Object.assign({ "data-key": "m-" + k, "aria-pressed": views[k] ? String(view === k) : null, onclick: fn || (() => { view = k; armed = null; layer.render(); }) }, props), t);
    return h("div", { class: "panel" },
      h("aside", {}, h("h2", {}, playing.game.title),
        item("resume", "Resume", () => layer.close(), { "data-first": true }),
        can && item("save", "Save state"), can && item("load", "Load state"),
        item("friends", "Play with friends"), item("crew", crew.on ? `Party, ${crew.size()} here` : "Party", () => crew.panel()), notes.length > 0 && item("notes", freshNotes() ? `Notifications, ${freshNotes()} new` : "Notifications", openNotes), PD.lan && L && item("lan", "System link", () => (L.host ? openRoomInGame() : openRoom(playing.game))), !PD.web && item("players", "Players"),
        PD.native && item("clip", "Clips and challenges"),
        PD.native && CHEATS[playing.game.system] && item("codes", "Cheat codes"),
        item("wins", "Achievements", () => openWins(playing.game.id)),
        recentGames().some((g) => g.id !== playing.game.id) && item("swap", "Switch game", openSwap),
        playing.discs > 1 && item("discs", "Change disc"),
        !PD.web && item("fast", fast ? "Normal speed" : "Fast forward", () => { fast = playing.fast = !fast; PD.fast(fast); layer.close(); toast(fast ? "Fast forward is on" : "Back to normal speed"); }),
        item("settings", "Settings", () => openSettings(page === "games" || (CONSOLES[page] && page !== playing.game.system) ? playing.game.system : page)),
        glass.on && GLASS[glassSys()] && item("glass", "Move the buttons", () => { layer.close(); setTimeout(() => glassEdit(playing.game.system), 60); }), item("full", "Fullscreen", toggleFullscreen),
        PD.web && PD.game && PD.game.bare && PD.game.arrange && HAND && item("arr", "Move the buttons", () => { layer.close(); setTimeout(() => PD && PD.game && PD.game.arrange(), 60); }),
        !PD.web && item("reset", "Restart game", () => { PD.reset(); layer.close(); }),
        item("quit", can ? "Save and quit" : "Quit", quit, { class: "end" })),
      h("section", {}, views[view](layer)));
  }, () => { muteUntilReleased(); if (PD) PD.setPaused(false); tellGuests({ t: "paused", on: false }); });
  if (!can) return;
  try { states.push(...(await api(`/api/states/${playing.game.id}${as ? "?as=" + as : ""}`))); known = true; } catch { toast("Your saves could not be listed. Close this menu and open it again.", true); }
  if (layers.includes(menu)) menu.render();
}

const quit = guard(async () => {
  if (!playing || playing.quitting) return;
  playing.quitting = true;
  if (!ownScreen() && hasStates(playing.game.system)) try { await shotReady; await PD.saveState("auto", shot); } catch { toast("The exact moment could not be saved. Your memory card is safe.", true); }
  await PD.quit();
  await leave();
});

// In fullscreen the browser keeps the first Esc for itself, to leave fullscreen,
// and Joydrome's own menu would only hear the second one. This hands Esc over.
document.addEventListener("fullscreenchange", () => { const k = navigator.keyboard; if (!k || !k.lock) return; if (document.fullscreenElement) k.lock(["Escape"]).catch(() => {}); else k.unlock(); });
const isFull = () => !!document.fullscreenElement || matchMedia("(display-mode: fullscreen)").matches;
function toggleFullscreen() {
  if (document.fullscreenElement) { wantFull = false; document.exitFullscreen(); }
  else if (isFull()) toast(HAND ? "Leave the app to leave fullscreen" : "Press F11 on the keyboard to leave fullscreen");
  else goFull().then((ok) => ok || toast(WEB ? (JOY.installed() ? "Joydrome already uses the whole screen" : "Add Joydrome to your Home Screen, and it opens without the browser around it") : "Press F11 on the keyboard for fullscreen"));
}
const goFull = async () => { const d = document.documentElement; try { if (d.requestFullscreen) await d.requestFullscreen({ navigationUI: "hide" }); else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen(); else return false; return true; } catch { return false; } };
// Games are wide, so where the phone allows it the screen turns with them. An iPhone only turns when it is held sideways.
function sideways() { const turn_ = () => { try { screen.orientation.lock("landscape").catch(() => {}); } catch { /* it stays as it is held */ } }; if (JOY.installed()) turn_(); else goFull().then((ok) => ok && turn_()); turnTick(); try { navigator.wakeLock.request("screen").then((l) => { awake = l; }, () => {}); } catch { /* the screen may dim */ } }
let awake = null;
// Fullscreen from the start, and back into it after an update. If the browser
// wants to see somebody first, the first key, click or button does it.
let wantFull = false;
function startFull() {
  let was = ""; try { was = sessionStorage.getItem("full"); sessionStorage.removeItem("full"); } catch { /* not remembered then */ }
  if (isFull() || !(prefs.startFullscreen || was)) return;
  wantFull = true; goFull().then((ok) => { if (ok) wantFull = false; });
}
function fullNow() { if (!wantFull) return; if (isFull()) { wantFull = false; return; } goFull().then((ok) => { if (ok) wantFull = false; }); }
for (const t of ["pointerup", "keyup"]) window.addEventListener(t, fullNow, true);

/* ---------- controllers ---------- */
// Console button, its RetroPad number, and the standard-layout default.
const BUTTONS = [
  ["cross", 0, "b0", "Cross"], ["circle", 8, "b1", "Circle"], ["square", 1, "b2", "Square"], ["triangle", 9, "b3", "Triangle"],
  ["l1", 10, "b4", "L1"], ["r1", 11, "b5", "R1"], ["l2", 12, "b6", "L2"], ["r2", 13, "b7", "R2"],
  ["select", 2, "b8", "Select"], ["start", 3, "b9", "Start"], ["l3", 14, "b10", "L3"], ["r3", 15, "b11", "R3"],
  ["up", 4, "b12", "D-pad up"], ["down", 5, "b13", "D-pad down"], ["left", 6, "b14", "D-pad left"], ["right", 7, "b15", "D-pad right"],
];
const NAME = Object.fromEntries(BUTTONS.map(([k, , , n]) => [k, n]));
const DIRS = ["up", "down", "left", "right"];
const XBOX = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L stick click", "R stick click", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Guide"];
const SONY = ["Cross", "Circle", "Square", "Triangle", "L1", "R1", "L2", "R2", "Share", "Options", "L3", "R3", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "PS"];

const pads = new Map(); // index -> { id, held, sent, comboAt, repeat }
let capture = null;     // { pad, key } while waiting for a new button
let lastPad = null;

const PHONE = ["A", "B", "X", "Y", "L1", "R1", "L2", "R2", "Select", "Start", "L3", "R3", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Home"];
const brand = (id) => (/phone$/.test(id) ? "phone" : /xbox|xinput|045e/i.test(id) ? "xbox" : /054c|dualsense|dualshock|wireless controller/i.test(id) ? "sony" : "other");
const padName = (id) => ({ xbox: "Xbox controller", sony: "PlayStation controller" }[brand(id)] || id.replace(/\s*\(.*$/, "").trim() || "Controller");
/* Most controllers arrive in the browser's standard order. The rest are raw:
   the right stick sits on axes 3 and 6, the D-pad is one dial (axis 10), and
   the maker decides the button numbers. */
const isRaw = (id) => /Vendor:/i.test(id) && !/STANDARD GAMEPAD/i.test(id);
const RAW_DPAD = { up: "h0", right: "h2", down: "h4", left: "h6" };
const RAW = {
  xbox: { square: "b3", triangle: "b4", l1: "b6", r1: "b7", l2: "b8", r2: "b9", select: "b10", start: "b11", l3: "b13", r3: "b14", ...RAW_DPAD },
  sony: { square: "b0", cross: "b1", circle: "b2", triangle: "b3", ...RAW_DPAD },
  other: RAW_DPAD,
};
const bindings = (id) => Object.assign(Object.fromEntries(BUTTONS.map(([k, , d]) => [k, d])), isRaw(id) && RAW[brand(id)],
  // The D-pad's dial used to be saved as an ordinary axis, which never lets go.
  Object.fromEntries(Object.entries(prefs.pads[id] || {}).filter(([, b]) => !(isRaw(id) && /^a9/.test(b)))));
function bindName(id, b) {
  if (b[0] === "h") return NAME[Object.keys(RAW_DPAD).find((k) => RAW_DPAD[k] === b)];
  if (isRaw(id)) { const k = Object.keys(NAME).find((x) => (RAW[brand(id)][x] || BUTTONS.find(([y]) => y === x)[2]) === b); if (k && brand(id) !== "other") return bindName("STANDARD " + (brand(id) === "xbox" ? "xbox" : "dualshock"), BUTTONS.find(([y]) => y === k)[2]); }
  if (b[0] === "a") return "Axis " + (parseInt(b.slice(1)) + 1) + " " + b.slice(-1);
  const n = +b.slice(1), t = brand(id) === "xbox" ? XBOX : brand(id) === "sony" ? SONY : brand(id) === "phone" ? PHONE : null;
  return (t && t[n]) || "Button " + (n + 1);
}
// What a console button is called on the pad in the player's hands.
function label(key) {
  const p = pads.get(lastPad) || pads.values().next().value;
  return p ? bindName(p.id, bindings(p.id)[key]) : NAME[key];
}
// A stick or trigger only counts once it has been seen at rest or moving. Some controllers,
// and leftovers of helper programs, report one as pushed all the time.
function axis(gp, n) {
  const v = gp.axes[n] || 0; if (gp.phone) return v;
  const r = seenPads.get(gp.index); if (!r) return 0;
  r.mid ??= []; r.from ??= [];
  r.from[n] ??= v; if (Math.abs(v) < 0.4 || Math.abs(v - r.from[n]) > 0.2) r.mid[n] = true; // at rest, or it moves
  return r.mid[n] ? v : 0;
}
function readBind(gp, b) {
  const n = parseInt(b.slice(1));
  if (b[0] === "h") { // the dial turns clockwise from up in eight steps, and is out of range at rest
    const v = gp.axes[9], at = Math.round((v + 1) * 3.5), want = +b[1];
    if (gp.axes.length < 10) return !!(gp.buttons[{ 0: 12, 4: 13, 6: 14, 2: 15 }[want]] || {}).pressed;
    if (!(v >= -1.05 && v <= 1.05) || Math.abs((v + 1) * 3.5 - at) > 0.2) return false;
    return at === want || at === (want + 1) % 8 || at === (want + 7) % 8;
  }
  if (b[0] === "b") { const x = gp.buttons[n]; return !!x && (x.pressed || x.value > 0.4); }
  const v = axis(gp, n);
  return b.endsWith("+") ? v > 0.5 : v < -0.5;
}
function stick(gp, i) {
  const raw = i === 2 && isRaw(gp.id) && gp.axes.length > 5;
  const x = axis(gp, i), y = axis(gp, raw ? 5 : i + 1), m = Math.hypot(x, y), dz = prefs.deadzone;
  if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m; // smooth ramp from the edge of the dead zone
  return [x * k, y * k];
}

function muteUntilReleased() { releaseAll(); for (const p of pads.values()) p.muted = true; }
function releaseAll() {
  for (const src of [...mix.keys()]) if (!src.startsWith("friend:")) feed(src, null);
  for (const p of pads.values()) p.sent = {};
  keysDown.clear();
}

// Several people can press the same button: your pad, your keyboard, a friend.
// The game sees a button as down while any of them holds it.
const mix = new Map();  // source -> { player, state: { id: value } }
const onWire = [{}, {}, {}, {}]; // what the game was last told, per player
function feed(src, player, state) {
  if (player === null) mix.delete(src); else mix.set(src, { player, state });
  if (!PD || mode !== "play") return;
  for (let pl = 0; pl < 4; pl++) {
    const now = {};
    for (const m of mix.values()) if (m.player === pl) for (const id in m.state) now[id] = Math.max(now[id] || 0, m.state[id]);
    for (const id of new Set([...Object.keys(now), ...Object.keys(onWire[pl])])) {
      if ((now[id] || 0) !== (onWire[pl][id] || 0)) PD.input(pl, +id, now[id] || 0);
    }
    onWire[pl] = now;
  }
}

/* One controller can show up twice. Helpers such as DS4Windows and Steam add a
   pretend Xbox controller that repeats everything the real one does, and some
   leave one behind that does nothing. Only real ones may count as players, and
   how they behave tells them apart: a copy presses what the real one presses, at
   the same moment, every time. Somebody else's controller soon does not. */
const seenPads = new Map(); // index -> { id, xbox, down, used, copyOf, same, alone, gone }
const presses = [];         // recent button presses waiting to be compared
const NEAR = 130;           // presses this many milliseconds apart belong together,
let look_ = 0;              // or two looks apart, for when the window stutters
const near = (a, b) => Math.abs(a.t - b.t) <= NEAR || Math.abs(a.n - b.n) <= 2;
function realPads(now) {
  look_++;
  const live = gamepads().filter((g) => g && g.connected).sort((a, b) => a.index - b.index);
  for (const [i, r] of seenPads) { const g = live.find((x) => x.index === i); if (!g || g.id !== r.id) seenPads.delete(i); }
  for (const g of live) {
    let r = seenPads.get(g.index);
    if (!r) seenPads.set(g.index, r = { id: g.id, xbox: /xinput|xbox|045e/i.test(g.id), standard: g.mapping === "standard", down: [], used: !!g.phone, phone: !!g.phone, copyOf: null, same: 0, alone: 0, rest: g.axes.slice() });
    // The triggers are left out: they do not cross the line at the same moment.
    g.buttons.forEach((b, k) => { if (k > (r.standard ? 15 : 11) || k === 6 || k === 7) return; if (b.pressed && !r.down[k]) if (!g.phone) presses.push({ i: g.index, k, t: now, n: look_, r }); r.down[k] = b.pressed; });
  }
  for (const e of presses) if (!e.done && now - e.t > NEAR && look_ - e.n > 2 && seenPads.get(e.i) === e.r) { e.done = true; judge(e); }
  while (presses.length && now - presses[0].t > NEAR * 4 && look_ - presses[0].n > 6) presses.shift();
  for (const r of seenPads.values()) if (r.copyOf !== null) { // the real one was unplugged: its copy follows in a moment
    if (seenPads.has(r.copyOf)) r.gone = 0; else { r.gone ||= now; if (now - r.gone > 2000) { r.copyOf = null; r.same = r.gone = 0; } }
  }
  return live.filter((g) => {
    const r = seenPads.get(g.index);
    if (g.phone) return true;
    if (r.copyOf !== null) return false;
    // Windows also lists controllers nobody holds: leftovers of helper programs,
    // or one lying around. It counts once somebody does something with it.
    if (!r.used && seenPads.size === 1 && (g.axes.slice(0, 4).some((v, k) => Math.abs(v - (r.rest[k] || 0)) > 0.6) || [6, 7].some((k) => g.buttons[k] && g.buttons[k].pressed))) r.used = true;
    return r.used;
  });
}
function judge(e) {
  const r = e.r, twin = presses.find((o) => o.i !== e.i && seenPads.get(o.i) === o.r && near(o, e) && (o.k === e.k || o.r.standard !== r.standard || (o.r.xbox !== r.xbox && !(o.r.used && r.used))));
  if (!twin) {
    // A raw listing numbers its buttons differently and has no D-pad buttons,
    // so only the four main buttons can tell that somebody else is holding it.
    const w = r.copyOf !== null && seenPads.get(r.copyOf), odd = w ? w.standard !== r.standard : [...seenPads.values()].some((x) => x.copyOf === e.i && x.standard !== r.standard);
    if (odd && e.k > 3) return;
    r.same = 0; r.alone++;
    if (r.copyOf === null) r.used = true; else if (r.alone >= 2) { r.copyOf = null; r.used = true; }
    return;
  }
  const o = twin.r;
  r.alone = 0; r.same = r.with === twin.i ? r.same + 1 : 1; r.with = twin.i;
  if (r.copyOf !== null || o.copyOf !== null) { if (o.copyOf === e.i || r.copyOf === twin.i) (r.copyOf === null ? r : o).used = true; return; }
  // Two that were both used by themselves need a long run before they are one.
  if (r.same < (r.used && o.used ? 6 : r.xbox !== o.xbox || r.standard !== o.standard ? 1 : 4)) { if (!r.used && !o.used) (e.i < twin.i ? r : o).used = true; return; } // one of them is real, so somebody can play
  const keepMe = r.standard !== o.standard ? r.standard : pads.has(e.i) !== pads.has(twin.i) ? pads.has(e.i) : r.xbox !== o.xbox ? r.xbox !== o.standard : e.i < twin.i;
  const [kept_, copy, at] = keepMe ? [r, o, e.i] : [o, r, twin.i];
  kept_.used = true; copy.copyOf = at; copy.used = false; copy.alone = 0;
}
// Connected but not counted, for the Players screen.
const extraPads = () => [...seenPads].filter(([i]) => !pads.has(i)).map(([, r]) => r);
// Players keep the order in which they joined.
const padNo = (i) => [...pads.keys()].indexOf(i) + 1;

let padsShown = "";
function poll() {
  const now = performance.now();
  const live = realPads(now);
  for (const i of [...pads.keys()]) if (!live.find((g) => g.index === i)) {
    const left = !seenPads.has(i) || seenPads.get(i).id !== pads.get(i).id; // or it turned out to be a copy
    const was = padName(pads.get(i).id); pads.delete(i); if (lastPad === i) lastPad = undefined;
    feed("pad" + i, null);
    if (left) { toast(was + " disconnected", true); if (mode === "play") openPause(); }
    renderPadChip(); renderLegend(); for (const l of layers) l.render();
  }
  // Every place that shows controllers follows along, also for copies.
  const shown = [...seenPads].map(([i, r]) => i + r.id + pads.has(i) + r.copyOf).join();
  if (shown !== padsShown) { padsShown = shown; if (layers.length) setTimeout(() => { for (const l of layers) l.render(); }, 0); }
  live.forEach((gp) => {
    let p = pads.get(gp.index);
    if (!p) {
      p = { id: gp.id, held: {}, sent: {}, rest: gp.axes.slice(), repeat: {}, muted: true };
      pads.set(gp.index, p);
      lastPad ??= gp.index;
      toast(padName(gp.id) + " connected"); showMouse(false);
      renderPadChip(); renderLegend(); for (const l of layers) l.render();
    }
    if (seenPads.get(gp.index).used && !p.greeted) { p.greeted = true; p.muted = true; setTimeout(() => { if (pads.has(gp.index)) greetPad(gp.index); }, 0); }
    if (capture && capture.pad === gp.index) return tryCapture(gp, p);

    const map = bindings(gp.id), held = {};
    for (const [k] of BUTTONS) held[k] = readBind(gp, map[k]);
    const L = stick(gp, 0), R = stick(gp, 2);
    const any = Object.values(held).some(Boolean) || (gp.buttons[16] && gp.buttons[16].pressed);
    if (any) { if (BUTTONS.some(([k]) => held[k] !== !!p.held[k])) lastInput = Date.now(); lastPad = gp.index; usePad(true); } else if (Math.hypot(...L) > 0.6 || Math.hypot(...R) > 0.6) usePad(true);
    if (show_.on && (any || Math.hypot(...L) > 0.6)) { show_.stop(); p.muted = true; p.held = held; return; }
    if (p.muted) { if (any) { p.held = held; return; } p.muted = false; }
    if (askedPause && !p.greeted) { p.held = held; return; } // someone new: this press only joins

    const top = layers.at(-1);
    if (top && top.join && Object.keys(held).some((k) => held[k] && !p.held[k]) && top.join(gp.index)) { p.held = held; p.muted = true; return; }
    if (mode === "guest" && !layers.length) {
      if (gp.buttons[16] && gp.buttons[16].pressed) { openGuestMenu(); return; }
      if (held.select && held.start) { p.comboAt ??= now; if (now - p.comboAt > 600) { p.comboAt = null; openGuestMenu(); return; } }
      else p.comboAt = null;
      sendGuestPad("pad" + gp.index, padState(held, L, R, false));
    } else if (mode === "play" && !layers.length) {
      if (gp.buttons[16] && gp.buttons[16].pressed) { openPause(); return; }
      if (held.select && held.start) { p.comboAt ??= now; if (now - p.comboAt > 600) { p.comboAt = null; openPause(); return; } }
      else p.comboAt = null;
      if (shortcut(gp.index, p, held, now)) return;
      sendPad(gp.index, p, seatOf("pad" + gp.index, padNo(gp.index) - 1), held, L, R);
    } else if (mode !== "loading" && !S.running) {
      navigate(p, held, L, R, now);
    }
    p.held = held;
    if (layers.length && page === "pad") lightPad(held, L, R);
  });
}

// Which player a controller or the keyboard belongs to.
function seatOf(src, order) {
  const s = playing.split;
  if (s) { const at = s.seats.indexOf(src); return at >= 0 ? at : src === "keys" ? 0 : Math.max(0, s.seats.findIndex((x) => x.startsWith("pad") && !pads.has(+x.slice(3)))); } // a swapped controller takes the empty seat
  // Whoever started the game is player 1, whichever controller they hold.
  if (src !== "keys" && pads.has(playing.lead)) { const at = +src.slice(3); order = at === playing.lead ? 0 : [...pads.keys()].filter((i) => i !== playing.lead).indexOf(at) + 1; }
  const n = CONSOLES[playing.game.system].pads || 1;
  return Math.min(order, playing.game.made ? n - 1 : n > 2 && !CONSOLES[playing.game.system].big ? 1 : playing.game.system === "ps2" ? 1 : n - 1);
}
// None of these consoles had a stick, so it does what the D-pad does.
const stickIsDpad = () => prefs.stickDpad && (playing.game.system === "ps1" || isCart(playing.game.system));
function padState(held, L, R, stickAsDpad) {
  const out = {}, put = (id, v) => { if (v) out[id] = Math.max(out[id] || 0, v); };
  for (const [k, id] of BUTTONS) put(id, held[k] ? 1 : 0);
  if (stickAsDpad) { put(4, L[1] < -0.5 ? 1 : 0); put(5, L[1] > 0.5 ? 1 : 0); put(6, L[0] < -0.5 ? 1 : 0); put(7, L[0] > 0.5 ? 1 : 0); }
  // Sticks are sent in 256 steps, so tiny wobbles do not flood the connection.
  const axis = (plus, minus, v) => { const n = Math.round(Math.abs(v) * 128) * 255.9 | 0; put(v > 0 ? plus : minus, Math.min(32767, n)); };
  axis(16, 17, L[0]); axis(18, 19, L[1]); axis(20, 21, R[0]); axis(22, 23, R[1]);
  return out;
}
const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((i) => a[i] === b[i]); };
function sendPad(index, p, player, held, L, R) {
  const s = padState(held, L, R, stickIsDpad());
  if (same(s, p.sent)) return;
  p.sent = s;
  feed("pad" + index, player, s);
}

function tryCapture(gp, p) {
  const anyDown = gp.buttons.some((b) => b.pressed || b.value > 0.4);
  if (!capture.armed) { if (!anyDown) { capture.armed = true; p.rest = gp.axes.slice(); } return; }
  let b = null;
  gp.buttons.forEach((x, i) => { if (b === null && (x.pressed || x.value > 0.6)) b = "b" + i; });
  // Four axes are the sticks; odd pads report triggers or the D-pad as extra ones.
  if (b === null && isRaw(gp.id)) b = Object.values(RAW_DPAD).find((x) => gp.axes.length > 9 && readBind(gp, x)) || null;
  gp.axes.forEach((v, i) => { if (b === null && !(isRaw(gp.id) && i === 9) && (gp.mapping !== "standard" || i > 3) && Math.abs(v - p.rest[i]) > 0.7) b = "a" + i + (v > p.rest[i] ? "+" : "-"); });
  if (b === null) return;
  const key = capture.key, map = bindings(gp.id);
  const other = BUTTONS.find(([k]) => k !== key && map[k] === b);
  const mine = Object.assign({}, prefs.pads[gp.id], { [key]: b });
  if (other) mine[other[0]] = map[key]; // swap, so no button is left without a job
  capture = null; p.muted = true;
  prefs.pads[gp.id] = mine;
  setPref("pads", prefs.pads);
  toast(`${NAME[key]} is now ${bindName(gp.id, b)}` + (other ? `, ${other[3]} swapped` : ""));
}

/* ---- moving around with the controller ---- */
// The page has four parts: the bar on top, the sections, the items, and the
// buttons for the highlighted item. This is where each edge leads.
const WAYS_OUT = {
  cross: { items: { right: "acts", up: "cats", left: "cats" }, acts: { left: "items", up: "head" }, cats: { down: "items", up: "head" }, head: { down: "cats" } },
  ring: { items: { down: "acts", up: "head" }, acts: { up: "items", down: "cats" }, cats: { up: "acts" }, head: { down: "items" } },
  grid: { items: { right: "acts", down: "acts", up: "cats", left: "cats" }, acts: { left: "items", up: "cats" }, cats: { down: "items", up: "head" }, head: { down: "cats" } },
  nds: { items: { up: "acts", down: "cats", right: "acts" }, acts: { down: "items", up: "head" }, cats: { up: "items" }, head: { down: "acts" } },
  deck: { items: { up: "head", down: "acts" }, acts: { up: "items" }, head: { down: "items" } },
};
const partOf = (e) => (!e ? "" : e.closest("header") ? "head" : e.closest(".cats") ? "cats" : e.closest(".info, .resume") ? "acts" : e.closest(".items, .deck") ? "items" : "");
const partButtons = (p) => [...document.querySelectorAll({ head: "header button", cats: ".cats button", acts: view === "consoles" ? ".resume" : ".info button, .info a[href]" }[p])].filter((e) => !e.disabled && e.offsetParent !== null);
function goTo(p, from) {
  if (p === "items") { focusGame(); return true; }
  const l = partButtons(p);
  if (!l.length) { const next = from !== p && routes()[p] && routes()[p][from]; return next && next !== p ? goTo(next, from) : false; }
  const el = p === "cats" ? $(".cats [aria-current=true]") : p === "head" ? l.find((e) => e.id === "meChip") || l[0] : l[0];
  el.focus({ preventScroll: true }); if (p === "acts") scrollTo(el);
  return true;
}
const routes = () => (view === "consoles" ? WAYS_OUT.deck : document.body.dataset.skin === "nds" ? WAYS_OUT.nds : WAYS_OUT[document.body.dataset.layout] || WAYS_OUT.cross);
// Select jumps from any game straight to its Play, Split screen and Game menu
// buttons, and back.
function moreButtons() { if (S.running) return; if (partOf(document.activeElement) === "acts") focusGame(); else if (partButtons("acts").length) goTo("acts", "items"); else return; chime("move"); }
function homeMove(d) {
  if (S.running) return focusGame();
  const by = d === "left" || d === "up" ? -1 : 1, side = d === "left" || d === "right", cur = document.activeElement, part = partOf(cur) || "items", out = routes()[part][d];
  const away = () => { if (out && goTo(out, d)) chime("move"); };
  if (part !== "items") { // rows of buttons
    const l = partButtons(part), i = l.indexOf(cur);
    if (part === "cats" && side) { const n = CATS.findIndex(([c]) => c === cat) + by; if (CATS[n]) { chime("move"); cat = CATS[n][0]; drawHome(); $(".cats [aria-current=true]").focus({ preventScroll: true }); } return; }
    if (part === "acts") { // these can wrap onto several rows
      const a = cur.getBoundingClientRect(), next = l.filter((e) => { const b = e.getBoundingClientRect(); return side ? Math.abs(b.top - a.top) < 8 && (b.left - a.left) * by > 0 : (b.top - a.top) * by > 8; }).sort((p, q) => { const x = p.getBoundingClientRect(), y = q.getBoundingClientRect(); return Math.hypot(x.left - a.left, x.top - a.top) - Math.hypot(y.left - a.left, y.top - a.top); })[0];
      if (next) { next.focus({ preventScroll: true }); scrollTo(next); return chime("move"); }
      return away();
    }
    if (side) { if (l[i + by]) { l[i + by].focus(); chime("move"); } return; }
    return away();
  }
  if (view === "consoles") {
    if (!side) return away();
    deckTo((deckAt + by + DECK.length) % DECK.length); return focusGame();
  }
  const lay = document.body.dataset.layout, at = current.indexOf(here()), all = [...document.querySelectorAll(".item")], to = (n) => { highlight(current[n].key); focusGame(); };
  if (lay === "ring") return side ? to((at + by + all.length) % all.length) : away();
  if (lay === "grid") {
    const row = all.findIndex((e) => e.offsetTop > all[0].offsetTop + 4), n = row < 0 ? all.length : row;
    if (side) return (by < 0 ? at % n === 0 : at % n === n - 1 || at === all.length - 1) ? away() : to(at + by);
    if (at + by * n >= 0 && at + by * n < all.length) return to(at + by * n);
    if (by > 0 && Math.floor(at / n) < Math.floor((all.length - 1) / n)) return to(all.length - 1);
    return away();
  }
  if (side || (at === 0 && by < 0)) return away();
  to((at + by) % current.length); // down from the last goes back to the first
}

/* ---- keyboard ---- */
const keysDown = new Set(); // what the keys do is in keys.js
function onKey(e) {
  const down = e.type === "keydown"; if (e.code === "Escape" && e.repeat) { e.preventDefault(); return; } // held down counts once
  if (keyAsk) { e.preventDefault(); if (!down || e.repeat) return; if (e.code === "Escape") { keyAsk = null; layers.at(-1).render(); } else gotKey(e.code); return; }
  if (down && layers.length && layers.at(-1).keyboard && layers.at(-1).keyboard(e)) { e.preventDefault(); return; }
  if (show_.on) { if (down) { e.preventDefault(); show_.stop(); } return; }
  if ((mode === "play" || mode === "guest") && !layers.length) {
    if (e.code === "Escape" && down) { e.preventDefault(); if (mode === "guest") openGuestMenu(); else openPause(); return; }
    if (playKey(e) || (mode === "play" && shortcutKey(e))) e.preventDefault();
    return;
  }
  if (!down) { if (e.code === "Space" && !typingIn() && whatKey("menu", "Space")) e.preventDefault(); return; }
  if (mode === "loading") return;
  if (mode === "browse" && !layers.length && e.ctrlKey && e.code === "KeyF") { e.preventDefault(); return openFind(); }
  if (e.code === "Escape") { e.preventDefault(); if (capture) { capture = null; layers.at(-1).render(); } else back(); return; }
  if (menuKey(e)) e.preventDefault();
}
for (const ev of ["keydown", "keyup"]) window.addEventListener(ev, onKey);
function usePad(on) {
  if (on) { showMouse(false); fullNow(); }
  if (document.body.classList.contains("pad-nav") === on) return;
  document.body.classList.toggle("pad-nav", on); // also hides the mouse pointer
  if (PD) PD.cursor(!on);
  renderHint();
}
/* The mouse pointer stays away until somebody really moves the mouse. With a
   controller connected it leaves again as soon as the mouse rests, and at once
   when a button is pressed. */
let mouseAt = null, mouseWay = 0, mouseTime = 0, mouseTimer = 0, mouseGone = false;
let fingerAt = 0; // a finger also reports mouse movements, right after it touched
window.addEventListener("touchstart", () => { fingerAt = Date.now(); }, { capture: true, passive: true });
function showMouse(on) {
  if (Date.now() - fingerAt < 1200) return;
  clearTimeout(mouseTimer);
  if (on && pads.size) mouseTimer = setTimeout(() => showMouse(false), 2000);
  if (document.body.classList.contains("no-mouse") === !on && (on || mouseGone)) return;
  mouseGone = !on;
  document.body.classList.toggle("no-mouse", !on);
  if (PD) PD.cursor(on);
  // The browser only looks at the pointer again when something new is under it, so for a moment there is.
  const veil = $("#nomouse"); veil.hidden = false; setTimeout(() => { veil.hidden = true; }, 60);
  if (!on) { mouseWay = 0; if (pads.size && document.hasFocus()) api("/api/nudge", {}).catch(() => {}); }
}
function mouseMoved(x, y) {
  const now = Date.now(), d = mouseAt ? Math.hypot(x - mouseAt[0], y - mouseAt[1]) : 0; mouseAt = [x, y];
  if (!d) return false; // pages that move under a resting mouse report this too
  if (now - mouseTime > 400) mouseWay = 0; mouseTime = now; mouseWay += d;
  if (document.body.classList.contains("no-mouse") && mouseWay < 6) return false; // a bump against the table
  showMouse(true); usePad(false); return true;
}
window.addEventListener("mousemove", (e) => { if (mouseMoved(e.screenX, e.screenY) && show_.on && Date.now() - show_.on > 1500) show_.stop(); }, true);
// A finger closes the showcase too. Phones send no mouse press for a picture, so this listens to the touch itself.
$("#show").addEventListener("touchstart", (e) => { if (e.target.closest("button")) return; e.preventDefault(); e.stopPropagation(); if (Date.now() - show_.on > 350) show_.stop(); }, { passive: false });
window.addEventListener("mousedown", (e) => { if (show_.on && e.target.closest("#show button")) return; if (show_.on) { e.preventDefault(); e.stopPropagation(); return show_.stop(); } if (e.isTrusted) showMouse(true); usePad(false); }, true);

/* ---- controller page ---- */
const padPick = () => { const i = pads.has(lastPad) ? lastPad : pads.keys().next().value; return i === undefined ? null : [i, pads.get(i)]; };

function padPage() {
  const cur = padPick();
  if (!cur) return [h("h3", {}, "Controller"),
    h("p", { class: "note" }, "Plug in your controller or pair it over Bluetooth, then press any button on it. Browsers only notice a controller after its first button press."),
    !WEB && h("div", { class: "row", style: "margin-bottom:14px" }, h("button", { class: "main", "data-key": "pad-phone", onclick: openPhone }, "Use a phone instead")),
    padSvg(),
    !HAND && h("div", { class: "row", style: "margin-top:14px" }, h("button", { "data-key": "pad-keys", onclick: () => { page = "keys"; keyPage = ""; layers.at(-1).render(); } }, "Play with the keyboard and mouse"))];
  const [index, p] = cur, map = bindings(p.id);
  const ask = (k) => { capture = { pad: index, key: k, armed: false }; layers.at(-1).render(); };
  return [h("h3", {}, padName(p.id)),
    h("p", { class: "note" }, capture ? `Press the button you want for ${NAME[capture.key]}. Esc cancels.` : "Press buttons to test them. To change one, pick it here or on the picture, then press the new button."),
    padSvg(ask),
    h("div", { class: "binds" }, BUTTONS.map(([k, , , n]) => h("button", { "data-key": "b-" + k, class: capture && capture.key === k ? "wait" : "", onclick: () => ask(k) }, n, h("span", {}, capture && capture.key === k ? "Press it now" : bindName(p.id, map[k]))))),
    h("div", { class: "row", style: "margin:14px 0" },
      h("button", { "data-key": "pad-reset", onclick: () => { delete prefs.pads[p.id]; setPref("pads", prefs.pads); toast("Buttons are back to normal"); } }, "Reset buttons"),
      pads.size > 1 && h("button", { "data-key": "pad-next", onclick: () => { const ks = [...pads.keys()]; lastPad = ks[(ks.indexOf(index) + 1) % ks.length]; layers.at(-1).render(); } }, "Show the next controller")),
    field("Rumble", null, prefCheck("rumble")),
    field("Stick dead zone", "Raise it if a stick drifts on its own", slider("deadzone", 0, 0.5, 0.01)),
    field("Left stick also works as the D-pad", "On consoles that had no stick, and in PS1 games", prefCheck("stickDpad")),
    h("div", { class: "row" }, h("button", { "data-key": "pad-players", onclick: () => openPlayers() }, "Who is playing"), !WEB && h("button", { "data-key": "pad-phone", onclick: openPhone }, "Use a phone as a controller"))];
}

function padSvg(ask) {
  const NS = "http://www.w3.org/2000/svg";
  const s = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const i in a) e.setAttribute(i, a[i]); e.append(...k); return e; };
  const part = (k, shape, ...more) => {
    const g = s("g", { class: "hit" + (capture && capture.key === k ? " wait" : ""), "data-btn": k }, shape, ...more);
    if (ask) g.addEventListener("click", () => ask(k));
    return g;
  };
  const rect = (x, y, w, hh, r) => s("rect", { class: "part", x, y, width: w, height: hh, rx: r });
  const circ = (cx, cy, r) => s("circle", { class: "part", cx, cy, r });
  const text = (x, y, t) => { const e = s("text", { x, y }); e.textContent = t; return e; };
  const sym = (d, c) => s("path", { class: "sym", d, stroke: `var(--${c})` });
  return s("svg", { class: "padview", viewBox: "0 0 560 300", role: "img", "aria-label": "Controller" },
    part("l2", rect(86, 8, 92, 24, 8), text(132, 20, "L2")), part("r2", rect(382, 8, 92, 24, 8), text(428, 20, "R2")),
    part("l1", rect(80, 37, 104, 20, 8), text(132, 47, "L1")), part("r1", rect(376, 37, 104, 20, 8), text(428, 47, "R1")),
    s("path", { class: "body", d: "M132 62 H428 C486 62 508 104 522 164 C536 224 540 284 500 290 C464 295 444 246 418 218 H142 C116 246 96 295 60 290 C20 284 24 224 38 164 C52 104 74 62 132 62Z" }),
    part("up", rect(120, 92, 24, 30, 5)), part("down", rect(120, 146, 24, 30, 5)), part("left", rect(90, 122, 30, 24, 5)), part("right", rect(144, 122, 30, 24, 5)),
    part("triangle", circ(428, 100, 16), sym("M428 92 L436 106 H420Z", "triangle")), part("cross", circ(428, 168, 16), sym("M422 162 L434 174 M434 162 L422 174", "cross")),
    part("square", circ(394, 134, 16), sym("M387.500 127.500 H400.500 V140.500 H387.500Z", "square")), part("circle", circ(462, 134, 16), sym("M454.500 134 a7.500 7.500 0 1 0 15 0 a7.500 7.500 0 1 0 -15 0", "circle")),
    part("select", rect(218, 106, 46, 20, 10), text(241, 116, "Select")), part("start", rect(296, 106, 46, 20, 10), text(319, 116, "Start")),
    part("l3", circ(204, 194, 30), s("g", { "data-stick": "L" }, s("circle", { cx: 204, cy: 194, r: 17, fill: "var(--shell-3)" }), text(204, 194, "L3"))),
    part("r3", circ(356, 194, 30), s("g", { "data-stick": "R" }, s("circle", { cx: 356, cy: 194, r: 17, fill: "var(--shell-3)" }), text(356, 194, "R3"))));
}
function lightPad(held, L, R) {
  for (const g of document.querySelectorAll("[data-btn]")) g.classList.toggle("down", !!held[g.dataset.btn]);
  for (const [n, v] of [["L", L], ["R", R]]) { const g = $(`[data-stick=${n}]`); if (g) g.setAttribute("transform", `translate(${v[0] * 12} ${v[1] * 12})`); }
}

function renderPadChip() {
  const c = $("#padChip"), n = pads.size;
  c.classList.toggle("on", n > 0);
  fill(c, h("span", { class: "leds" }, [0, 1, 2, 3].map((i) => h("i", { class: i < n ? "on" : "", style: `--p:${PLAYER_COLORS[i]}` }))), h("span", {}, n > 1 ? [...pads.keys()].map((i) => nameFor(holderOf(i))).join(", ") : n ? padName(padPick()[1].id) : HAND ? "No controller" : "Press a button on your controller"));
}
function renderLegend() {
  const k = pads.size
    ? [[label("cross"), "Select"], [label("circle"), "Back"], ...(view === "home" ? [[label("select"), "More buttons"], [label("triangle"), "Game menu"], [label("l2") + " / " + label("r2"), "Change section"], [label("l1") + " / " + label("r1"), "Change console"]] : [[label("l1") + " / " + label("r1"), "Next maker"]]), [label("square"), "Add a game"], [label("start"), "Settings"]]
    : [["Arrows", "Move"], [keyName("Enter"), "Select"], ["Esc", "Back"], ...(view === "home" ? [[keyFor("menu", "prev") + " / " + keyFor("menu", "next"), "Change section"], [keyFor("menu", "game"), "Game menu"]] : []), [keyFor("menu", "prevc") + " / " + keyFor("menu", "nextc"), view === "home" ? "Change console" : "Next maker"], [keyFor("menu", "find"), "Search"], [keyFor("menu", "settings"), "Settings"], ["F11", "Fullscreen"]];
  fill($("#legend"), k.map(([a, b]) => h("span", {}, h("kbd", {}, a), b)));
  renderHint();
}
// The same help along the bottom while a panel is open.
function renderHint() {
  const el = $("#hint"), top = layers.at(-1);
  el.hidden = !(top && (pads.size || !HAND) && document.body.classList.contains("pad-nav"));
  if (el.hidden) return;
  const k = !pads.size ? (top.hints ? [[keyName("Enter"), "Done"], ["Esc", "Cancel"]] : [[keyName("Enter"), "Select"], ["Esc", "Back"], ...($("aside", top.el) ? [[keyFor("menu", "prev") + " / " + keyFor("menu", "next"), "Change page"]] : [])]) : top.hints || [[label("cross"), "Select"], [label("circle"), "Back"], ...($("aside", top.el) ? [[label("l1") + " / " + label("r1"), "Change page"]] : []), ["Right stick", "Scroll"]];
  fill(el, k.map(([a, b]) => h("span", {}, h("kbd", {}, a), b)));
}

/* ---------- go ---------- */
$("#where").addEventListener("click", () => back());
const hasFiles = (e) => mode === "browse" && e.dataTransfer && [...e.dataTransfer.types].includes("Files");
window.addEventListener("dragover", (e) => { e.preventDefault(); $("#drop").hidden = !hasFiles(e); });
window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("#drop").hidden = true; });
window.addEventListener("drop", (e) => { e.preventDefault(); $("#drop").hidden = true; if (hasFiles(e)) addFiles(e.dataTransfer.files); });
function spent(sec) { const m = Math.floor(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }
function tick() { $("#clock").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
tick(); setInterval(tick, 5000);
$("#padChip").addEventListener("click", () => openPlayers());
window.addEventListener("focus", () => { if (mode === "browse") { refresh(); lookNow(); } });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "play") openPause(); });
const events = WEB ? JOY.events() : new EventSource("/api/events");
let greeted = false; // after a dropped connection, catch up on what was missed
events.onmessage = (e) => { if (e.data.startsWith("play:")) openedFromWindows(e.data.slice(5));
  else if (e.data === "update") lookUpdate();
  else if (e.data === "quit") closedNow();
  else if (e.data === "adding") followJob(async () => { if (mode === "browse") await refresh(); });
  else if (e.data === "hello") { if (greeted && mode === "browse") refresh(); greeted = true; }
  else if (e.data.startsWith("fail:")) toast(e.data.slice(5), true);
  else if (e.data === "ended") { muteUntilReleased(); refresh().then(() => { focusGame(); shareStatus(); checkWins(); syncSoon(); }); } else if (e.data === "library" && mode === "browse" && !adding) refresh(); };
window.addEventListener("pagehide", () => {
  if (prefsLoaded) fetch("/api/prefs", { method: "POST", keepalive: true, headers: { "X-Joydrome": "1" }, body: JSON.stringify(prefs) });
});
// Setup is replacing Joydrome, or it is being removed.
function closedNow() {
  events.close(); window.close();
  const l = openLayer(() => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Joydrome is closed"), h("p", { class: "note" }, "You can close this window."))));
  l.locked = true;
}
// A game file was double-clicked, or opened with Joydrome, in Windows.
async function openedFromWindows(id) {
  for (let i = 0; i < 50 && !prefsLoaded; i++) await new Promise((r) => setTimeout(r, 100));
  await refresh();
  const g = gameById(id);
  if (!g) return;
  window.focus();
  if (layers.some((l) => l.locked)) return toast(`${g.title} is in your library.`);
  if (mode !== "browse" || S.running) return toast(`${g.title} is in your library. It starts when you pick it.`);
  while (layers.length) layers.at(-1).close(true);
  openConsole(g.made ? "made" : g.system || "all");
  spot.games = "g-" + g.id;
  render(); focusGame();
  chooseGame(g);
}

// The rest starts once every script has loaded.
window.addEventListener("DOMContentLoaded", async () => {
  await refresh();
  focusGame();
  await startProgress();
  await startPlayers(); await loadNets(); await startExtras();
  await startAccount();
  startNews();
  setInterval(poll, 4);
});
