"use strict";
/* Friends: found by username, seen online, and playing together.

   A friend is remembered by their account key, not only by name, so nobody
   can take over a name and pass for them. Requests wait on the storage relays
   until the other person opens Joydrome. For playing, a small public service
   (PeerJS) introduces two computers and then they talk directly over an
   encrypted connection.

   Playing together sends the host's picture and sound to the friend and the
   friend's button presses back. The friend does not need the game. */

let F = { friends: {} }; // saved as data/social.json; key -> { name, status, at }
let me = null;            // { pk, name, sign }
let peer = null, netState = "off", netSince = 0, slot = 1, beat = 0;
const live_ = new Map();  // key -> { conn, info, seen }
const guests = new Map(); // code -> { role, call, joined }
let invitesFrom = new Map(); // code -> { title, system, role }
let visiting = null;      // { code, role, title, system } while in a friend's game

const PREFIX = "playdeck4-", SLOTS = 3; // one slot for each computer signed in at once
const saveFriends = guard(() => api("/api/doc/social", F, "PUT"));
const friends = () => Object.entries(F.friends).filter(([, f]) => ["friend", "sent", "incoming"].includes(f.status)).map(([code, f]) => Object.assign({ code, live: live_.get(code) }, f));
const friendCount = () => friends().filter((f) => f.status === "friend").length;
const isFriend = (code) => F.friends[code] && F.friends[code].status === "friend";
const nameOf = (code) => (F.friends[code] && F.friends[code].name) || "Someone";
const clean = (t) => String(t ?? "").replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim();
const setFriend = (code, name, status) => { F.friends[code] = Object.assign({ name, status, at: Date.now() }, status === "friend" && F.friends[code] && F.friends[code].net ? { net: F.friends[code].net } : {}); saveFriends(); };

async function startFriends() {
  try { F = Object.assign({ friends: {} }, await api("/api/doc/social")); if (F.key) F = { friends: {} }; } catch (e) { toast(e.message, true); }
  if (!A) return;
  const sk = Keys.unhex(A.sk);
  me = { pk: A.pk, name: A.name, sign: (t) => Keys.hex(Keys.schnorr.sign(sha(t), sk)) };
  watchFriends();
  if (prefs.online) goOnline();
  render();
}
function stopFriends() { if (visiting) stopVisiting(""); goOffline(); watchNotes(() => {}); me = null; F = { friends: {} }; }
setInterval(() => heartbeat(), 10000);
// Requests, answers and goodbyes that arrive through the relays.
function watchFriends() {
  openRelays();
  watchNotes((n) => {
    const f = F.friends[n.from];
    if (n.from === A.pk || (f && n.at <= f.at) || nameProblem(n.name)) return;
    if (n.type === "request") {
      if (f && f.status === "blocked") return;
      if (f && (f.status === "sent" || f.status === "friend")) return befriend(n.from, n.name, false, f.status === "friend");
      if (friends().filter((x) => x.status === "incoming").length >= 50) return;
      setFriend(n.from, n.name, "incoming"); notify("ask-" + n.from, n.from, `${n.name} wants to be friends`, "", () => openFriend(n.from), "Answer"); render(); cardOf(n.from).then((c) => { if (c) render(); }, () => {});
    } else if (n.type === "accept" && f && f.status === "sent") befriend(n.from, n.name, true);
    else if (n.type === "remove" && f && f.status !== "blocked") { setFriend(n.from, f.name, "gone"); const l = live_.get(n.from); if (l) l.conn.close(); left(n.from); }
  });
}

/* ---------- connection ---------- */
function goOnline() {
  if (peer || !me) return;
  netState = "connecting"; netSince = Date.now();
  const opt = { debug: 0 }, m = /^([^:]+)(?::(\d+))?$/.exec(prefs.peerServer || "");
  if (m) { opt.host = m[1]; opt.secure = !/^(127\.0\.0\.1|localhost)$/.test(m[1]); opt.port = +m[2] || (opt.secure ? 443 : 80); opt.path = "/"; }
  const p = peer = new Peer(`${PREFIX}${me.pk}-${slot}`, opt);
  p.on("open", () => { netState = "online"; dialAll(); render(); });
  p.on("connection", (c) => (c.label === "lan" ? lanGreet(c) : c.label === "crew" ? crew.greet(c) : greet(c)));
  p.on("call", (c) => (c.metadata && c.metadata.crew ? crew.answer(c) : c.metadata && c.metadata.voice ? voice.answer(c) : answerCall(c)));
  p.on("disconnected", () => { if (peer !== p) return; netState = "connecting"; setTimeout(() => { if (peer === p && p.disconnected && !p.destroyed) p.reconnect(); }, 4000); render(); });
  p.on("error", (e) => {
    if (e.type === "peer-unavailable") return; // that friend is offline
    console.warn("friends:", e.type, e.message);
    if (["network", "server-error", "socket-error", "socket-closed", "unavailable-id", "invalid-id", "browser-incompatible"].includes(e.type)) retry(p, e.type);
  });
}
function retry(p, why) {
  if (peer !== p) return;
  netState = "connecting";
  const since = netSince, full = why === "unavailable-id";
  if (full) slot = (slot % SLOTS) + 1; // another of your computers is using this one
  peer = null; p.destroy(); live_.clear(); render();
  setTimeout(() => { if (prefs.online && !peer && me) { goOnline(); netSince = since; } }, full && slot > 1 ? 200 : 10000);
}
function goOffline() {
  closeRoom();
  endSharing();
  for (const l of live_.values()) { send(l.conn, { t: "bye" }); }
  const p = peer;
  peer = null; netState = "off"; live_.clear(); invitesFrom.clear();
  if (p) setTimeout(() => p.destroy(), 200);
  render();
}
const inSlot = (code, n) => `${PREFIX}${code}-${n}`;
function dial(code, n = 1) {
  if (!peer || netState !== "online" || live_.has(code) || (code === me.pk && n === slot)) return;
  const c = peer.connect(inSlot(code, n), { reliable: true, serialization: "json" });
  if (c) greet(c);
}
// Most people use one computer, so the other slots are only tried now and then.
function dialAll() {
  const all = beat++ % 6 === 0 ? [1, 2, 3] : [1];
  for (const f of friends()) if (f.status === "friend") for (const n of all) dial(f.code, n);
  for (const n of all) dial(me.pk, n);
}

