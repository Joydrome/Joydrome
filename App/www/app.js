"use strict";
/* Joydrome for the App Store: only the games made for it. © 2026 Alier Vega-Morales. All rights reserved. */
const $ = (q) => document.querySelector(q);
function h(t, a, ...k) { const e = document.createElement(t); for (const i in a || {}) { const v = a[i]; if (v === false || v == null) continue; if (i.startsWith("on")) e[i] = v; else e.setAttribute(i, v === true ? "" : v); } e.append(...k.flat(9).filter((x) => x || x === 0)); return e; }
const box = window.webkit && webkit.messageHandlers && webkit.messageHandlers.box; // the iPhone's own storage
const disk = {
  async get(k) { try { return box ? await box.postMessage({ get: k }) : localStorage.getItem("jd-" + k); } catch { return null; } },
  async set(k, v) { try { if (box) await box.postMessage({ set: k, to: v }); else localStorage.setItem("jd-" + k, v); } catch (e) { console.warn("not saved", e); } },
};
let GAMES = [], now = null, wasPad = false; const sheets = [];
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 4200); }
const chime = () => {}, guard = (f) => async (...a) => { try { return await f(...a); } catch (e) { toast(e.message); } };
const edges = () => { if (turn.on) return turn.edges(); const [t, r, b, l] = turn.raw(), wide = innerWidth > innerHeight; return wide && t > 30 && l < 1 && r < 1 ? [0, t, Math.min(b, 21), t] : !wide && t < 1 && Math.max(l, r) > 30 ? [Math.max(l, r), 0, Math.max(b, 21), 0] : [t, r, b, l]; }; // also right after the phone was turned
const wide = () => { if (turn.set(!!now)) dispatchEvent(new Event("resize")); }; addEventListener("resize", () => wide()); setInterval(() => wide(), 300); // games are always wide (turn.js)
const rude = /f+u+c+k|sh[i1]t|n[i1]gg|c+u+n+t|b[i1]tch|wh[o0]re|f[a4]gg|r[e3]tard|p[o0]rn|n[a4]z[i1]|h[i1]tler|r[a4]pe|d[i1]ck|p[e3]n[i1]s|p[u]ssy|s[e3]x/i, okName = (n) => (rude.test(n.replace(/[^a-z0-9]/gi, "")) ? "Player" : n);

/* ---------- sheets ---------- */
function sheet(make, closed) {
  const el = h("div", { class: "sheet", role: "dialog", "aria-modal": "true" }), s = { el, close(quiet) { const i = sheets.indexOf(s); if (i < 0) return; sheets.splice(i, 1); el.remove(); if (closed && !quiet) closed(); hold(); }, draw() { el.replaceChildren(h("div", {}, make(s))); if (wasPad) focusFirst(); } };
  el.onclick = (e) => { if (e.target === el) s.close(); }; sheets.push(s); $("#sheets").append(el); s.draw(); hold(); return s;
}
const hold = () => { if (now && now.game && now.game.setPaused) now.game.setPaused(sheets.length > 0 || document.hidden); if (now && !sheets.length) setTimeout(() => $("#game").contentWindow && $("#game").contentWindow.focus(), 0); };
const line = (t, n, f, go) => h("button", { class: go && "go", onclick: f }, h("span", {}, t), n && h("small", {}, n));

