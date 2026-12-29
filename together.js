"use strict";
/* Playing Joydrome's own games with people on other computers.

   Room connects everyone in one game. Whoever opens it is the host; the others
   come in with its code, with an invitation from a friend, or through quick
   match, which looks for rooms that are open to everybody.

   Lockstep keeps a PlayStation game the same on every computer: the host sends
   round which buttons counted in each tick, and every computer plays exactly
   those. So everyone has the whole screen to themselves. */

const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // none that look alike
const OPEN = 30; // how many public rooms a game can have at once
function peerOptions() {
  const opt = { debug: 0 }, m = /^([^:]+)(?::(\d+))?$/.exec(prefs.peerServer || "");
  if (m) { opt.host = m[1]; opt.secure = !/^(127\.0\.0\.1|localhost)$/.test(m[1]); opt.port = +m[2] || (opt.secure ? 443 : 80); opt.path = "/"; }
  return opt;
}
const myName = () => (A ? A.name : "Player").slice(0, 24);

class Room {
  constructor(slug, on) { this.slug = slug; this.on = on; this.people = new Map(); this.host = false; this.code = ""; this.mine = 0; this.next = 1; this.open = false; this.max = 4; this.parts = new Map(); }
  static id(slug, code) { return `joydrome-room-${slug}-${code}`; }
  static code() { return Array.from(random(5), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join(""); }
  // Opens a room. With `open`, strangers find it through quick match.
  async create(open, max) {
    this.host = true; this.max = max || 4; this.open = !!open;
    for (let i = 0; i < 40; i++) {
      const code = open ? "OPEN" + (1 + i) : Room.code();
      if (open && i >= OPEN) break;
      const r = await this.peerWith(Room.id(this.slug, code));
      if (r === "ok") { this.code = code; this.peer.on("connection", (c) => this.meet(c)); return code; }
      if (r !== "unavailable-id") throw new Error("Could not reach the service that connects players. Check your internet connection.");
    }
    throw new Error("Every public room is taken right now. Create a room with a code instead.");
  }
  peerWith(id) {
    return new Promise((done) => {
      const p = this.peer = id ? new Peer(id, peerOptions()) : new Peer(peerOptions()), t = setTimeout(() => { p.destroy(); done("late"); }, 15000);
      p.on("open", () => { clearTimeout(t); done("ok"); });
      p.on("disconnected", () => { if (!this.over) setTimeout(() => { if (!this.over && p.disconnected && !p.destroyed) p.reconnect(); }, 3000); });
      p.on("error", (e) => { if (e.type === "peer-unavailable" && this.missing) return this.missing(); clearTimeout(t); if (!p.open) { p.destroy(); done(e.type); } });
    });
  }
  // The host's side of somebody knocking.
  meet(c) {
    let who = null;
    const say = (m) => { if (c.open) c.send(JSON.stringify(m)); };
    c.on("open", () => { say({ t: "room", ver: S.version, n: this.people.size + 1, max: this.max, about: this.on.about ? this.on.about() : null }); setTimeout(() => { if (!who) c.close(); }, 25000); });
    c.on("data", (d) => {
      if (who) return this.got(who, d);
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m.t !== "hi") return;
      if (m.ver !== S.version) { say({ t: "no", why: "Not the same version of Joydrome. Update it on both devices." }); return setTimeout(() => c.close(), 500); }
      if (this.people.size + 1 >= this.max || this.closed) { say({ t: "no", why: "That game is full." }); return setTimeout(() => c.close(), 500); }
      who = { id: this.next++, name: clean(m.name).slice(0, 24) || "Player", conn: c, more: m.more || null };
      this.people.set(who.id, who); say({ t: "in", id: who.id, people: this.list() }); this.tell({ t: "came", id: who.id, name: who.name }, who.id);
      this.on.join(who);
    });
    const gone = () => { if (who && this.people.delete(who.id)) { this.tell({ t: "went", id: who.id }); this.on.leave(who); } };
    c.on("close", gone); c.on("error", gone);
    c.on("iceStateChanged", (s) => { if (s === "failed" || s === "closed") { c.close(); gone(); } });
  }
  list() { return [{ id: 0, name: myName() }, ...[...this.people.values()].map(({ id, name }) => ({ id, name }))]; }
  // Knocks on one room. Resolves once we are inside.
  async enter(code, more) {
    if (!this.peer) { const r = await this.peerWith(); if (r !== "ok") throw new Error("Could not reach the service that connects players. Check your internet connection."); }
    const q = await this.knock(code, 20000);
    if (!q) throw new Error("There is no game with that code. Ask your friend to check it, and that the game is still running.");
    return this.sit(q, code, more);
  }
  knock(code, ms) {
    return new Promise((done) => {
      const c = this.peer.connect(Room.id(this.slug, code), { serialization: "raw", reliable: true }), t = setTimeout(() => { c.close(); done(null); }, ms);
      if (!c) return done(null);
      const no = () => { clearTimeout(t); done(null); };
      if (ms > 9000) this.missing = no; c.on("close", no); c.on("error", no);
      c.once("data", (d) => { clearTimeout(t); let m = {}; try { m = JSON.parse(d); } catch { /* not ours */ } done(m.t === "room" ? { c, m, code } : null); });
    });
  }
  sit({ c, m }, code, more) {
    return new Promise((ok, bad) => {
      if (m.ver !== S.version) { c.close(); return bad(new Error("Not the same version of Joydrome. Update it on both devices.")); }
      const t = setTimeout(() => { c.close(); bad(new Error("The game did not answer.")); }, 15000);
      this.conn = c; this.code = code;
      c.on("data", (d) => {
        if (typeof d === "string" && !this.inside) {
          const x = JSON.parse(d);
          if (x.t === "no") { clearTimeout(t); c.close(); return bad(new Error(clean(x.why))); }
          if (x.t === "in") { clearTimeout(t); this.inside = true; this.mine = x.id; for (const p of x.people) if (p.id !== x.id) this.people.set(p.id, { id: p.id, name: clean(p.name).slice(0, 24) }); return ok(this); }
        }
        this.got(this.people.get(0) || { id: 0, name: "Host" }, d);
      });
      const gone = () => { clearTimeout(t); if (this.inside && !this.over) { this.over = true; this.on.leave({ id: 0, name: (this.people.get(0) || {}).name || "The host", host: true }); } bad(new Error("The connection was lost.")); };
      c.on("close", gone); c.on("error", gone); c.on("iceStateChanged", (s) => { if (s === "failed") c.close(); });
      c.send(JSON.stringify({ t: "hi", ver: S.version, name: myName(), more }));
    });
  }
  // A place that is always there: the first of a few rooms by this name that has space, or the first that nobody has opened yet.
  async gather(name, many, max) {
    const ver = S.version.replace(/\D/g, "-"), fail = () => new Error("Could not reach the service that connects players. Check your internet connection.");
    for (let i = 1; i <= many * 2; i++) {
      const code = `${name}-${ver}-${(i + 1) >> 1}`; if (this.gone) throw fail(); if (!this.peer) { if ((await this.peerWith()) !== "ok") throw fail(); }
      const q = await this.knock(code, 9001); if (q) { if (q.m.ver === S.version && q.m.n < q.m.max) try { await this.sit(q, code); return "joined"; } catch { /* it filled up */ } q.c.close(); i |= 1; continue; }
      if (this.gone) throw fail(); this.peer.destroy(); this.peer = null; this.host = true; const r = await this.peerWith(Room.id(this.slug, code)); if (r === "ok") { this.max = max; this.open = true; this.code = code; this.peer.on("connection", (c) => this.meet(c)); return "opened"; } this.host = false; this.peer = null; if (r !== "unavailable-id") throw fail(); // somebody was quicker: knock once more
    }
    throw new Error("Every place is full right now.");
  }
  // Finds a public room with space, or opens one.
  async quick(max, fits, more) {
    const r = await this.peerWith(); if (r !== "ok") throw new Error("Could not reach the service that connects players. Check your internet connection.");
    const found = (await Promise.all(Array.from({ length: OPEN }, (_, i) => this.knock("OPEN" + (i + 1), 6000)))).filter(Boolean), good = found.filter((q) => q.m.ver === S.version && q.m.n < q.m.max && (!fits || fits(q.m.about))).sort((a, b) => b.m.n - a.m.n);
    for (const q of good) try { await this.sit(q, q.code, more); for (const x of found) if (x !== q) x.c.close(); return "joined"; } catch { /* it filled up; the next one */ }
    for (const x of found) x.c.close();
    this.peer.destroy(); this.peer = null; await this.create(true, max); return "opened";
  }
  got(who, d) {
    if (typeof d !== "string") {
      const u = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer || d);
      if (u[0] === 255) { // a piece of something big: 255, number, pieces, piece
        const v = new DataView(u.buffer, u.byteOffset), n = v.getUint16(3, true), i = v.getUint16(5, true), k = who.id + ":" + v.getUint16(1, true), p = this.parts.get(k) || { got: 0, of: [] };
        if (!p.of[i]) { p.of[i] = u.slice(7); p.got++; } this.parts.set(k, p);
        if (this.on.progress) this.on.progress(p.got / n);
        if (p.got === n) { this.parts.delete(k); this.on.big(who, join(...p.of)); }
        return;
      }
      return this.on.bytes(who, u);
    }
    let m; try { m = JSON.parse(d); } catch { return; }
    if (!m || typeof m !== "object") return;
    if (!this.host) {
      if (m.t === "came") { const p = { id: m.id, name: clean(m.name).slice(0, 24) }; this.people.set(p.id, p); if (this.on.join) this.on.join(p); return; }
      if (m.t === "went") { const p = this.people.get(m.id); this.people.delete(m.id); if (p) this.on.leave(p); return; }
    }
    this.on.msg(who, m);
  }
  out(to) { return this.host ? (to === undefined ? [...this.people.values()] : [this.people.get(to)].filter(Boolean)).map((p) => p.conn) : this.conn ? [this.conn] : []; }
  tell(m, but) { const s = JSON.stringify(m); if (!this.host) return this.conn && this.conn.open && this.conn.send(s); for (const p of this.people.values()) if (p.id !== but && p.conn.open) p.conn.send(s); }
  to(id, m) { for (const c of this.out(id)) if (c.open) c.send(JSON.stringify(m)); }
  bytes(u, id, but) { for (const c of this.host && but !== undefined ? [...this.people.values()].filter((p) => p.id !== but).map((p) => p.conn) : this.out(id)) if (c.open && !(c.dataChannel && c.dataChannel.bufferedAmount > 4e6)) c.send(u); }
  async big(u, id) {
    const k = (this.bigs = (this.bigs || 0) + 1) & 65535, S_ = 15000, n = Math.ceil(u.length / S_);
    for (const c of this.out(id)) for (let i = 0; i < n && c.open; i++) {
      while (c.open && c.dataChannel && c.dataChannel.bufferedAmount > 1e6) await nap(15);
      const p = new Uint8Array(7 + Math.min(S_, u.length - i * S_)), v = new DataView(p.buffer); p[0] = 255; v.setUint16(1, k, true); v.setUint16(3, n, true); v.setUint16(5, i, true); p.set(u.subarray(i * S_, (i + 1) * S_), 7); if (c.open) c.send(p);
    }
  }
  close() { if (this.gone) return; this.gone = this.over = true; const p = this.peer; for (const c of this.out()) if (c && c.open) c.close(); this.peer = null; if (p) setTimeout(() => p.destroy(), 300); }
}