const send = (conn, msg) => { if (conn && conn.open) try { conn.send(msg); } catch (e) { console.warn(e); } };
const tell = (code, msg) => { const l = live_.get(code); if (l) send(l.conn, msg); };
const nonce = () => b64(random(24));
const proof = (n, to, from) => `playdeck4|${n}|${to}|${from}`;

// Both sides prove who they are before any other message is accepted.
function greet(conn) {
  const m = /^playdeck4-([0-9a-f]{64})-(\d)$/.exec(conn.peer), code = m && m[1], mine = nonce();
  if (!code || (code !== me.pk && !isFriend(code))) { conn.close(); return; }
  let ok = false;
  const hello = () => send(conn, { t: "hello", nonce: mine });
  if (conn.open) hello(); else conn.on("open", hello);
  const timer = setTimeout(() => { if (!ok) conn.close(); }, 20000);
  conn.on("data", (d) => {
    if (!me || !d || typeof d !== "object" || typeof d.t !== "string") return;
    if (ok) { const l = live_.get(code); if (l) l.seen = Date.now(); return receive(code, conn, d); }
    try {
      if (d.t === "hello") send(conn, { t: "auth", sig: me.sign(proof(clean(d.nonce), code, me.pk)) });
      else if (d.t === "auth") {
        if (!Keys.schnorr.verify(Keys.unhex(d.sig), sha(proof(mine, me.pk, code)), Keys.unhex(code))) throw new Error("bad proof");
        ok = true; clearTimeout(timer);
        arrived(code, conn);
      }
    } catch (e) { console.warn("friends: refused", e.message); conn.close(); }
  });
  conn.on("close", () => { clearTimeout(timer); const l = live_.get(code); if (l && l.conn === conn) left(code); });
  conn.on("error", () => {});
}
function arrived(code, conn) {
  const f = F.friends[code], was = live_.get(code);
  live_.set(code, { conn, info: was ? was.info : null, seen: Date.now() });
  if (code === me.pk) { offerStates(conn); return; }
  if (f && f.status === "friend") { send(conn, myStatus()); if (!was) { toast(nameOf(code) + " is online"); } sharePic(code); }
  render();
}
function left(code) {
  voice.lost(code); dropGifts(code);
  live_.delete(code); invitesFrom.delete(code); lanFrom.delete(code);
  if (guests.has(code)) dropGuest(code, true);
  if (visiting && visiting.code === code) stopVisiting(nameOf(code) + " went offline");
  render();
}
function heartbeat() {
  if (!peer || !me) return;
  for (const [code, l] of live_) {
    if (Date.now() - l.seen > 75000) { l.conn.close(); left(code); } else send(l.conn, { t: "ping" });
  }
  dialAll();
}

function myStatus() {
  const g = mode === "play" || mode === "loading" ? playing && playing.game : S.running ? gameById(S.running) : null;
  return { t: "status", name: A.name, level: myLevel().level, game: prefs.shareGame && g ? g.title : "", system: prefs.shareGame && g ? g.system : "", joinable: !!(prefs.shareGame && g && mode === "play"), visiting: !!visiting, net: myNames(), crew: crew.on ? { id: crew.on.id, n: crew.size(), open: crew.on.open && crew.size() < CREW } : null };
}
function shareStatus() { for (const f of friends()) if (f.status === "friend") tell(f.code, myStatus()); }

