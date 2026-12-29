"use strict";
/* PALEWICK on several devices: everybody runs the same game, and the one who opened it says what happens on each turn.
   © 2026 Alier Vega-Morales. All rights reserved. */
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
async function pipe(b, s) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer()); }
const pack = (b) => pipe(b, new CompressionStream("gzip")), unpack = (b) => pipe(b, new DecompressionStream("gzip"));
const BOX = { magic: new Uint8Array(new Uint32Array([0x4E454C41, 0x4F594A2D, 0x4D4F5244, 0x3154452D]).buffer), on: 16, host: 20, view: 24, wr: 28, rd: 32, again: 36, chk: 40, ticks: 104, size: 32 };
const u32s = (...a) => new Uint8Array(new Uint32Array(a).buffer);
class Lockstep {
  constructor(game, room, host) {
    this.game = game; this.room = room; this.host = host; this.tile = null; this.live = false; this.wr = 0; this.rd = 0; this.again = 0;
    this.nicks = ["", "", "", ""]; this.told = ""; this.seats = [null, null, null, null]; // who sits where: a room member's id; 0 is the host
    this.pads = Array.from({ length: 4 }, () => ({ now: new Uint8Array(6), queue: [] })); this.sums = new Map(); this.queue = []; this.sent = new Map(); this.held = 0;
  }
  poke(at, bytes) { this.tile.say("P", join(u32s(at), bytes)); }
  // The computer that already plays opens its game to others, without stopping it.
  async begin(tile) {
    this.tile = tile;
    if ((await tile.ask("X", BOX.magic)) !== "1") throw new Error("This game cannot be played online here");
    const used = Math.max(1, Math.min(4, this.game.players || 1)); for (let i = 0; i < used; i++) this.seats[i] = 0;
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
  news() { this.poke(BOX.view, u32s(this.view())); this.call(); this.room.tell({ t: "seats", seats: this.seats, names: this.names(), nicks: this.nicks }); }
  // What stands over everybody's head: the name of whoever sits there, and of each one when several share a screen.
  call() { const n = new Map(); this.nicks = this.seats.map((o) => { if (o === null) return ""; const k = n.get(o) || 0; n.set(o, k + 1); if (o === 0) return this.game.nick(k); const p = this.room.people.get(o); return (p && ((p.nicks && p.nicks[k]) || (k ? "" : p.name))) || ""; }); }
  named() { if (this.host) { const was = this.nicks.join("\n"); this.call(); if (was !== this.nicks.join("\n")) this.news(); } else { const l = [0, 1, 2, 3].map((k) => this.game.nick(k)), s = l.join("\n"); if (this.inside && s !== this.told) { this.told = s; this.room.tell({ t: "nicks", l }); } } }
  names() { return this.room.list ? this.room.list().map((p) => [p.id, p.name]) : []; }
  // Called right before the engine is asked for its next frames.
  before(frames) {
    if (!this.live) return; if (!((this.beat = (this.beat || 0) + 1) % 60)) this.named();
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
    this.seats[f] = p.id; (this.waiting ||= new Set()).add(f); this.news(); this.game.says(`${p.name} is joining`); this.give(p);
  }
  async give(p) { // the whole game as it is this moment; the ticks after it follow by themselves
    if (p.giving) return; p.giving = true; this.flush(); p.from = this.wr;
    this.room.to(p.id, { t: "game", from: this.wr, seats: this.seats }); // first, so the ticks from here on are kept
    const s = await this.tile.ask("S"); if (!s || !s.byteLength) { p.giving = false; return; }
    const z = await pack(new Uint8Array(s)); await this.room.big(z, p.id); p.giving = false; p.at = performance.now();
  }
  left(p) { for (let i = 0; i < 4; i++) if (this.seats[i] === p.id) { this.seats[i] = null; this.pads[i] = { now: new Uint8Array(6), queue: [] }; if (this.waiting) this.waiting.delete(i); } this.news(); this.game.says(`${p.name} left`); }
  msg(p, m) {
    if (this.host) {
      if (m.t === "ready" && this.waiting) { for (let i = 0; i < 4; i++) if (this.seats[i] === p.id) this.waiting.delete(i); this.game.says(`${p.name} joined`); }
      else if (m.t === "nicks" && Array.isArray(m.l)) { p.nicks = m.l.slice(0, 4).map((x) => String(x || "").slice(0, 20)); this.named(); }
      else if (m.t === "seat") { const f = this.seats.indexOf(null); if (f >= 0) { this.seats[f] = p.id; this.news(); } }
      else if (m.t === "sum" && this.sums.has(m.at) && this.sums.get(m.at) !== m.s && !p.giving && performance.now() - (p.at || 0) > 6000) { console.warn("online: a computer drifted, sending the game again"); this.drifts = (this.drifts || 0) + 1; this.give(p); }
    } else if (m.t === "seats") { this.seats = m.seats; if (Array.isArray(m.nicks)) this.nicks = m.nicks; if (this.live) this.poke(BOX.view, u32s(this.view())); }
    else if (m.t === "game") { this.coming = m; this.seats = m.seats; this.live = false; this.queue = []; this.expect = m.from; } // from here on every turn is kept for the copy that is on its way
    else if (m.t === "full") { this.game.gone("That game is full"); }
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
    if ((await this.tile.ask("L", s)) !== "1") return this.game.gone("The game could not be copied from the host");
    this.wr = this.rd = m.from; this.last = m.from; this.poke(BOX.host, u32s(0, this.view(), this.wr)); this.poke(BOX.on, u32s(1)); this.live = true; this.looking = false;
    if (!this.inside) { this.inside = true; this.room.tell({ t: "ready" }); if (this.opened) this.opened(); }
  }
  close() { this.live = false; this.room.close(); }
}
// The buttons as the game reads them, and the sticks in 256 steps.
const PSX = [[0, 14], [1, 15], [2, 0], [3, 3], [4, 4], [5, 6], [6, 7], [7, 5], [8, 13], [9, 12], [10, 10], [11, 11], [12, 8], [13, 9], [14, 1], [15, 2]];
function packPad(s) {
  let b = 0; for (const [id, bit] of PSX) if (s[id]) b |= 1 << bit;
  const ax = (p, m) => { const v = Math.max(-127, Math.min(127, Math.round(((s[p] || 0) - (s[m] || 0)) / 258))); return (Math.abs(v) < 28 ? 0 : v) & 255; };
  return new Uint8Array([b & 255, b >> 8, ax(16, 17), ax(18, 19), ax(20, 21), ax(22, 23)]);
}