/* ---------- the menus ---------- */
const onlineKind = (g) => (g && g.made ? g.made.online : "");
const inRoom = () => (PD && PD.room ? PD.room : null);
// Opens the running game to others. Returns the code friends can type.
async function openTheGame(open) { if (!PD || !PD.web || !playing) throw new Error("Start the game first."); return PD.roomCode(open); }
function openTogether(g) {
  let code = "", open = false;
  openLayer((layer) => {
    const go = (how) => { layer.close(); return playWeb(g, how); };
    return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Play online"), h("p", { class: "note" }, `Up to ${g.made.most === 4 ? "four" : "eight"} people, each on their own computer, phone or tablet with the whole screen to themselves.`),
      h("div", { class: "menu" },
(g.made.quick || [["", "Quick match", "Join anybody who is playing"]]).map(([kind, t, n], i) => h("button", { class: i ? "" : "main", "data-first": !i, "data-key": "tg-quick" + (kind && "-" + kind), onclick: () => go({ quick: true, kind }) }, t, h("small", {}, n))),
        h("button", { "data-key": "tg-make", onclick: () => go({ make: true }) }, "Create a room", h("small", {}, "Only for people with your code, and friends you invite"))),
      h("h4", {}, "Join with a code"),
      h("div", { class: "entry" }, h("input", { type: "text", "data-key": "tg-code", placeholder: "ABCDE", "aria-label": "Room code", spellcheck: "false", autocomplete: "off", value: code, oninput: (e) => { code = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter" && code.trim()) go({ code: code.trim().toUpperCase() }); } }),
        h("button", { "data-key": "tg-go", onclick: () => { if (code.trim()) go({ code: code.trim().toUpperCase() }); } }, "Join")),
      h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "quiet", "data-key": "tg-back", onclick: () => layer.close() }, "Back"))));
  });
}
// Part of the pause menu's "Play with friends" for games that go online by themselves.
function roomRow() {
  const room = inRoom();
  if (!room) return [h("div", { class: "row", style: "margin:12px 0" }, h("button", { class: "main", "data-key": "rm-open", onclick: guard(async () => { const c = await openTheGame(false); for (const x of layers) x.render(); toast("Your code is " + c); }) }, "Open this game to others"))];
  const names = room.host ? room.list() : [...room.people.values()];
  return [h("p", { class: "code" }, room.open ? "This game is open to everybody" : ["Room code ", h("strong", {}, room.code)]), names.length > 0 && h("ul", { class: "people" }, names.map((p) => h("li", {}, h("strong", {}, p.name))))];
}
/* ---------- a game that runs in the window itself ---------- */
// The game's page sits in the frame and asks for what it needs through WebHost:
// saves, controllers, names and rooms.
class WebGame {
  constructor(g) { this.g = g; this.web = true; this.native = false; this.tiles = []; this.room = null; this.began = performance.now(); this.game = null; this.as = ""; }
  setPaused(v) { this.paused = v; if (this.game) { this.game.setPaused(v); if (!v) this.focus(); } }
  setVolume(v) { if (this.game) this.game.setVolume(v); }
  focus() { const f = $("#player"); f.focus({ preventScroll: true }); if (f.contentWindow) f.contentWindow.focus(); }
  async roomCode(open) { if (!this.room) { await this.game.make(!!open, 8); } return this.room.code; }
  async stream() { return $("#player").contentDocument.querySelector("#world,#scr").captureStream(30); }
  async thumbnail() { return null; }
  flushSaves() { return this.game ? Promise.resolve(this.game.flush()).catch(() => {}) : Promise.resolve(); }
  async quit() { await Promise.race([this.flushSaves(), nap(2500)]); await nap(120); }
  close() { if (this.game) this.game.close(); this.game = null; window.WebHost = null; }
  clock() { return (performance.now() - this.began) / 1000; }
  frame() { return Math.round(performance.now() / 16); }
  aspect() { return turn.W() / turn.H(); }
  stats() { return {}; } input() {} cursor() {} setPicture() {} layout() {} disc() { return 0; }
}
// PALEWICK keeps a memory card, as it did on the console it was first made for. The game hands over the pieces it wrote.
const PALE_CARD = "/saves/ps1/PCSX-ReARMed/palewick_576cba.srm";
const cardPiece = (n) => { const b = new Uint8Array(128); if (n === 0) { b[0] = 77; b[1] = 67; b[127] = 14; } else if (n < 16) { b[0] = 0xA0; b[8] = b[9] = 255; b[127] = 0xA0; } return b; };
async function cardIn() { const r = await fetch(PALE_CARD); if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer()), o = {}; if (b.length !== 131072 || b[0] !== 77 || b[1] !== 67) return null; for (let i = 0; i < 1024; i++) { const p = b.subarray(i * 128, i * 128 + 128); if (i < 16 || p.some((x) => x)) o[i] = b64(p); } return JSON.stringify(o); }
function cardOut(s) { const o = JSON.parse(s), out = new Uint8Array(131072); for (let i = 0; i < 1024; i++) out.set(o[i] ? unb64(o[i]) : cardPiece(i), i * 128); return fetch(PALE_CARD, { method: "PUT", headers: { "X-Joydrome": "1" }, body: out }).catch(() => {}); }
function startWeb(g) {
  const pd = PD = new WebGame(g), slug = g.made.slug, how = web_how, file = (n, as) => `/saves/web/${slug}/${n.replace(/\W/g, "")}.json${as ? "?as=" + as : ""}`; web_how = null;
  window.WebHost = {
    hand: HAND, safe: () => safeEdges(), held: () => pads.size > 0,
    names: () => [A ? A.name : "", ...[...pads.keys()].slice(1).map((i) => { const p = holderOf(i); return p && p.kind === "acc" ? p.acc.name : ""; })],
    // Only controllers that somebody really holds: no copies made by helper programs, or one controller would play for two.
    pads: () => gamepads().filter((p) => p && pads.has(p.index)), twin: (i) => { const r = seenPads.get(i); return r && r.copyOf !== null ? r.copyOf : null; },
    // Who holds a controller, or without a number who started the game. "as" is empty for the main account and for guests.
    person: (i) => { const p = i === undefined ? (playing && playing.who[0]) || ME : holderOf(i); return { me: p.kind === "me", as: p.kind === "acc" ? p.acc.pk : "", name: p.kind === "acc" ? p.acc.name : p.kind === "me" && A ? A.name : "" }; },
    join: (i) => whoJoins(i), synced: (pk) => savesHere(pk), start: () => how, mouse: (x, y) => mouseMoved(x, y),
    load: async (n, as) => { if (slug === "palewick" && n === "card") return cardIn(); const r = await fetch(file(n, as)); return r.ok ? r.text() : null; },
    save: (n, s, as) => slug === "palewick" && n === "card" ? cardOut(s) : fetch(file(n, as), { method: "PUT", headers: { "X-Joydrome": "1" }, body: s, keepalive: s.length < 60000 }).catch(() => {}),
    room: (on) => new Room(slug, on), joined: (r) => { pd.room = r; for (const l of layers) l.render(); }, toast: (t) => toast(t),
    progress: (k) => PlayerHost.progress("Getting the game ready", k), failed: (t) => { if (PD === pd) PlayerHost.failed(t); }, quit: () => quit(), status: () => {}, menu: () => { if (mode === "play" && !layers.length) openPause(); }, board: prefs.online === false ? null : { get: () => boardGet("ashen"), put: (o) => boardPut("ashen", o) }, me: () => (A ? { pk: A.pk, name: A.name } : null), pal: (pk) => (F.friends[pk] ? F.friends[pk].status : ""), befriend: (pk, n) => { if (!A) return toast("Create an account first, then you can add friends"); if (pk === A.pk || isFriend(pk) || nameProblem(n)) return; if (F.friends[pk] && F.friends[pk].status === "incoming") befriend(pk, n); else askFriend(pk, n); }, friends: () => { if (mode === "play" && !layers.length) openPause(); }, keys: slug === "palewick" ? () => keysOf_("palewick") : undefined,
    ready: (game) => { if (PD !== pd) return; pd.game = game; game.setVolume(prefs.volume); PlayerHost.started(null, 1); pd.focus(); },
  };
  $("#player").src = `${WEB ? "" : "/"}original/${slug}/index.html`;
}
let web_how = null; // how the next browser game should go online
const playWeb = (g, how) => { web_how = how; return play(g).finally(() => { web_how = null; }); };
