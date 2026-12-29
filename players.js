"use strict";
/* Who is holding which controller. The first controller belongs to the account
   Joydrome is signed in to. Everyone else can be a guest, or sign in with an
   account of their own: their saves and progress come with them, on their own
   screen in split screen, in memory card slot 2 on one shared screen, or as the
   only save in use when they start a game by themselves. */

const ME = { kind: "me" }, GUEST = { kind: "guest" };
const holders = new Map();   // controller -> ME, GUEST or { kind: "acc", acc, P, Y, busy }
const guests_ = new Map();   // account key -> its player, for as long as Joydrome is open
let kept = [];               // accounts this computer remembers, in data/players.json
const padId = (i) => { const p = pads.get(i); return p ? i + "|" + p.id : ""; };
const holderOf = (i) => holders.get(padId(i)) || (firstPad() === i ? ME : GUEST);
const firstPad = () => pads.keys().next().value;
const personOf = (src) => (src === "keys" ? ME : /^pad\d/.test(src || "") ? holderOf(+src.slice(3)) : GUEST);
const nameFor = (p) => (p.kind === "acc" ? p.acc.name : p.kind === "me" ? (A ? A.name : "You") : "Guest");
const saveKey = (p) => (p.kind === "acc" ? p.acc.pk : "");
const lastPerson = () => (document.body.classList.contains("pad-nav") && pads.has(lastPad) ? holderOf(lastPad) : ME);
// Everyone around one console: whoever started it, then the other controllers.
const table = (first) => [first, ...[...pads.keys()].filter((i) => i !== playing.lead).map(holderOf)];
const seen_ = new Set();     // controllers that were already asked

async function startPlayers() {
  try { const d = await api("/api/doc/players"); kept = Array.isArray(d.list) ? d.list.filter((k) => k && k.pk && k.claim) : []; } catch { /* none yet */ }
  for (const k of kept) k.used ||= Date.now(); // from before profiles could lock
  sweep();
}
let keeping = Promise.resolve();
const keepPlayers = () => (keeping = keeping.then(guard(() => api("/api/doc/players", { list: kept }, "PUT")))); // one after the other

/* ---- profiles on this computer ----
   A profile that has not been used for a while is locked: what opens it is
   taken off this computer, and only the password brings it back. */
const NOBODY = "0".repeat(64);
let lastInput = Date.now();
for (const t of ["keydown", "pointerdown", "pointermove"]) addEventListener(t, () => { lastInput = Date.now(); }, { passive: true, capture: true });
const lockMs = () => (prefs.lockDays === "never" ? Infinity : Number(prefs.lockDays) * 86400000);
const stale = (used) => Date.now() - used >= lockMs();
const bare = (k) => ({ pk: k.pk, name: k.name, since: k.since, claim: k.claim, used: k.used });
const staleMain = () => { const k = kept.find((x) => x.main); return !!k && stale(k.used); };
const here__ = (pk) => (A && A.pk === pk) || [...holders].some(([id, p]) => p.kind === "acc" && p.acc.pk === pk && pads.has(+id.split("|")[0]));
function sweep() {
  let n = 0;
  kept = kept.map((k) => { if (k.sk && stale(k.used) && !here__(k.pk)) { n++; return Object.assign(bare(k), k.main ? { main: true } : {}); } return k; });
  if (n) keepPlayers();
}
function remember(acc) {
  const main = !!A && acc.pk === A.pk;
  kept = [Object.assign({ used: Date.now(), main }, acc, prefs.lockDays === "0" ? { sk: undefined } : {}), ...kept.filter((k) => k.pk !== acc.pk).map((k) => (main ? Object.assign(k, { main: false }) : k))];
  keepPlayers();
}
function forgetProfile(pk) { kept = kept.filter((k) => k.pk !== pk); keepPlayers(); for (const l of layers) l.render(); }
setInterval(() => {
  const playing_ = mode === "play" || Date.now() - lastInput < 600000;
  if (playing_) { let n = 0; for (const k of kept) if (here__(k.pk)) { k.used = Date.now(); n++; } if (n) keepPlayers(); }
  sweep();
  if (A && mode === "browse" && !S.running && prefs.lockDays !== "0" && staleMain()) lockMain();
}, 120000);
const LOCKS = [["0", "Every time"], ["1", "After a day"], ["3", "After 3 days"], ["7", "After a week"], ["30", "After a month"], ["never", "Never"]];
const lockField = () => field("Ask for the password again", "When a profile has not been used on this computer. Counts for everyone who signs in here.", choice("p-lockDays", LOCKS, prefs.lockDays, (v) => {
  setPref("lockDays", v);
  if (v === "0") kept = kept.map((k) => Object.assign(bare(k), { main: k.main }));
  else for (const acc of [A, ...[...guests_.values()].map((p) => p.acc)]) if (acc) { const k = kept.find((x) => x.pk === acc.pk); if (k) k.sk = acc.sk; }
  keepPlayers(); sweep();
}));
const profileRow = (k, pick) => h("li", {}, h("span", { class: "face" }, k.name[0].toUpperCase()), h("span", {}, h("strong", {}, k.name), h("small", {}, k.sk ? "Signed in on this computer" : "Locked. Needs the password")),
  h("div", { class: "row" }, pick && h("button", { class: "main", "data-key": "pf-go" + k.pk, onclick: pick }, k.sk ? "Use" : "Unlock"), h("button", { class: "quiet", "data-key": "pl-f" + k.pk, onclick: () => forgetProfile(k.pk) }, "Remove")));