/* ---------- the first screen ---------- */
function home() {
  $("#me").textContent = A.name || "Your name"; $("#acc").textContent = Acct.me ? "Account" : "Sign in"; $("#doors").replaceChildren(...GAMES.map((g) => h("section", { class: "door", "aria-label": g.title }, h("img", { src: `games/${g.slug}/cover.jpg`, alt: g.title, style: `object-position:${g.at || "50% 50%"}` }),
    h("div", {}, h("p", {}, g.tagline), h("div", { class: "row" }, h("button", { class: "go", onclick: () => play(g) }, "Play"), h("button", { onclick: () => online(g) }, "Online"), h("button", { onclick: () => controls(g) }, "Controls"))))));
}
function controls(g) { sheet((s) => [h("h2", {}, g.title), h("p", {}, g.about), h("p", {}, g.players), h("h3", {}, "On the screen"), h("p", {}, g.touch), h("h3", {}, "With a controller"), h("dl", {}, g.controls.map(([a, b]) => [h("dt", {}, a), h("dd", {}, b)])), h("p", { class: "legal" }, g.rights), h("div", { class: "list" }, line("Done", "", () => s.close(), true))]); }
function rename(then) {
  sheet((s) => { const i = h("input", { type: "text", value: A.name, placeholder: "Your name", "aria-label": "Your name", maxlength: "20", autocomplete: "off", autocorrect: "off", spellcheck: "false" }), ok = () => { A.name = okName(clean(i.value)).slice(0, 20); disk.set("name", A.name); home(); s.close(); if (then) then(); }; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
    return [h("h2", {}, "Your name"), h("p", {}, "The people you play with see it."), h("div", { class: "entry" }, i, h("button", { class: "go", onclick: ok }, "Save"))]; });
}
$("#me").onclick = () => rename(); $("#acc").onclick = () => account();
$("#about").onclick = () => sheet((s) => [h("h2", {}, "Joydrome " + VERSION), h("p", {}, "Original games by Alier Vega-Morales. Your progress stays on this device, or goes with you if you sign in. No ads and no tracking."), h("div", { class: "list" }, h("button", { onclick: () => window.open(SITE + "app-privacy.html") }, "Privacy policy"), h("button", { onclick: () => window.open(SITE + "app-support.html") }, "Help and contact"), line("Licences", "", async () => { const t = await (await fetch("licences.txt")).text(); sheet((q) => [h("h2", {}, "Licences"), h("p", { class: "legal" }, t), h("div", { class: "list" }, line("Done", "", () => q.close(), true))]); }), line("Done", "", () => s.close(), true))]);
function online(g) {
  if (!A.name) return rename(() => { if (!A.name) { A.name = "Player"; } online(g); });
  sheet((s) => { const go = (how) => { s.close(true); play(g, how); }, i = h("input", { type: "text", placeholder: "Code from a friend", "aria-label": "Code from a friend", autocapitalize: "characters", autocomplete: "off", autocorrect: "off", spellcheck: "false", maxlength: "8" }), join_ = () => { const c = i.value.trim().toUpperCase(); if (c) go({ code: c }); }; i.onkeydown = (e) => { if (e.key === "Enter") join_(); };
    return [h("h2", {}, "Play online"), h("p", {}, `${g.title}, up to ${g.online === "web" ? "eight" : "four"} people on their own devices.`), h("div", { class: "list" }, g.quick.map(([k, t, n], x) => line(t, n, () => go({ quick: true, kind: k }), !x)), line("Play with friends", "Starts the game and gives you a code for them", () => go({ make: true }))), h("h3", {}, "Join a friend"), h("div", { class: "entry" }, i, h("button", { onclick: join_ }, "Join"))]; });
}

/* ---------- a game ---------- */
const room = () => (now ? now.room || (now.mp && now.mp.room) : null);
function share(c) { sheet((s) => [h("h2", {}, "Your code"), h("p", { class: "code" }, c), h("p", {}, "Friends open this game in Joydrome, tap Online and type it. They can come in at any time."), h("div", { class: "list" }, navigator.share && h("button", { onclick: () => navigator.share({ text: `Play ${now.g.title} with me in Joydrome. The code is ${c}` }).catch(() => {}) }, "Send it to a friend"), line("Play", "", () => s.close(), true))]); }
function menu() { // from the small button on the screen, or Select and Start together
  if (!now || sheets.length) return; const r = room();
  sheet((s) => [h("h2", {}, now.g.title), h("p", {}, r ? (r.open ? "This game is open to everybody." : `The code is ${r.code}.`) : "Your progress is kept."), h("div", { class: "list" }, line("Carry on", "", () => s.close(), true), now.g.online === "lockstep" && !r && line("Play with friends", "Gives you a code for them", () => { s.close(true); hold(); openUp(false); }), now.game.arrange && line("Move the buttons", "", () => { s.close(); now.game.arrange(); }), line("Controls", "", () => controls(now.g)), line("Leave the game", "", () => { s.close(true); quit(); }))]);
}
function quit() { if (!now) return; const n = now; now = null; try { if (n.game && n.game.flush) n.game.flush(); } catch (e) { console.warn(e); } if (n.mp) n.mp.close(); else if (n.room) n.room.close(); if (n.game && n.game.close) n.game.close(); $("#game").hidden = true; $("#game").src = "about:blank"; window.WebHost = null; document.body.classList.remove("playing"); while (sheets.length) sheets.at(-1).close(true); $("#home").hidden = false; home(); if (wasPad) focusFirst(); setTimeout(() => { if (!now && Acct.me && unsent) syncNow(); }, 1200); }
async function play(g, how) {
  if (now || play.wait) return; play.wait = true; try { await settled(); } finally { play.wait = false; } if (now) return; const me = now = { g, room: null, mp: null, game: null }; $("#home").hidden = true; document.body.classList.add("playing"); wide();
  window.WebHost = {
    hand: true, safe: edges, held: () => gp().length > 0, names: () => [A.name], pads: () => (sheets.length ? [] : gp()), start: () => (g.online === "web" ? how : null), mouse() {}, load: (n) => disk.get(g.slug + "-" + n), save: (n, s) => saved(g.slug, n, s),
    room: (on) => new Room(g.slug, on), joined: (r) => { me.room = r; if (r && how && how.make && r.host) { how = null; share(r.code); } }, toast, progress() {}, status() {}, failed: (t) => { if (now === me) { quit(); toast(t); } }, quit: () => { if (now === me) quit(); }, menu,
    ready: guard(async (game) => { if (now !== me) return; me.game = game; hold(); if (g.online === "lockstep" && how) await enter(me, how); }),
  };
  const f = $("#game"); f.hidden = false; f.src = `games/${g.slug}/index.html`;
}
// PALEWICK keeps every device on the same turns; see Lockstep in net.js
const host_ = (me) => { let l; const r = new Room(me.g.slug + "-app", { join: (p) => l.joined(p), leave: (p) => l.left(p), msg: (p, m) => l.msg(p, m), bytes: (p, u) => l.bytes(p, u), big() {} }); l = new Lockstep(me.game, r, true); return l; };
const openUp = guard(async (open) => { const me = now; if (!me || me.mp) return; const l = host_(me); try { await l.room.create(open, 4); } catch (e) { l.room.close(); throw e; } if (now !== me) return l.room.close(); await l.begin(me.game.tile); me.mp = me.game.mp = l; if (!open) share(l.room.code); });
async function enter(me, how) {
  if (how.make) return openUp(false); let l = null; const early = [], pass = (k) => (...a) => (l ? l[k](...a) : early.push([k, ...a]));
  const r = new Room(me.g.slug + "-app", { join() {}, leave: (p) => { if (p.host && now === me) { quit(); toast(`${p.name} closed the game`); } }, msg: pass("msg"), bytes: pass("bytes"), big: pass("big") }); toast(how.quick ? "Looking for a game" : "Connecting");
  try { const q = how.quick ? await r.quick(4) : (await r.enter(how.code), "joined"); if (now !== me) return r.close(); if (q === "opened") { r.close(); await nap(400); await openUp(true); return toast("Nobody else is waiting right now. Your game is open, and others can join while you play"); } } catch (e) { r.close(); if (now === me) quit(); throw e; }
  l = new Lockstep(me.game, r, false); l.tile = me.game.tile; l.found = true; me.mp = me.game.mp = l; for (const [k, ...a] of early.splice(0)) l[k](...a);
}