function receive(code, conn, m) {
  const f = F.friends[code];
  if (m.t === "bye") { conn.close(); if (live_.get(code)?.conn === conn) left(code); return; }
  if (code === me.pk) return fromMyself(conn, m);
  if (!f || f.status !== "friend") return; // everything below is for friends only
  const l = live_.get(code);
  if (m.t === "status") {
    l.info = { phone: !!m.phone, level: Number(m.level) || 1, game: clean(m.game), system: CONSOLES[m.system] ? m.system : "", joinable: !!m.joinable, visiting: !!m.visiting, crew: m.crew && /^[0-9a-f]{32}$/.test(m.crew.id) ? { id: m.crew.id, n: Math.min(CREW, +m.crew.n || 1), open: !!m.crew.open } : null };
    const net = readNames(m.net);
    if (net && !alike(net, f.net || null)) { f.net = net; saveFriends(); repaintNets(); }
    if (!l.caught) { l.caught = true; catchUp(code); }
    render();
  } else if (m.t === "invite") {
    invitesFrom.set(code, { title: clean(m.title), system: CONSOLES[m.system] ? m.system : "ps1", role: ROLES[m.role] ? m.role : "watch", seat: +m.seat || 0, room: /^[A-Z0-9]{4,8}$/.test(m.room) ? m.room : "", made: clean(m.made) });
    render();
    notify("play-" + code, code, `${nameOf(code)} invited you to play`, `${clean(m.title)} on ${SYS[invitesFrom.get(code).system]}`, () => { if (mode === "browse") openInvite(code); else leaveFor(code); }, "Join");
    if (mode === "browse" && !S.running && !layers.length) openInvite(code);
  } else if (/^lan/.test(m.t)) lanMessage(code, m);
  else if (MORE[m.t]) MORE[m.t](code, m);
  else if (m.t === "uninvite") { invitesFrom.delete(code); unnotify("play-" + code); render(); }
  else if (m.t === "ask") { asked.add(code); if (mode === "play") notify("in-" + code, code, `${nameOf(code)} wants to join your game`, "", () => openPause(), "Open the menu"); }
  else if (m.t === "join") letIn(code);
  else if (m.t === "pad") { const g = guests.get(code); if (g && g.joined) friendInput(code, g, m.s); }
  else if (m.t === "leave") { if (guests.has(code)) dropGuest(code, true); }
  else if (m.t === "busy") toast(`${nameOf(code)} is not sharing that game any more`, true);
  else if (visiting && visiting.code === code) {
    if (m.t === "end") stopVisiting(`${nameOf(code)} stopped sharing`);
    if (m.t === "role" && ROLES[m.role]) { visiting.role = m.role; toast(ROLES[m.role][1]); }
    if (m.t === "paused") { const n = $("#remoteNote"); n.hidden = !m.on; n.textContent = nameOf(code) + " paused the game"; }
  }
}
const asked = new Set();

// Shown at once, and taken back if it could not be sent.
function askFriend(code, name) {
  setFriend(code, name, "sent"); syncSoon(); toast(`Request sent to ${name}`);
  sendNote(code, "request").catch((e) => { const f = F.friends[code]; if (f && f.status === "sent") { setFriend(code, name, "gone"); render(); for (const l of layers) l.render(); } toast(`The request to ${name} could not be sent. ${e.message}`, true); });
}
function befriend(code, name, quiet, was) {
  setFriend(code, name, "friend");
  if (!quiet) sendNote(code, "accept").catch((e) => toast(e.message, true));
  unnotify("ask-" + code); if (!was) notify("pal-" + code, code, `You and ${name} are friends now`, "", () => openFriend(code));
  beat = 0; dialAll(); checkWins(); render(); syncSoon();
}
function unfriend(code, block) {
  const was = F.friends[code];
  setFriend(code, was.name, block ? "blocked" : "gone");
  if (!block) sendNote(code, "remove").catch(() => {});
  const l = live_.get(code);
  if (l) { send(l.conn, { t: "bye" }); setTimeout(() => l.conn.close(), 300); }
  left(code); syncSoon();
}