// Works without internet too: the lock itself is kept on this computer.
async function reopen(k, pass) {
  try { const acc = await openAccount(k.name, pass); if (acc.pk === k.pk) return acc; } catch (e) { if (/password is not right/.test(e.message)) throw e; }
  const c = JSON.parse(k.claim.content);
  try { const sk = await unseal(await passKey(c.name, pass, unb64(c.salt)), c.lock); if (Keys.hex(Keys.schnorr.getPublicKey(sk)) === k.pk) return await make(c.name, sk, k.claim, k.since); } catch { /* wrong */ }
  throw new Error("That password is not right.");
}
function askPass(k, then, title, note, extra) {
  let pass = "", wait = false;
  const layer = openLayer((layer) => {
    const go = async () => {
      if (wait || !pass) return;
      wait = true; layer.render();
      try { const acc = await reopen(k, pass); pass = ""; layer.close(); return await then(acc); } catch (e) { toast(e.message, true); }
      wait = false; if (layers.includes(layer)) layer.render();
    };
    return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, title), h("p", { class: "note" }, note),
      field("Password", null, secretBox(h("input", { type: "password", "data-key": "pw-in", "data-first": true, value: pass, placeholder: "Password", "aria-label": `Password for ${k.name}`, autocomplete: "off", oninput: (e) => { pass = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") go(); } }))),
      h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-key": "pw-go", disabled: wait, onclick: go }, wait ? "One moment" : "Unlock"), extra ? null : h("button", { class: "quiet", "data-key": "pw-back", onclick: () => layer.close() }, "Back")),
      extra && extra(layer)));
  });
  return layer;
}
const whyLocked = () => (prefs.lockDays === "0" ? "Type the password to go on." : "This profile is locked. Type the password to go on.");
// Someone from this computer's list becomes the main account.
async function mainFrom(k) {
  const use = async (acc) => { dropPlayer(acc.pk); await become(acc); await afterSignIn(false); toast(`Welcome back, ${acc.name}`); for (const l of layers) l.render(); };
  if (k.sk) return use(await unlock(k)).catch((e) => toast(e.message, true));
  askPass(k, use, `Unlock ${k.name}`, whyLocked());
}
async function lockAway(a) { await api("/api/doc/account", Object.assign(bare(a), { locked: true }), "PUT"); const k = kept.find((x) => x.pk === a.pk); if (k) kept[kept.indexOf(k)] = Object.assign(bare(k), { main: true }); else kept.unshift(Object.assign(bare(a), { used: Date.now(), main: true })); keepPlayers(); }
async function lockMain() {
  if (!A || mode !== "browse") return;
  const a = A;
  try { await syncNow(true); } catch { /* later */ }
  if (A !== a) return;
  while (layers.length) layers.at(-1).close(true);
  stopFriends(); await lockAway(a); A = null; renderMe(); render(); showLock(a);
}
function showLock(a) {
  // Leaving without the password puts this profile's saves away first.
  const away = async (layer, then) => { layer.close(true); try { adopt(await api("/api/profile", { id: NOBODY })); await api("/api/doc/account", {}, "PUT"); P = Object.assign({ games: {}, got: {} }, await api("/api/doc/progress")); Y = Object.assign({ files: {}, last: 0, full: 0 }, await api("/api/doc/synced")); await loadNets(); await startExtras(); } catch (e) { toast(e.message, true); return showLock(a); } renderMe(); render(); then(); };
  askPass(a, async (acc) => { await become(acc); await afterSignIn(false); toast(`Welcome back, ${acc.name}. You are level ${myLevel().level}.`); }, `Welcome back, ${a.name}`, whyLocked(), (layer) => h("div", { class: "menu", style: "margin-top:18px" },
    kept.filter((k) => k.pk !== a.pk).map((k) => h("button", { "data-key": "lk-" + k.pk, onclick: () => away(layer, () => mainFrom(k)) }, `Switch to ${k.name}`)),
    h("button", { "data-key": "lk-other", onclick: () => away(layer, () => { acView = "in"; openSettings("account"); }) }, "Use another account"),
    h("button", { "data-key": "lk-none", onclick: () => away(layer, focusGame) }, "Play without an account"),
    h("button", { class: "quiet", "data-key": "lk-code", onclick: () => away(layer, () => { typedName = a.name; acView = "code"; loadCan().then(() => openSettings("account")); }) }, "Forgot password"))).locked = true;
}

/* ---- a controller joins while a game is running ---- */
let askedPause = false;
const askQueue = [];
function resumeAfter() {
  if (!askedPause || layers.length) return;
  const next = askQueue.shift();
  if (next !== undefined && pads.has(next) && mode === "play") return openWho(next);
  askedPause = false;
  if (mode === "play" && PD) { muteUntilReleased(); PD.setPaused(false); tellGuests({ t: "paused", on: false }); }
}
function joinMidGame(i) {
  if (askedPause) { askQueue.push(i); return; }
  if (layers.length || opening) return toast(`Controller ${padNo(i)} plays as a guest. Choose Players to sign in.`);
  askedPause = true; releaseAll();
  if (!PD.lan && !PD.mp) { PD.setPaused(true); tellGuests({ t: "paused", on: true }); } // a system link game goes on for the others
  openWho(i);
}
// Their time and achievements count from here on.
function joinsNow(p) {
  if (mode !== "play" || !playing || p.kind !== "acc" || playing.who.includes(p)) return;
  playing.who.push(p);
  const n = playerNote(p, playing.game); n.runs[timeKey()] = (n.runs[timeKey()] || 0) + 1;
  toast(PD && PD.web ? `${p.acc.name} is in. Their time counts from now.` : `${p.acc.name} is in. Their time counts from now, and their own saves come along in the next game they start.`);
}
function dropPlayer(pk) { // this account became the main one, or left
  guests_.delete(pk);
  for (const [k, p] of holders) if (p.kind === "acc" && p.acc.pk === pk) holders.delete(k);
  seatsChanged();
}

// Called when a controller appears that was not there before.
function greetPad(i) {
  const id = padId(i);
  if (holderOf(i).kind === "me" || seen_.has(id) || holders.has(id)) return;
  seen_.add(id);
  if (!prefs.askPlayers) return;
  if (mode === "browse" && !S.running && !layers.length && prefsLoaded) setTimeout(() => { if (pads.has(i) && !layers.length && mode === "browse") openWho(i); }, 250);
  else if (mode === "play" && PD && !PD.web) joinMidGame(i); // a browser game lets people in by itself
}

// A game in the window has somebody else at one of its controllers, so it fetches that player's own saves.
function seatsChanged() { setTimeout(() => { if (PD && PD.web && PD.game && PD.game.who) PD.game.who(); }, 0); }
// Someone wants to join a game in the window: first ask who they are, unless that is known. Goes on when the question is gone.
async function whoJoins(i) {
  if (!prefs.askPlayers || holders.has(padId(i)) || holderOf(i).kind === "me" || !pads.has(i) || layers.length || opening || askedPause) return;
  joinMidGame(i); while (askedPause || layers.length) await nap(60);
}
// Their saves are in step with their account. False when they never were on this computer and cannot be reached now.
async function savesHere(pk) { const p = guests_.get(pk); if (!p) return false; joinsNow(p); if (!p.read && !p.busy) bring(p); await p.busy; return !p.note || !!p.Y.last; }
function sit(i, person) {
  holders.set(padId(i), person); seatsChanged();
  renderPadChip(); for (const l of layers) l.render();
}
async function enter(i, acc, stay) {
  if (A && acc.pk === A.pk) { sit(i, ME); toast(`Controller ${padNo(i)} is ${A.name} too`); return; }
  const p = guests_.get(acc.pk) || { kind: "acc", acc, P: { games: {}, got: {} }, Y: { files: {}, last: 0, full: 0 }, busy: null };
  guests_.set(acc.pk, p);
  sit(i, p);
  if (stay) remember(acc);
  joinsNow(p);
  toast(`Welcome, ${acc.name}! Getting your saves`);
  await bring(p);
  toast(p.note ? `${acc.name} is signed in. ${p.note}` : `${acc.name}'s saves are ready`, !!p.note);
}
// Brings one player's progress and memory cards in step with their account.
function bring(p) {
  p.busy = (p.busy || Promise.resolve()).then(async () => {
    const q = "?as=" + p.acc.pk, still = () => { if (A && A.pk === p.acc.pk) throw new Error("signed in elsewhere"); };
    p.note = "";
    try {
      if (!p.read) { p.P = mergeProgress(p.P, Object.assign({ games: {}, got: {} }, await api("/api/doc/progress" + q))); Object.assign(p.Y, await api("/api/doc/synced" + q)); p.read = true; }
      const cloud = await getProgress(p.acc, !p.Y.last); still();
      if (cloud) p.P = mergeProgress(p.P, cloud);
      for (const l of layers) l.render();
      await api("/api/doc/progress" + q, p.P, "PUT");
      if (!cloud || !alike(cloud, p.P)) await putJSON(p.acc, "progress", clone(p.P));
      const n = await api("/api/doc/nets" + q), nets = await swapNets(p.acc, n, still);
      if (nets !== n) await api("/api/doc/nets" + q, nets, "PUT");
      await syncSaves(p.acc, p.Y, still);
      p.Y.last = Date.now(); await api("/api/doc/synced" + q, p.Y, "PUT");
    } catch (e) { p.note = "Their online saves could not be reached, so they use what is on this computer."; console.warn("player:", e.message); await api("/api/doc/progress" + q, p.P, "PUT").catch(() => {}); }
  });
  return p.busy;
}
const signedPlayers = (list) => [...new Set((list || []).filter((p) => p && p.kind === "acc"))];

/* ---- counting their time ---- */
function playerNote(p, g) {
  const n = (p.P.games[g.id] ??= { goals: [], done: 0 });
  n.time ??= {}; n.runs ??= {}; n.with ??= {}; n.title = g.title; n.system = g.system;
  return n;
}
// Kept apart from this account's own count on this computer, so both add up.
const timeKey = () => S.device + "+";
function countPlayers(g, seconds, start) {
  for (const p of signedPlayers(playing && playing.who)) { const n = playerNote(p, g); if (start) n.runs[timeKey()] = (n.runs[timeKey()] || 0) + 1; else n.time[timeKey()] = (n.time[timeKey()] || 0) + seconds; }
}

/* ---- the question ---- */
function openWho(i) {
  if (!pads.has(i)) return;
  openLayer((layer) => {
    if (!pads.has(i)) setTimeout(() => { if (layers.includes(layer)) layer.close(); }, 0); // unplugged, or only a copy of another one
    const now = holderOf(i), done = (fn) => () => { layer.close(); fn(); }, here_ = kept.filter((k) => !(A && k.pk === A.pk));
    const b = (key, text, note, fn, main) => h("button", { class: main ? "main" : "", "data-first": !!main, "data-key": key, onclick: fn }, h("strong", {}, text), note && h("small", {}, note));
    return h("div", { class: "panel small who" }, h("section", {}, h("h3", {}, `Controller ${padNo(i)}: who's playing?`),
      h("div", { class: "menu" },
        b("wh-guest", "Play as a guest", "Nothing to set up", done(() => { sit(i, GUEST); toast(`Controller ${padNo(i)} is a guest`); }), !here_.length || now.kind === "guest"),
        here_.map((k) => b("wh-" + k.pk, k.name, k.sk ? "Signed in on this computer" : "Locked. Needs the password", done(async () => (k.sk ? enter(i, await unlock(k), true) : askPass(k, (acc) => { enter(i, acc, true); }, `Unlock ${k.name}`, whyLocked()))))),
        b("wh-in", here_.length ? "Sign in with another account" : "Sign in", "Your saves and progress come with you", done(() => openSignIn(i, "in"))),
        b("wh-new", "Create an account", null, done(() => openSignIn(i, "up"))),
        b("wh-me", A ? `Also ${A.name}` : "Same person as controller 1", "Shares the main saves", done(() => sit(i, ME)))),
      h("label", { class: "field", style: "margin-top:14px" }, h("span", {}, "Ask when a controller connects"), prefCheck("askPlayers"))));
  });
}
let whoName = "", whoPass = "", whoStay = true;
function openSignIn(i, way) {
  whoPass = "";
  let wait = false;
  openLayer((layer) => {
    const input = (key, type, label_, value, set) => (type === "password" ? secretBox : (x) => x)(h("input", { type, "data-key": key, "data-first": key === "wi-name", value, placeholder: label_, "aria-label": label_, autocomplete: "off", spellcheck: "false", oninput: (e) => set(e.target.value), onkeydown: (e) => { if (e.key === "Enter") go(); } }));
    const go = async () => {
      if (wait) return;
      if (!whoName.trim() || !whoPass) return toast("Fill in both boxes first", true);
      wait = true; layer.render();
      try {
        const acc = way === "up" ? await createAccount(whoName, whoPass) : await openAccount(whoName, whoPass), stay = whoStay;
        whoName = whoPass = ""; whoStay = true; layer.close();
        enter(i, acc, stay);
        if (way === "up") showRecovery(acc);
        return;
      } catch (e) { toast(e.message, true); }
      wait = false; if (layers.includes(layer)) layer.render();
    };
    return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, way === "up" ? "Create an account" : "Sign in"), h("p", { class: "note" }, `For controller ${padNo(i)}. The main account stays signed in.`),
      field("Username", null, input("wi-name", "text", "Username", whoName, (v) => { whoName = v; })),
      field("Password", way === "up" ? "At least 10 characters" : null, input("wi-pass", "password", "Password", whoPass, (v) => { whoPass = v; })),
      field("Keep my profile on this computer", "Pick your name next time. It asks for the password again after a while.", h("input", { type: "checkbox", "data-key": "wi-stay", checked: whoStay, onchange: (e) => { whoStay = e.target.checked; } })),
      h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-key": "wi-go", disabled: wait, onclick: go }, wait ? "One moment" : way === "up" ? "Create account" : "Sign in"),
        h("button", { class: "quiet", "data-key": "wi-back", onclick: () => { layer.close(); if (mode === "browse" || askedPause) openWho(i); } }, "Back"))));
  });
}
function showRecovery(acc) {
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, `${acc.name}'s recovery code`),
    h("p", { class: "note" }, "Take a photo of this. It is the way back in if the password is forgotten."), h("p", { class: "code" }, recoveryCode(acc)),
    h("button", { class: "main", "data-first": true, "data-key": "rc-ok", onclick: () => layer.close() }, "I saved it"))));
}

