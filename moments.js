"use strict";
/* What the extra buttons do while you play: rewind, fast forward, clips,
   screenshots and quick messages. Also Quick Resume, cheat codes, and
   RetroAchievements. */

/* ---------- small notes at the top left of the game ---------- */
function hud(key, text, part) {
  const box = $("#hud"); let el = box.querySelector(`[data-hud="${key}"]`);
  if (text === null) { if (el) el.remove(); return; }
  if (!el) { el = h("div", { "data-hud": key }, h("span"), h("i")); box.append(el); }
  if (el.firstChild.textContent !== text) el.firstChild.textContent = text;
  el.lastChild.hidden = part === undefined; if (part !== undefined) el.lastChild.style.setProperty("--part", Math.max(0, Math.min(1, part)));
}

/* ---------- when a game starts and ends ---------- */
let backTimer = 0;
function began() {
  if (!PD || !PD.native) return;
  if (!playing.special) { const on = codesOn(playing.game.id); if (on.length && codesFit()) PD.cheats(on); }
  setTimeout(() => { if (PD && PD.native && mode === "play") reel.start(PD); }, 1200);
}
function ended() { reel.stop(); setBack(false); for (const k of ["clip", "back", "fast", "clock"]) hud(k, null); raGame = null; }
function resume(g, state, who) { quickly = g.id; play(g, state, undefined, who); }
let quickly = "";

function setBack(on) {
  clearInterval(backTimer);
  if (!on) { if (PD && PD.native && PD.backing) { PD.rewind(false); muteUntilReleased(); } hud("back", null); return; }
  if (playing.special) return toast("No rewinding in a challenge or party game", true);
  if (guests.size && [...guests.values()].some((g) => g.joined && g.role === "seat") && PD.tiles.length > 1) return;
  if (!PD.native || !PD.rewind(true)) return toast(!prefs.rewind ? "Rewind is off. Turn it on in Settings > While you play." : "Rewind works on consoles up to the PS1", true);
  let most = 0;
  const draw = () => { const l = PD ? Math.max(0, PD.tiles[0].left - 1) : 0; most = Math.max(most, l); hud("back", most && !l ? "That is as far as it goes" : "Rewinding", most ? l / most : 1); };
  draw(); backTimer = setInterval(draw, 60);
}
function setFast(on) {
  if (playing.special) return toast("Everyone plays at normal speed here", true);
  playing.fast = on; PD.fast(on); hud("fast", on ? "Fast forward" : null);
}

