"use strict";
// Joydrome's rooms, the same as in the Windows version (taken from web/together.js by build.sh)
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), random = (n) => crypto.getRandomValues(new Uint8Array(n)), clean = (t) => String(t ?? "").replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim();
const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
async function pipe(b, s) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer()); }
const pack = (b) => pipe(b, new CompressionStream("gzip")), unpack = (b) => pipe(b, new DecompressionStream("gzip"));
const A = { name: "" }, prefs = {}, layers = [], seatsHere = () => ({ length: (now && now.game && now.game.players) || 1 });
const VERSION = "5.18.0.3", SITE = "https://joydrome.github.io/Joydrome/", S = { version: VERSION };
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // none that look alike
const OPEN = 30; // how many public rooms a game can have at once
function peerOptions() {
  const opt = { debug: 0 }, m = /^([^:]+)(?::(\d+))?$/.exec(prefs.peerServer || "");
  if (m) { opt.host = m[1]; opt.secure = !/^(127\.0\.0\.1|localhost)$/.test(m[1]); opt.port = +m[2] || (opt.secure ? 443 : 80); opt.path = "/"; }
  return opt;
}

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
      if (m.ver !== S.version) { say({ t: "no", why: "Not the same version of Joydrome. Update it on both computers." }); return setTimeout(() => c.close(), 500); }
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
      if (m.ver !== S.version) { c.close(); return bad(new Error("Not the same version of Joydrome. Update it on both computers.")); }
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