/* ---- everyone at a glance ---- */
function playersPanel() {
  const list = [...pads.keys()];
  return [h("h3", {}, "Players"), h("p", { class: "note" }, list.length ? "Everyone can use a controller as a guest, or sign in so their own saves are used." : "Connect a controller and press any button on it."),
    h("ul", { class: "people" }, list.map((i, n) => { const p = holderOf(i); return h("li", { style: `--p:${PLAYER_COLORS[n % 4]}` }, h("span", { class: "face on seat-face" }, "P" + (n + 1)),
      h("span", {}, h("strong", {}, nameFor(p)), h("small", {}, padName(pads.get(i).id) + (p.kind === "acc" ? `, level ${levelOf(p.P)}` : p.kind === "me" ? ", main account" : ""))),
      h("div", { class: "row" }, h("button", { "data-key": "pl-who" + i, onclick: () => openWho(i) }, "Change"),
        p.kind === "acc" && h("button", { class: "quiet", "data-key": "pl-out" + i, onclick: async () => { if (PD && PD.web) await PD.flushSaves(); sit(i, GUEST); await bring(p); dropPlayer(p.acc.pk); toast(`${p.acc.name} signed out. Their saves are stored.`); } }, "Sign out"))); })),
    extraPads().map((r) => h("p", { class: "note" }, r.copyOf !== null ? `Not counted: ${padName(r.id)}. It only repeats one of the controllers above.` : `Not counted yet: ${padName(r.id)}. Press any button on it to add it.`)),
    kept.some((k) => !A || k.pk !== A.pk) ? [h("h4", {}, "Profiles on this computer"), h("ul", { class: "people" }, kept.filter((k) => !A || k.pk !== A.pk).map((k) => profileRow(k)))] : null,
    !WEB && h("div", { class: "row", style: "margin:12px 0" }, h("button", { "data-key": "pl-phone", onclick: openPhone }, "Use a phone as a controller")),
    lockField(),
    field("Ask who is playing when a controller connects", null, prefCheck("askPlayers"))].flat(2).filter(Boolean);
}
const levelOf = (Q) => levelFrom(Object.values(Q.games || {}).reduce((n, g) => n + total(g.time) / 60, 0) + Object.keys(Q.got || {}).length * 40, 100).level;
function openPlayers() { openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, playersPanel(), h("button", { class: "main", "data-first": true, "data-key": "pl-ok", style: "margin-top:16px", onclick: () => layer.close() }, "Done")))); }