/* ---------- shortcuts ---------- */
const HOT = [["select", "Select"], ["l3", "Left stick click"], ["r3", "Right stick click"], ["off", "No shortcuts"]];
const hotName = () => (prefs.hotkey === "off" ? "the menu" : label(prefs.hotkey));
// Holding one button turns the others into shortcuts. A short press of it
// still reaches the game. Says whether the press was used up here.
function shortcut(index, p, held, now) {
  const k = prefs.hotkey, was = p.was || {};
  p.was = Object.assign({}, held);
  if (k === "off" || !PD || !PD.native) return false;
  const hit = (b) => p.was[b] && !was[b], none = () => { for (const b in held) held[b] = false; };
  if (!held[k]) {
    if (p.hot) {
      const { used, at } = p.hot; p.hot = null;
      if (p.rewinds) { p.rewinds = false; setBack(false); }
      if (used) p.quiet = true; else if (now - at < 260) p.tap = now + 70;
    }
    if (p.quiet) { if (Object.values(held).some(Boolean)) none(); else p.quiet = false; } // the other button is let go a moment later
    if (p.tap) { if (now < p.tap) held[k] = true; else p.tap = 0; }
    return false;
  }
  p.hot ??= { at: now, used: false };
  if (held.start) return false; // that is the menu
  const use = (b, fn) => { if (hit(b)) { p.hot.used = true; fn(); } };
  use("l1", () => { p.rewinds = true; setBack(true); });
  if (p.rewinds && !held.l1) { p.rewinds = false; setBack(false); p.muted = false; }
  use("r1", () => setFast(!playing.fast));
  use("square", () => reel.save()); use("triangle", snapshot);
  use("down", micSwitch); use("up", () => openSay()); use("right", openNotes); use("left", () => crew.panel());
  if (layers.length) return true;
  if (p.hot.used) none(); else if (now - p.hot.at < 260) held[k] = false;
  return false;
}
function extrasPage() {
  const on = prefs.hotkey !== "off", k = hotName(), line = (a, b, c) => h("li", {}, h("strong", {}, a), h("span", { class: "row" }, on && h("kbd", {}, `${k} + ${b}`), h("kbd", {}, c)));
  return [h("h3", {}, "While you play"),
    field("Quick Resume", "Picking a game puts you back in the exact moment you left it. The game menu can still start from the beginning.", prefCheck("quickResume")),
    field("Rewind", "On consoles up to the PS1. Applies the next time you start a game.", prefCheck("rewind")),
    field("Keep the last moments ready as a clip", "Turn it off if a game stutters", prefChoice("clipLen", [["0", "Off"], ["15", "15 seconds"], ["30", "30 seconds"], ["60", "One minute"], ["120", "Two minutes"]])),
    h("h4", {}, "Shortcuts"),
    field("Hold this button on the controller", "Then press another one. A short press still goes to the game.", prefChoice("hotkey", HOT)),
    h("ul", { class: "people keys_" + (HAND ? " nokeys" : "") }, line("Rewind while held", label("l1"), keyFor("play", "back")), line("Fast forward on or off", label("r1"), keyFor("play", "fast")), line("Keep the last moments", label("square"), keyFor("play", "clip")), line("Screenshot", label("triangle"), keyFor("play", "shot")), line("Quick message to friends", label("up"), keyFor("play", "say")), line("Mute your microphone", label("down"), keyFor("play", "mic")), line("Party", label("left"), keyFor("play", "party")), line("Notifications", label("right"), keyFor("play", "notes")), line("Menu", label("start"), "Esc")),
    !HAND && h("button", { "data-key": "ex-keys", onclick: () => { page = "keys"; keyPage = "play"; layers.at(-1).render(); } }, "Change these keys"),
    h("h4", {}, "Clips"),
    field("Let friends send me clips", "They land under Clips with their name on them", prefCheck("gifts")),
    h("button", { "data-key": "ex-dir", onclick: guard(() => api("/api/open", { which: "clips" })) }, "Open the clips folder")];
}
const capturePanel = (l) => [h("h3", {}, "Clips and challenges"), h("p", { class: "note" }, "Keep what just happened, or send friends the exact spot you are in."),
  h("div", { class: "menu" },
    h("button", { "data-key": "cp-clip", onclick: () => reel.save() }, prefs.clipLen === "0" ? "Clips are off" : `Keep the last ${prefs.clipLen} seconds`),
    h("button", { "data-key": "cp-shot", onclick: guard(async () => { await keepClip(await PD.shotNow(), { game: playing.game }); toast("Screenshot kept. It is under Clips."); }) }, "Take a screenshot"),
    !ownScreen() && hasStates(playing.game.system) && h("button", { "data-key": "cp-dare", onclick: () => makeDare() }, "Challenge friends from here")),
  h("p", { class: "note", style: "margin-top:16px" }, `Without the menu: hold ${hotName()} and press ${label("square")} for a clip or ${label("triangle")} for a screenshot.`)];

/* ---------- Quick Resume between games ---------- */
function openSwap() {
  openLayer((l) => h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Switch game"), h("p", { class: "note" }, "This game waits exactly where it is."),
    h("div", { class: "found" }, recentGames().filter((g) => g.id !== playing.game.id).slice(0, 10).map((g, i) => h("button", { "data-key": "sw-" + g.id, "data-first": !i, onclick: guard(async () => { const who = playing.who[0]; await quit(); if (mode === "browse") { const s = S.states.find((x) => x.id === g.id && x.slot === "auto"); if (who === ME && s && !engineFor(g)) resume(g, `/states/${g.id}/auto.state`, who); else chooseGame(g); } }) }, lastShot(g), h("span", {}, h("strong", {}, g.title), h("small", {}, `${SYS[g.system]}, ${when(g.lastPlayed)}`))))),
    h("button", { class: "quiet", "data-key": "sw-no", onclick: () => l.close() }, "Back"))));
}