/* ---------- controllers in the menus ---------- */
const gp = () => [...navigator.getGamepads()].filter((g) => g && g.connected && g.buttons.length > 9);
const field = () => (sheets.length ? sheets.at(-1).el : now ? null : $("#home")), able = () => { const f = field(); return f ? [...f.querySelectorAll("button:not([disabled]),input")].filter((b) => b.offsetParent) : []; };
function focusFirst() { const l = able(); const g = l.find((b) => b.classList.contains("go")) || l[0]; if (g) g.focus({ preventScroll: true }); }
function move(dx, dy) { const l = able(), a = document.activeElement; if (!l.includes(a)) return focusFirst(); const r = turn.box(a), X = r.x + r.width / 2, Y = r.y + r.height / 2; let best = null, bd = 1e9; for (const b of l) { if (b === a) continue; const q = turn.box(b), x = q.x + q.width / 2 - X, y = q.y + q.height / 2 - Y, f = x * dx + y * dy, s = Math.abs(x * dy) + Math.abs(y * dx); if (f < 6) continue; const d = f + s * 2.2; if (d < bd) { bd = d; best = b; } } if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: "nearest" }); } }
let was = 0, again = 0; const heard = new Set();
function pads(t) {
  requestAnimationFrame(pads); let b = 0; const l = gp(); for (const g of l) { const p = (i) => g.buttons[i] && g.buttons[i].pressed; if (p(0)) b |= 1; if (p(1)) b |= 2; if (p(12) || g.axes[1] < -0.6) b |= 4; if (p(13) || g.axes[1] > 0.6) b |= 8; if (p(14) || g.axes[0] < -0.6) b |= 16; if (p(15) || g.axes[0] > 0.6) b |= 32; if (p(8) && p(9)) b |= 64; }
  if (!!l.length !== wasPad) { wasPad = !!l.length; document.body.classList.toggle("pad", wasPad); if (wasPad) focusFirst(); }
  let n = b & ~was; if (b !== was) again = t + 380; else if (b & 60 && t > again) { n = b & 60; again = t + 110; } was = b; if (!n) return; if (n & 64) return menu(); if (!field()) return;
  if (n & 4) move(0, -1); else if (n & 8) move(0, 1); else if (n & 16) move(-1, 0); else if (n & 32) move(1, 0); else if (n & 1) { const a = document.activeElement; if (able().includes(a)) a.click(); else focusFirst(); } else if (n & 2 && sheets.length) sheets.at(-1).close();
}
addEventListener("keydown", (e) => { if (e.key === "Escape") { if (sheets.length) sheets.at(-1).close(); else if (now && now.g.online === "lockstep") menu(); } });
document.addEventListener("visibilitychange", () => { hold(); if (document.hidden && now && now.game && now.game.flush) now.game.flush(); }); addEventListener("contextmenu", (e) => e.preventDefault());
(async () => { A.name = (await disk.get("name")) || ""; GAMES = await (await fetch("games.json")).json(); home(); startAccount(); requestAnimationFrame(pads); window.joydrome = { play, quit, menu, online, get now() { return now; } }; })();