/* ---------- your other computer ---------- */
// Save states are swapped directly, because they are too big to store online.
const incoming = new Map();
const bigSaves = async () => Object.fromEntries(Object.entries(await api("/api/saves")).filter(([k, f]) => k.startsWith("states/") || !small(k, f)));
// Long lists go in pieces: one message holds about 16 KB.
function sendList(conn, t, list) { for (let i = 0; i < list.length; i += 40) send(conn, { t, files: list.slice(i, i + 40) }); }
async function offerStates(conn) { if (mode === "browse") try { sendList(conn, "have", Object.entries(await bigSaves())); } catch { /* next time */ } }
async function fromMyself(conn, m) {
  if (m.t === "have" && Array.isArray(m.files)) {
    const mine = await bigSaves(), want = [];
    for (const [k, f] of m.files) if (/^(states|saves)\//.test(k) && f && (!mine[k] || (mine[k].hash !== f.hash && f.time > mine[k].time))) want.push(k);
    sendList(conn, "want", want);
  } else if (m.t === "want" && Array.isArray(m.files)) {
    for (const k of m.files) {
      const r = await fetch("/api/save?path=" + encodeURIComponent(k));
      if (!r.ok || !conn.open) continue;
      const raw = new Uint8Array(await r.arrayBuffer()), z = await pack(raw), n = Math.ceil(z.length / 9000), all = await bigSaves();
      for (let i = 0; i < n && conn.open; i++) {
        while (conn.dataChannel && conn.dataChannel.bufferedAmount > 2e6) await nap(30);
        send(conn, { t: "file", path: k, i, n, hash: print(raw), time: (all[k] || { time: Date.now() }).time, data: b64(z.subarray(i * 9000, (i + 1) * 9000)) });
      }
    }
    send(conn, { t: "sent" });
  } else if (m.t === "file") {
    if (!(m.n > 0 && m.n < 1e5 && m.i >= 0 && m.i < m.n) || !/^(states|saves)\//.test(m.path)) return;
    const id = m.path + m.hash, f = incoming.get(id) || { parts: [], got: 0 };
    incoming.set(id, f);
    if (f.parts[m.i]) return; // the same file on its way twice
    f.parts[m.i] = unb64(m.data);
    if (++f.got !== m.n) return;
    try { await putSave(m.path, await unpack(join(...f.parts)), m.hash, m.time, true); gotStates++; f.parts = Array(m.n).fill(1); } catch (e) { console.warn("states:", e.message); }
  } else if (m.t === "sent" && gotStates) {
    toast(gotStates === 1 ? "A save state came in from your other computer" : `${gotStates} save states came in from your other computer`); gotStates = 0;
    if (mode === "browse") { adopt(await api("/api/state")); render(); }
  }
}
let gotStates = 0;

/* ---------- hosting: a friend joins your game ---------- */
const ROLES = {
  seat: ["Plays", "You have your own controls"],
  control: ["Shares your controls", "You can control the game too"],
  watch: ["Watches", "You are watching"],
};
const guestCount = () => [...guests.values()].filter((g) => g.joined && g.role !== "watch").length;
// Which player spots a friend can take in the game that is running.
function openSeats() {
  if (!playing) return [];
  const s = playing.split;
  if (s) return Array.from({ length: s.players - 1 }, (_, i) => i + 2);
  const n = playing.game.made || CONSOLES[playing.game.system].big && playing.game.system !== "ps2" ? 4 : CONSOLES[playing.game.system].pads ? 2 : 1;
  return Array.from({ length: n - 1 }, (_, i) => i + 2);
}
const ownScreen = () => !!(playing && playing.split && playing.split.split === "own");

function invite(code, role, seat) {
  if (role === "seat" && playing && onlineKind(playing.game)) return inviteRoom(code); // they get the game itself, not a picture of it
  { const l = live_.get(code); if (l && l.info && l.info.phone) return toast(`${nameOf(code)} is in the iPhone app, which only has the Joydrome Originals`, true); }
  const g = guests.get(code) || { joined: false }, moved = g.seat !== seat || g.role !== role;
  g.role = role; g.seat = seat || 0; guests.set(code, g); asked.delete(code);
  if (g.joined) { feed("friend:" + code, null); tell(code, { t: "role", role, seat: g.seat }); if (moved && ownScreen()) letIn(code); }
  else { tell(code, { t: "invite", title: playing.game.title, system: playing.game.system, role, seat: g.seat }); toast(`Invited ${nameOf(code)}`); }
}
const inviteRoom = guard(async (code) => { const c = await openTheGame(false); tell(code, { t: "invite", title: playing.game.title, system: playing.game.system, role: "seat", seat: 2, room: c, made: playing.game.made.slug }); toast(`Invited ${nameOf(code)}`); });
const shared = new Map(); // screen -> its picture and sound, shared by everyone who sees it
async function letIn(code) {
  const g = guests.get(code);
  if (!g || mode !== "play" || !PD || !live_.has(code)) { tell(code, { t: "busy" }); return; }
  const n = ownScreen() && g.role === "seat" ? g.seat : 1;
  if (!shared.has(n)) shared.set(n, await PD.stream(n));
  if (g.call) { const old = g.call; g.call = null; old.close(); }
  const call = peer.call(live_.get(code).conn.peer, shared.get(n));
  g.call = call; g.joined = true;
  const pc = call.peerConnection;
  pc.addEventListener("connectionstatechange", async () => {
    if (pc.connectionState === "failed" && g.call === call) { dropGuest(code); toast(`The connection to ${nameOf(code)} failed`, true); }
    if (pc.connectionState !== "connected") return;
    for (const s of pc.getSenders()) if (s.track && s.track.kind === "video") {
      const p = s.getParameters();
      if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = 12e6; p.encodings[0].maxFramerate = 60; p.degradationPreference = "maintain-framerate";
      s.setParameters(p).catch(() => {});
    }
  });
  if (layers.length) tell(code, { t: "paused", on: true });
  toast(`${nameOf(code)} joined`);
  for (const l of layers) l.render();
}
function friendInput(code, g, state) {
  if (g.role === "watch" || !state || typeof state !== "object") return;
  const ok = {};
  for (const id in state) { const i = +id, v = Math.round(Number(state[id])); if (i >= 0 && i < 24 && v > 0) ok[i] = Math.min(i > 15 ? 32767 : 1, v); }
  if (stickIsDpad()) { for (const [a, b] of [[16, 7], [17, 6], [18, 5], [19, 4]]) if (ok[a] > 16000) ok[b] = 1; }
  feed("friend:" + code, g.role === "seat" ? g.seat - 1 : 0, ok);
}
function dropGuest(code, byThem) {
  const g = guests.get(code);
  if (!g) return;
  guests.delete(code); feed("friend:" + code, null);
  if (g.call) g.call.close();
  if (byThem) { if (g.joined) toast(`${nameOf(code)} left the game`); } else tell(code, { t: g.joined ? "end" : "uninvite" });
  for (const l of layers) l.render();
}
function endSharing() {
  for (const code of [...guests.keys()]) dropGuest(code);
  for (const s of shared.values()) for (const t of s.getTracks()) t.stop();
  shared.clear();
}
function tellGuests(m) { for (const [code, g] of guests) if (g.joined) tell(code, m); }

// The "Play with friends" part of the pause menu.
function sharePanel() {
  const own_ = playing && onlineKind(playing.game), out = own_ ? [h("h3", {}, "Play with friends"), h("p", { class: "note" }, "Everyone plays on their own device with the whole screen to themselves."), ...roomRow()] : [h("h3", {}, "Play with friends"), h("p", { class: "note" }, "Your friend sees and hears your game and plays with their own controller. They do not need the game, only Joydrome.")];
  if (!A || !prefs.online) return [...out, h("button", { class: "main", "data-key": "sp-on", onclick: () => openSettings(A ? "online" : "account") }, A ? "Go online" : "Create an account first")];
  const list = friends().filter((f) => f.status === "friend" && f.live);
  if (!list.length) return [...out, h("p", {}, friendCount() ? "None of your friends are online right now." : "Add a friend first, from Friends on the home menu.")];
  const seats = openSeats(), roles = [...seats.map((n) => ["seat" + n, "Player " + n + (ownScreen() ? ", own screen" : "")]), ["control", "Share my controls"], ["watch", "Only watch"]];
  if (!seats.length) out.push(h("p", { class: "note" }, "Started for one player, so a friend can share your controls. To give everyone their own screen, quit and choose Split screen in the game menu."));
  const send_ = (code, v) => { const n = /^seat(\d)$/.exec(v); invite(code, n ? "seat" : v, n ? +n[1] : 0); for (const l of layers) l.render(); };
  return [...out, h("ul", { class: "people" }, list.map((f) => {
    const g = guests.get(f.code), used = new Set([...guests].filter(([c, x]) => c !== f.code && x.role === "seat").map(([, x]) => "seat" + x.seat));
    const role = g ? (g.role === "seat" ? "seat" + g.seat : g.role) : (roles.find(([r]) => !used.has(r)) || roles[0])[0];
    const sel = choice("role-" + f.code, roles, role, (v) => { if (g) send_(f.code, v); });
    return h("li", {}, h("span", {}, h("strong", {}, f.name), h("small", {}, g ? (g.joined ? "Playing with you" : "Invited, waiting for them") : asked.has(f.code) ? "Wants to join" : "Online")),
      h("div", { class: "row" }, h("button", { "data-key": "sp-say-" + f.code, onclick: () => openChat(f.code) }, unread(f.code) ? "Messages (" + unread(f.code) + ")" : "Messages"), !(f.live && f.live.info && f.live.info.phone) && h("button", { "data-key": "sp-talk-" + f.code, onclick: () => voice.toggle(f.code) }, voice.label(f.code)), sel, g
        ? h("button", { "data-key": "kick-" + f.code, onclick: () => dropGuest(f.code) }, g.joined ? "End" : "Cancel")
        : h("button", { class: "main", "data-key": "inv-" + f.code, onclick: () => send_(f.code, sel.value) }, "Invite")));
  }))];
}

/* ---------- visiting: you join a friend's game ---------- */
function openInvite(code) {
  const i = invitesFrom.get(code);
  if (!i) return;
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {},
    h("h3", {}, `${nameOf(code)} invited you to play`), h("p", { class: "note" }, `${i.title} on ${SYS[i.system]}. ${ROLES[i.role][1]}.`),
    h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "jn", onclick: () => { layer.close(); visit(code); } }, "Join"),
      h("button", { "data-key": "jn-no", onclick: () => layer.close() }, "Not now")))));
}
// Joining from the middle of another game: that one is saved first.
const leaveFor = guard(async (code) => { if (!invitesFrom.has(code)) return toast("That invitation is over", true); if (mode === "play") { if (playing.special) await stopSpecial(); else await quit(); } if (mode === "guest") stopVisiting(""); await nap(200); visit(code); });
function visit(code) {
  const i = invitesFrom.get(code);
  if (!i || mode !== "browse" || S.running) return;
  if (i.room) { const g = S.games.find((x) => x.made && x.made.slug === i.made); invitesFrom.delete(code); unnotify("play-" + code); if (!g) return toast("Update Joydrome first, so you have this game too", true); return playWeb(g, { code: i.room }); }
  visiting = { code, ...i };
  mode = "guest"; if (HAND) sideways();
  $("#loadTitle").textContent = i.title;
  PlayerHost.progress(`Connecting to ${nameOf(code)}`, 0);
  $("#loading").hidden = false; $("#stage").hidden = false; $("#frame").hidden = true; $("#browse").inert = true;
  if (document.activeElement) document.activeElement.blur();
  tell(code, { t: "join" });
  visiting.timer = setTimeout(() => stopVisiting(`Could not connect to ${nameOf(code)}. One of your networks may be blocking direct connections.`, true), 30000);
}
function answerCall(call) {
  const code = call.peer.slice(PREFIX.length, PREFIX.length + 64);
  if (!visiting || visiting.code !== code || !live_.has(code)) { call.close(); return; } // only the host we asked to join
  visiting.call = call;
  call.answer();
  call.on("stream", (stream) => {
    if (!visiting || visiting.call !== call) return;
    const v = $("#remote");
    if (v.srcObject === stream) return;
    v.srcObject = stream; v.volume = prefs.volume; v.hidden = false; v.style.objectFit = { fill: "fill", zoom: "cover" }[fitFor(visiting.system)] || "contain";
    // Show frames as they arrive instead of buffering for smoothness.
    for (const r of call.peerConnection.getReceivers()) if ("jitterBufferTarget" in r) r.jitterBufferTarget = 0;
    v.play().catch(() => {});
    v.onplaying = () => {
      if (!visiting) return;
      clearTimeout(visiting.timer); $("#loading").hidden = true; document.body.classList.add("gaming"); muteUntilReleased();
      toast(`${ROLES[visiting.role][1]}. ` + menuWay());
    };
  });
  call.on("close", () => { if (visiting && visiting.call === call) stopVisiting("The game ended"); });
}
const guestState = new Map();
let guestSent = {};
function sendGuestPad(src, state) {
  guestState.set(src, state);
  const now = {};
  for (const s of guestState.values()) for (const id in s) now[id] = Math.max(now[id] || 0, s[id]);
  if (!visiting || visiting.role === "watch" || same(now, guestSent)) return;
  guestSent = now;
  tell(visiting.code, { t: "pad", s: now });
}
function openGuestMenu() {
  if (layers.length || !visiting) return;
  guestState.clear(); sendGuestPad("menu", {}); keysDown.clear();
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, visiting ? visiting.title : ""), h("p", { class: "note" }, visiting ? `Hosted by ${nameOf(visiting.code)}. ${ROLES[visiting.role][1]}. The game keeps going.` : ""),
    h("div", { class: "menu" },
      h("button", { class: "main", "data-first": true, "data-key": "g-back", onclick: () => layer.close() }, "Back to the game"),
      visiting && h("button", { "data-key": "g-say", onclick: () => openSay(visiting.code) }, "Quick message"),
      visiting && h("button", { "data-key": "g-talk", onclick: () => voice.toggle(visiting.code) }, voice.label(visiting.code)),
      glass.on && h("button", { "data-key": "g-glass", onclick: () => { layer.close(); setTimeout(() => glassEdit(glassSys()), 60); } }, "Move the buttons"),
      h("button", { "data-key": "g-full", onclick: toggleFullscreen }, "Fullscreen"),
      field("Volume", null, h("input", { type: "range", min: 0, max: 1, step: 0.05, value: prefs.volume, "data-key": "g-vol", oninput: (e) => { $("#remote").volume = prefs.volume = +e.target.value; savePrefs(); } })),
      h("button", { "data-key": "g-leave", onclick: () => stopVisiting("") }, "Leave the game")))), muteUntilReleased);
}
function stopVisiting(msg, bad) {
  if (!visiting) return;
  const v = visiting;
  visiting = null; clearTimeout(v.timer); invitesFrom.delete(v.code); guestState.clear(); guestSent = {};
  tell(v.code, { t: "leave" });
  if (v.call) v.call.close();
  $("#remote").srcObject = null; $("#remote").hidden = true; $("#remoteNote").hidden = true; $("#frame").hidden = false;
  if (msg) toast(msg, bad);
  leave();
}