/* ---------- one PlayStation game on several computers ---------- */
const BOX = { magic: new Uint8Array(new Uint32Array([0x4E454C41, 0x4F594A2D, 0x4D4F5244, 0x3154452D]).buffer), on: 16, host: 20, view: 24, wr: 28, rd: 32, again: 36, chk: 40, ticks: 104, size: 32 };
const u32s = (...a) => new Uint8Array(new Uint32Array(a).buffer);
class Lockstep {
  constructor(game, room, host) {
    this.game = game; this.room = room; this.host = host; this.tile = null; this.live = false; this.wr = 0; this.rd = 0; this.again = 0;
    this.seats = [null, null, null, null]; // who sits where: a room member's id; 0 is the host
    this.pads = Array.from({ length: 4 }, () => ({ now: new Uint8Array(6), queue: [] })); this.sums = new Map(); this.queue = []; this.sent = new Map(); this.held = 0;
  }
  poke(at, bytes) { this.tile.say("P", join(u32s(at), bytes)); }
  // The computer that already plays opens its game to others, without stopping it.
  async begin(tile) {
    this.tile = tile;
    if ((await tile.ask("X", BOX.magic)) !== "1") throw new Error("This game cannot be played online yet. Update Joydrome.");
    const used = Math.max(1, Math.min(4, (seatsHere ? seatsHere().length : 1) || 1)); for (let i = 0; i < used; i++) this.seats[i] = 0;
    this.wr = 0; this.poke(BOX.host, u32s(1, this.view(), 0, 0)); this.poke(BOX.on, u32s(1)); this.live = true;
  }
  view() { return this.seats.reduce((m, o, i) => m | (o === this.room.mine ? 1 << i : 0), 0); }
  mask() { return this.seats.reduce((m, o, i) => m | (o !== null && !(this.waiting && this.waiting.has(i)) ? 1 << i : 0), 0); }
  mineAt(k) { let n = -1; for (let i = 0; i < 4; i++) if (this.seats[i] === this.room.mine && ++n === k) return i; return -1; }
  // Buttons from this computer. The local player k may still need a seat.
  local(k, ids) {
    const s = this.mineAt(k), u = packPad(ids);
    if (s < 0) { if ((u[0] | u[1]) && !this.asking) { this.asking = true; setTimeout(() => { this.asking = false; }, 1500); if (this.host) { const f = this.seats.indexOf(null); if (f >= 0) { this.seats[f] = 0; this.news(); } } else this.room.tell({ t: "seat" }); } return; }
    if (this.host) this.press(s, u); else { const last = this.sent.get(s); if (last && last.every((x, i) => x === u[i])) return; this.sent.set(s, u); this.room.bytes(join([3, s], u)); }
  }
  press(s, u) { const p = this.pads[s], l = p.queue.at(-1) || p.now; if (l.every((x, i) => x === u[i])) return; if (l[0] === u[0] && l[1] === u[1] && p.queue.length) p.queue[p.queue.length - 1] = u; else p.queue.push(u); }
  news() { this.poke(BOX.view, u32s(this.view())); this.room.tell({ t: "seats", seats: this.seats, names: this.names() }); for (const l of layers) l.render(); }
  names() { return this.room.list ? this.room.list().map((p) => [p.id, p.name]) : []; }
  // Called right before the engine is asked for its next frames.
  before(frames) {
    if (!this.live) return;
    if (this.host) {
      if (this.wr - this.rd > 12) frames = 0; // the game is busy building a new region
      for (let n = 0; n < frames; n++) {
        const t = new Uint8Array(BOX.size), on = this.mask(); t[24] = on;
        for (let i = 0; i < 4; i++) { const p = this.pads[i]; if (p.queue.length) { p.now = p.queue.shift(); while (p.queue.length > 4) p.queue.shift(); } if (on >> i & 1) { t[i * 2] = p.now[0]; t[i * 2 + 1] = p.now[1]; t.set(p.now.subarray(2), 8 + i * 4); } }
        this.poke(BOX.ticks + (this.wr & 255) * BOX.size, t); this.wr++; this.queue.push(t);
      }
      if (frames) this.poke(BOX.wr, u32s(this.wr));
      if (this.queue.length > 1) this.flush();
    } else {
      let n = 0;
      while (this.queue.length && this.wr - this.rd < 230) { this.poke(BOX.ticks + (this.wr & 255) * BOX.size, this.queue.shift()); this.wr++; n++; }
      if (n) this.poke(BOX.wr, u32s(this.wr));
    }
    if (!this.looking) { this.looking = true; this.tile.ask("J", u32s(BOX.rd, BOX.ticks - BOX.rd)).then((b) => { this.looking = false; if (b && b.byteLength) this.look(new DataView(b)); }); }
  }
  flush() {
    if (!this.queue.length) return;
    const out = [new Uint8Array([2]), u32s(this.wr - this.queue.length), new Uint8Array([this.queue.length])];
    for (const t of this.queue) { const on = t[24]; out.push(new Uint8Array([on])); for (let i = 0; i < 4; i++) if (on >> i & 1) out.push(new Uint8Array([t[i * 2], t[i * 2 + 1], t[8 + i * 4], t[9 + i * 4], t[10 + i * 4], t[11 + i * 4]])); }
    this.queue = []; const u = join(...out); for (const p of this.room.people.values()) if (p.from !== undefined) this.room.bytes(u, p.id);
  }
  look(d) {
    this.rd = d.getUint32(0, true); const again = d.getUint32(4, true);
    for (let i = 0; i < 8; i++) { const at = d.getUint32(8 + i * 8, true), s = d.getUint32(12 + i * 8, true); if (at && at > (this.last || 0)) { if (this.host) { this.sums.set(at, s); this.sums.delete(at - 64 * 40); } else this.room.tell({ t: "sum", at, s }); (this.fresh_ ||= []).push(at); } }
    if (this.fresh_) { this.last = Math.max(...this.fresh_); this.fresh_ = null; }
    if (this.host && again !== this.again) { this.again = again; for (const p of this.room.people.values()) this.give(p); }
  }
  // The host's side of people coming and going.
  joined(p) {
    const f = this.seats.indexOf(null); if (f < 0) return this.room.to(p.id, { t: "full" });
    this.seats[f] = p.id; (this.waiting ||= new Set()).add(f); this.news(); toast(`${p.name} is joining`); this.give(p);
  }
  async give(p) { // the whole game as it is this moment; the ticks after it follow by themselves
    if (p.giving) return; p.giving = true; this.flush(); p.from = this.wr;
    this.room.to(p.id, { t: "game", from: this.wr, seats: this.seats }); // first, so the ticks from here on are kept
    const s = await this.tile.ask("S"); if (!s || !s.byteLength) { p.giving = false; return; }
    const z = await pack(new Uint8Array(s)); await this.room.big(z, p.id); p.giving = false; p.at = performance.now();
  }
  left(p) { for (let i = 0; i < 4; i++) if (this.seats[i] === p.id) { this.seats[i] = null; this.pads[i] = { now: new Uint8Array(6), queue: [] }; if (this.waiting) this.waiting.delete(i); } this.news(); toast(`${p.name} left`); }
  msg(p, m) {
    if (this.host) {
      if (m.t === "ready" && this.waiting) { for (let i = 0; i < 4; i++) if (this.seats[i] === p.id) this.waiting.delete(i); toast(`${p.name} joined`); chime("ok"); }
      else if (m.t === "seat") { const f = this.seats.indexOf(null); if (f >= 0) { this.seats[f] = p.id; this.news(); } }
      else if (m.t === "sum" && this.sums.has(m.at) && this.sums.get(m.at) !== m.s && !p.giving && performance.now() - (p.at || 0) > 6000) { console.warn("online: a computer drifted, sending the game again"); this.drifts = (this.drifts || 0) + 1; this.give(p); }
    } else if (m.t === "seats") { this.seats = m.seats; if (this.live) this.poke(BOX.view, u32s(this.view())); for (const l of layers) l.render(); }
    else if (m.t === "game") { this.coming = m; this.seats = m.seats; this.live = false; this.queue = []; this.expect = m.from; } // from here on every turn is kept for the copy that is on its way
    else if (m.t === "full") { toast("That game is full", true); quit(); }
  }
  bytes(p, u) {
    if (this.host) { if (u[0] === 3 && this.seats[u[1]] === p.id && u.length === 8) this.press(u[1], u.slice(2)); return; }
    if (u[0] !== 2) return;
    const v = new DataView(u.buffer, u.byteOffset), from = v.getUint32(1, true), n = u[5]; let at = 6;
    if (this.expect === undefined || from !== this.expect) return; this.expect = from + n;
    for (let k = 0; k < n; k++) { const t = new Uint8Array(BOX.size), on = u[at++]; t[24] = on; for (let i = 0; i < 4; i++) if (on >> i & 1) { t[i * 2] = u[at]; t[i * 2 + 1] = u[at + 1]; t.set(u.subarray(at + 2, at + 6), 8 + i * 4); at += 6; } this.queue.push(t); }
  }
  async big(p, u) { // the host's game arrived
    const m = this.coming; if (!m) return; this.live = false;
    while (!this.tile || this.tile.frames < 12) await nap(40);
    const s = await unpack(u);
    if (!this.found) { this.found = true; if ((await this.tile.ask("X", BOX.magic)) !== "1") throw new Error("no block"); }
    if ((await this.tile.ask("L", s)) !== "1") { toast("The game could not be copied from the host", true); return quit(); }
    this.wr = this.rd = m.from; this.last = m.from; this.poke(BOX.host, u32s(0, this.view(), this.wr)); this.poke(BOX.on, u32s(1)); this.live = true; this.looking = false;
    if (!this.inside) { this.inside = true; this.room.tell({ t: "ready" }); if (this.opened) this.opened(); }
  }
  close() { this.live = false; this.room.close(); }
}
// Buttons as the PlayStation's own pad reports them, and the sticks in 256 steps.
const PSX = [[0, 14], [1, 15], [2, 0], [3, 3], [4, 4], [5, 6], [6, 7], [7, 5], [8, 13], [9, 12], [10, 10], [11, 11], [12, 8], [13, 9], [14, 1], [15, 2]];
function packPad(s) {
  let b = 0; for (const [id, bit] of PSX) if (s[id]) b |= 1 << bit;
  const ax = (p, m) => { const v = Math.max(-127, Math.min(127, Math.round(((s[p] || 0) - (s[m] || 0)) / 258))); return (Math.abs(v) < 28 ? 0 : v) & 255; };
  return new Uint8Array([b & 255, b >> 8, ax(16, 17), ax(18, 19), ax(20, 21), ax(22, 23)]);
}

const myName = () => (A.name || "Player").slice(0, 24);