/* ---------- cheat codes, for playing by yourself ---------- */
const CHEATS = { nes: "Game Genie, such as SXIOPO, or 01FF:63", snes: "Game Genie or Pro Action Replay, such as 7E0DBE63", gb: "Game Genie or GameShark, such as 010238CD", gbc: "Game Genie or GameShark, such as 010238CD", gba: "GameShark, Action Replay or CodeBreaker, such as 82003884 03E7", sms: "Pro Action Replay, such as 00C10309", gg: "Game Genie or Pro Action Replay", gen: "Game Genie, such as AJBA-AA4G, or Action Replay", ps1: "GameShark, such as 80097A4C 03E7", psp: "CWCheat, such as 0x20A1B2C4 0x0000270F", nds: "Action Replay, such as 0213F2A4 0000270F" };
let codes = {};
const codesOf = (id) => codes[id] || [];
const codesOn = (id) => codesOf(id).filter((c) => c.on).map((c) => c.code.trim().split(/[\r\n+]+/).map((x) => x.trim()).filter(Boolean).join("+"));
const codesFit = () => PD && !PD.lan && !PD.mp && !guests.size && PD.tiles.length === 1;
const saveCodes = guard(() => api("/api/doc/cheats", codes, "PUT"));
function applyCodes(g) {
  saveCodes();
  if (PD && PD.native && playing && playing.game.id === g.id && !playing.special) { if (codesFit()) PD.cheats(codesOn(g.id)); else if (codesOn(g.id).length) toast("Codes stay off while friends are playing along", true); }
  for (const l of layers) l.render();
}
let newCode = { name: "", code: "" };
function cheatPanel(g) {
  const list = codesOf(g.id), text = (k, ph, aria) => h("input", { type: "text", "data-key": "cc-" + k, placeholder: ph, "aria-label": aria, spellcheck: "false", autocomplete: "off", value: newCode[k], oninput: (e) => { newCode[k] = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") add_(); } });
  const add_ = () => { const c = newCode.code.trim(); if (!c) return toast("Type the code first", true); if (!/[0-9a-z]{4}/i.test(c)) return toast("That does not look like a code", true); (codes[g.id] ??= []).push({ id: hexId(), name: newCode.name.trim() || "Code " + (list.length + 1), code: c, on: true }); newCode = { name: "", code: "" }; applyCodes(g); };
  return [h("h3", {}, "Cheat codes"), h("p", { class: "note" }, "For playing by yourself. They switch off when a friend joins, and RetroAchievements do not count while one is on. Some codes stay in effect until you restart the game."),
    list.map((c) => h("div", { class: "field" }, h("span", {}, c.name, h("small", { class: "wrap" }, c.code)), h("div", { class: "row" }, h("input", { type: "checkbox", "data-key": "co-" + c.id, "aria-label": c.name, checked: c.on, onchange: (e) => { c.on = e.target.checked; applyCodes(g); } }), h("button", { class: "quiet", "data-key": "cx-" + c.id, onclick: () => { codes[g.id] = codesOf(g.id).filter((x) => x !== c); applyCodes(g); } }, "Remove")))),
    h("h4", {}, "Add a code"), h("p", { class: "note" }, `${SHORT[g.system]} takes ${CHEATS[g.system]}. Put + between the parts of a longer one.`),
    h("div", { class: "menu" }, text("name", "What it does", "What the code does"), text("code", "The code", "The code itself"), h("button", { class: "main", "data-key": "cc-add", onclick: add_ }, "Add and switch on"))];
}
const openCheats = (g) => openLayer((l) => h("div", { class: "panel one" }, h("section", {}, h("p", { class: "note" }, g.title), cheatPanel(g), h("div", { class: "row", style: "margin-top:18px" }, h("button", { class: "main", "data-first": true, "data-key": "cc-ok", onclick: () => l.close() }, "Done")))));

/* ---------- RetroAchievements ---------- */
let raUser = "", raGame = null, raForm = { user: "", pass: "" }, raBusy = false;
const RA_ON = ["nes", "snes", "gb", "gbc", "gba", "nds", "sms", "gg", "gen", "a26", "a78", "ps1", "ps2", "psp"];
const loadRa = async () => { try { raUser = (await api("/api/ra")).user; } catch { raUser = ""; } };
function achieved(game, m) {
  if (m.t === "game") { raGame = m; if (game.raSaid) { for (const l of layers) l.render(); return; } game.raSaid = true; toast(m.all ? `RetroAchievements: ${m.have} of ${m.all} earned in ${m.title}` : `RetroAchievements knows ${m.title}, but has no achievements for it yet`); }
  else if (m.t === "got") { trophy(m); }
  else if (m.t === "part") { hud("ra", `${m.title}: ${m.part}`); clearTimeout(achieved.t); achieved.t = setTimeout(() => hud("ra", null), 2500); }
  else if (m.t === "all") toast("You earned every achievement in this game!");
  else if (m.t === "none") { raGame = { none: true }; }
  else if (m.t === "signin") { toast("RetroAchievements wants you to sign in again. Open Settings > RetroAchievements.", true); }
  else if (m.t === "offline") toast("RetroAchievements cannot be reached. What you earn is sent when it is back.", true);
  else if (m.t === "online") toast("RetroAchievements is back, and has everything you earned");
  else if (m.t === "error") toast("RetroAchievements: " + (m.text || "something went wrong"), true);
  for (const l of layers) l.render();
}
function trophy(m) { // in the same column as other messages, so they never cover each other
  const el = h("div", { class: "toast trophy" }, h("img", { src: `/ra/${m.badge}.png`, alt: "", onerror: (e) => { e.target.hidden = true; } }), h("span", {}, h("small", {}, `Achievement, ${m.points} points`), h("strong", {}, m.title), h("span", {}, m.about)));
  $("#toasts").append(el); setTimeout(() => el.remove(), 7000); fanfare();
}
const raRows = () => raGame && raGame.list && [h("h4", {}, `RetroAchievements, ${raGame.have} of ${raGame.all}`), h("ul", { class: "wins ralist" }, raGame.list.map((a) => h("li", { class: a.got ? "got" : "" }, h("img", { src: `/ra/${a.badge}${a.got ? "" : "_lock"}.png`, alt: "", loading: "lazy" }), h("span", {}, h("strong", {}, a.title), h("small", {}, a.about)), h("small", {}, a.got ? "Earned" : a.part || a.points + " points"))))];
function raPage() {
  const text = (k, type, aria) => (type === "password" ? secretBox : (x) => x)(h("input", { type, "data-key": "ra-" + k, "aria-label": aria, placeholder: aria, spellcheck: "false", autocomplete: "off", value: raForm[k], oninput: (e) => { raForm[k] = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") go(); } }));
  const go = async () => {
    if (raBusy || !raForm.user.trim() || !raForm.pass) return;
    raBusy = true; layers.at(-1).render();
    try { raUser = (await api("/api/ra", { user: raForm.user.trim(), pass: raForm.pass })).user; toast(`Signed in to RetroAchievements as ${raUser}`); } catch (e) { toast(e.message, true); }
    raForm.pass = ""; raBusy = false; for (const l of layers) l.render();
  };
  const intro = [h("h3", {}, "RetroAchievements"), h("p", { class: "note" }, "A free website where players have made real achievements for thousands of older games, like \u201cbeat the first boss without being hit\u201d. They pop up while you play, and your profile there keeps them.")];
  if (raUser) return [...intro, h("p", {}, "Signed in as ", h("strong", {}, raUser)), field("Count achievements while I play", "Applies the next time you start a game", prefCheck("ra")),
    h("p", { class: "note" }, `Works on ${RA_ON.map((k) => SHORT[k]).join(", ")}. The game file has to be one the site knows; ZIP, CHD and CSO copies of disc games are not recognized. Joydrome is new to the site and has save states and rewind, so you earn the casual kind, called softcore.`),
    h("div", { class: "row" }, h("button", { "data-key": "ra-out", onclick: guard(async () => { await api("/api/ra", undefined, "DELETE"); raUser = ""; raGame = null; render(); }) }, "Sign out"), h("a", { href: "https://retroachievements.org/user/" + encodeURIComponent(raUser), target: "_blank", rel: "noopener", "data-key": "ra-web" }, "See my profile"))];
  return [...intro, h("h4", {}, "Sign in"), h("p", { class: "note" }, "With your account from retroachievements.org. The password goes straight to them and is not kept here."),
    h("div", { class: "menu" }, text("user", "text", "Username"), text("pass", "password", "Password"), h("button", { class: "main", "data-key": "ra-go", disabled: raBusy, onclick: go }, raBusy ? "Signing in" : "Sign in")),
    h("p", { class: "note", style: "margin-top:14px" }, "No account yet? ", h("a", { href: "https://retroachievements.org/createaccount.php", target: "_blank", rel: "noopener", "data-key": "ra-new" }, "Make one for free"), ".")];
}

async function startExtras() {
  try { codes = await api("/api/doc/cheats"); } catch { codes = {}; }
  loadCan(); await startFaces(); await Promise.all([loadClips().catch(() => {}), loadRa(), startChats(), startDares()]);
  tunes.check(); render();
}