/* ---------- the Friends menu ---------- */
const NET = { off: "Offline", connecting: "Connecting", online: "Online" };
function friendItems() {
  if (!A) return [...socialItems(), { key: "f-on", title: "Create your account", sub: "Pick a username and add friends by theirs", pic: () => svg(ICON.friends), run: () => { acView = "up"; openSettings("account"); },
    info: () => [h("h2", {}, "Play with friends"), h("p", {}, "Pick a username and a password, right here in Joydrome. Then add friends by their usernames, see who is online and invite them into your games."), h("p", {}, "Send them a copy of Joydrome from Settings > Friends and privacy.")] }];
  const rank = (f) => (f.status === "incoming" ? 0 : f.live ? 1 : 2);
  const out = friends().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).map((f) => {
    const i = f.live && f.live.info, inv = invitesFrom.get(f.code) || lanFrom.get(f.code);
    const sub = f.status === "incoming" ? "Wants to be friends" : f.status === "sent" ? "Waiting for them to accept" : inv ? `Invited you to ${inv.title}` : !f.live ? "Offline"
      : unread(f.code) ? `${unread(f.code)} new ${unread(f.code) === 1 ? "message" : "messages"}` : i && i.game ? `Playing ${i.game}${i.crew ? ", in a party" : ""}` : i && i.crew ? `In a party of ${i.crew.n}` : i && i.visiting ? "In a friend's game" : "Online";
    return { key: "f-" + f.code, title: f.name, sub, pic: () => face(f.code, f.name, f.live && f.status === "friend"), run: () => openFriend(f.code),
      info: () => [face(f.code, f.name, f.live && f.status === "friend", "big"), h("h2", {}, f.name), h("p", {}, sub + (i && i.game && i.system ? ` on ${SYS[i.system]}` : "") + "."), i && h("p", {}, i.phone ? "In the iPhone and iPad app. Messages wait until they open Joydrome on another device" : `Level ${i.level}`), f.status === "friend" && nameTags(f.net),
        h("button", { class: "main", tabindex: "-1", onclick: () => openFriend(f.code) }, f.status === "incoming" ? "Answer" : inv ? "Join" : "Options")].filter(Boolean) };
  });
  out.push(...socialItems());
  out.push({ key: "f-add", title: "Add a friend", sub: "By their username", pic: () => svg(ICON.add), run: openAddFriend,
    info: () => [h("h2", {}, `You are ${NET[netState].toLowerCase()}`), h("p", {}, "Friends add you as"), h("p", { class: "code" }, A.name), h("p", {}, "Type a friend's username to send them a request. It reaches them even if they are offline right now.")] });
  return out;
}

function openAddFriend() {
  let wait = false, found = null, looked = "";
  openLayer((layer) => {
    const go = async () => {
      const name = typedFriend.trim(); if (wait || !name) return;
      wait = true; layer.render();
      try { found = await searchPeople(name); looked = name; } catch (e) { toast(e.message, true); found = null; }
      wait = false; if (layers.includes(layer)) layer.render();
    };
    const add = (p) => () => {
      const f = F.friends[p.pk]; if (f && f.status === "friend") return;
      if (f && f.status === "incoming") befriend(p.pk, p.name); else askFriend(p.pk, p.name);
      typedFriend = ""; render(); layer.render();
    };
    const says = (p) => [p.level && `Level ${p.level}`, p.psn && `PlayStation: ${p.psn}`, p.xbl && `Xbox: ${p.xbl}`].filter(Boolean).join(", ");
    return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Add a friend"), h("p", { class: "note" }, `Type their Joydrome username, PlayStation name or gamertag. They can add you as ${A.name}.`),
      h("div", { class: "entry" }, h("input", { type: "text", "data-key": "fcode", "data-first": true, placeholder: "A name", spellcheck: "false", "aria-label": "Their name", value: typedFriend, oninput: (e) => { typedFriend = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") go(); } }), h("button", { class: "main", "data-key": "fadd", disabled: wait, onclick: go }, wait ? "Looking" : "Search")),
      found && (found.length ? h("ul", { class: "people", style: "margin-top:18px" }, found.map((p) => { const f = F.friends[p.pk] || {}, st = f.status; return h("li", { "data-key": "fp-" + p.pk }, face(p.pk, p.name, false, "big"), h("span", {}, h("strong", {}, p.name), h("small", {}, says(p) || (p.exact === false ? "The closest name to what you typed" : "Joydrome player"))),
        st === "friend" ? h("small", {}, "Your friend") : st === "sent" ? h("small", {}, "Request sent") : h("button", { class: "main", "data-key": "fa-" + p.pk, onclick: add(p) }, st === "incoming" ? "Accept" : "Add friend")); })) : h("p", { style: "margin-top:18px" }, `Nobody found for \u201c${looked}\u201d. PlayStation names and gamertags only work for people who let themselves be found.`)),
      found && found.some((p) => p.psn || p.xbl) && h("p", { class: "note" }, "PlayStation and Xbox names are what each player wrote or linked. If you are not sure it is them, ask."),
      h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "quiet", "data-key": "fback", onclick: () => layer.close() }, "Back"))));
  });
}
let typedFriend = "";
function openFriend(code) {
  let sure = false;
  openLayer((layer) => {
    const f = F.friends[code];
    if (!f || f.status === "gone" || f.status === "blocked") return h("div", { class: "panel small" }, h("section", {}, h("p", { class: "note" }, "This person is no longer on your list."), h("button", { "data-key": "fr-x", onclick: () => layer.close() }, "Close")));
    const l = live_.get(code), i = l && l.info, new_ = unread(code), close = (fn) => () => { layer.close(); fn(); render(); };
    return h("div", { class: "panel small" }, h("section", {}, h("div", { class: "with" }, face(code, f.name, !!l, "big"), h("h3", {}, f.name)), h("p", { class: "note" }, f.status === "friend" ? (l ? (i && i.game ? `Playing ${i.game}` : "Online") : "Offline") : f.status === "sent" ? "Has not accepted yet" : "Wants to be friends"),
      f.status === "friend" && nameTags(f.net),
      h("div", { class: "menu" },
        lanFrom.has(code) && h("button", { class: "main", "data-first": true, "data-key": "fr-lan", onclick: () => { layer.close(); openLanInvite(code); } }, `Join system link: ${lanFrom.get(code).title}`),
        f.status === "incoming" && h("button", { class: "main", "data-first": true, "data-key": "fr-yes", onclick: close(() => befriend(code, f.name)) }, "Accept"),
        f.status === "incoming" && h("button", { "data-key": "fr-no", onclick: close(() => unfriend(code, true)) }, "Block"),
        invitesFrom.has(code) && h("button", { class: "main", "data-first": true, "data-key": "fr-join", onclick: () => { layer.close(); visit(code); } }, `Join ${invitesFrom.get(code).title}`),
        !invitesFrom.has(code) && i && i.joinable && h("button", { class: "main", "data-first": true, "data-key": "fr-ask", onclick: close(() => { tell(code, { t: "ask" }); toast(`Asked ${f.name} to let you join`); }) }, "Ask to join"),
        f.status === "friend" && i && i.crew && i.crew.open && !(crew.on && crew.on.id === i.crew.id) && h("button", { "data-key": "fr-crew", onclick: () => { layer.close(); crew.join(code, i.crew.id); } }, `Join their party, ${i.crew.n} in it`),
        f.status === "friend" && l && !(i && i.phone) && crew.on && !crew.on.roster.has(code) && h("button", { "data-key": "fr-cinv", onclick: () => crew.invite(code) }, "Invite to my party"),
        f.status === "friend" && h("button", { "data-key": "fr-say", onclick: () => openChat(code) }, new_ ? `Messages, ${new_} new` : "Messages"),
        f.status === "friend" && l && !(i && i.phone) && h("button", { "data-key": "fr-talk", onclick: () => voice.toggle(code) }, voice.label(code)),
        f.status !== "incoming" && h("button", { "data-key": "fr-rm", onclick: () => { if (!sure) { sure = true; layer.render(); return; } layer.close(); unfriend(code); } }, sure ? "Press again to remove" : f.status === "sent" ? "Cancel request" : "Remove friend"),
        h("button", { class: "quiet", "data-key": "fr-back", onclick: () => layer.close() }, "Back"))));
  });
}

function onlinePage() {
  const flip = (on) => { setPref("online", on); if (on) goOnline(); else goOffline(); };
  const blocked = Object.entries(F.friends).filter(([, f]) => f.status === "blocked");
  return [h("h3", {}, "Friends and privacy"),
    !A ? h("div", {}, h("p", { class: "note" }, "Create an account to add friends by username."), h("button", { class: "main", "data-key": "o-acc", onclick: () => { page = "account"; acView = "up"; render(); } }, "Create account"))
      : [h("p", { class: "note" }, `Friends know you as ${A.name}. They connect straight to your computer, so a friend could work out your internet address. Only add people you know.`),
        field("Go online", NET[netState], h("input", { type: "checkbox", "data-key": "p-online", checked: prefs.online, onchange: (e) => flip(e.target.checked) })),
        field("Show friends what I am playing", "Turn this off to only show that you are online", h("input", { type: "checkbox", "data-key": "p-share", checked: prefs.shareGame, onchange: (e) => { setPref("shareGame", e.target.checked); shareStatus(); } }))],
    ...(A ? pictureRows() : []), A ? voiceRows() : null, noteRows(),
    h("h4", {}, "Bring a friend in"),
    h("p", { class: "note" }, "Makes a clean copy of Joydrome to send them, without your games, saves or account. Do not send your own Joydrome folder: it is signed in as you."),
    h("div", { class: "row" }, h("button", { "data-key": "o-share", onclick: guard(async () => { toast("Making the copy, this takes a few seconds"); await api("/api/friendcopy", {}); toast("Joydrome-Setup for friends.exe is in your Joydrome folder"); }) }, "Make a copy for friends")),
    blocked.length ? [h("h4", {}, "Blocked"), h("ul", { class: "people" }, blocked.map(([k, f]) => h("li", {}, h("strong", {}, f.name), h("button", { "data-key": "ub-" + k, onclick: () => { setFriend(k, f.name, "gone"); render(); } }, "Unblock"))))] : null,
    h("h4", {}, "Connection service"),
    h("p", { class: "note" }, "Joydrome uses the free PeerJS service to introduce friends to each other. It sees internet addresses, but not your games or messages. If you run your own PeerServer, enter its address. It applies the next time Joydrome opens, and friends need the same one."),
    h("div", { class: "entry" }, (() => { const i = h("input", { type: "text", "data-key": "o-server", value: prefs.peerServer, placeholder: "0.peerjs.com", "aria-label": "Connection service", spellcheck: "false", onchange: () => { const v = i.value.trim(); if (v && !/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(v)) return toast("Enter only the address, like example.com:443", true); setPref("peerServer", v); } }); return i; })()),
  ].flat(2).filter(Boolean);
}
window.addEventListener("pagehide", () => { for (const l of live_.values()) send(l.conn, { t: "bye" }); if (peer) peer.destroy(); });
