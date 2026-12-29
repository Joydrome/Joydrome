"use strict";
/* Joydrome accounts in the App Store version: the same ones as on Windows and in the browser, so progress goes
   everywhere. What follows is web/net.js, put in here by build.sh. © 2026 Alier Vega-Morales. All rights reserved. */
const Acct = (() => {
  const prefs = {}, remember = () => {}, forgetProfile = () => {};
  const api = async (path, body, method) => { if (method === "PUT" && path === "/api/doc/account") await disk.set("account", JSON.stringify(body)); return {}; };
/* Accounts without a company in the middle.

   Everything an account keeps is encrypted here first and then stored on
   several free public relays (they speak the open Nostr protocol). The relays
   only ever hold scrambled data and usernames. An account is a random key; the
   key itself is stored too, locked with the password. */

const RELAYS = ["wss://relay.damus.io", "wss://nos.lol", "wss://relay.primal.net", "wss://nostr.mom", "wss://offchain.pub", "wss://nostr.oxtr.dev", "wss://relay.snort.social"];
const KIND = 30078, PART = 36000, BIGGEST = 1200000;
const utf = (s) => new TextEncoder().encode(s), untf = (b) => new TextDecoder().decode(b);
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
const sha = (x) => Keys.sha256(typeof x === "string" ? utf(x) : x);
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const nowS = () => Math.floor(Date.now() / 1000);
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
const pack = (b) => pipe(b, new CompressionStream("gzip")), unpack = (b) => pipe(b, new DecompressionStream("gzip"));

/* ---------- signed messages ---------- */
function signed(sk, kind, tags, content, at) {
  const pubkey = Keys.hex(Keys.schnorr.getPublicKey(sk)), created_at = at || nowS();
  const id = sha(JSON.stringify([0, pubkey, created_at, kind, tags, content]));
  return { id: Keys.hex(id), pubkey, created_at, kind, tags, content, sig: Keys.hex(Keys.schnorr.sign(id, sk)) };
}
function genuine(e) {
  try {
    if (e.created_at > nowS() + 3600) return false;
    const id = sha(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]));
    return Keys.hex(id) === e.id && Keys.schnorr.verify(Keys.unhex(e.sig), id, Keys.unhex(e.pubkey));
  } catch { return false; }
}

/* ---------- relays ---------- */
class Relay {
  constructor(url) { this.url = url; this.subs = new Map(); this.oks = new Map(); this.live = false; this.fails = 0; this.n = 0; this.open(); }
  open() {
    if (this.over) return;
    let ws;
    try { ws = this.ws = new WebSocket(this.url); } catch { return; }
    const giveUp = setTimeout(() => ws.close(), 10000);
    ws.onopen = () => { clearTimeout(giveUp); this.live = true; this.fails = 0; for (const [id, s] of this.subs) this.send(["REQ", id, s.filter]); };
    ws.onmessage = (m) => {
      let d; try { d = JSON.parse(m.data); } catch { return; }
      const s = this.subs.get(d[1]);
      if (d[0] === "EVENT" && s) s.got(d[2]);
      else if (d[0] === "EOSE" && s) { if (s.done) s.done(true); }
      else if (d[0] === "CLOSED" && s) { if (s.done) s.done(false); }
      else if (d[0] === "OK") { const f = this.oks.get(d[1]); if (f) { this.oks.delete(d[1]); f(d[2] ? "ok" : String(d[3] || "refused")); } }
    };
    ws.onclose = () => {
      clearTimeout(giveUp); this.live = false; this.fails++;
      for (const s of [...this.subs.values()]) if (s.done) s.done(false);
      for (const f of this.oks.values()) f("closed"); this.oks.clear();
      setTimeout(() => this.open(), Math.min(120000, 1500 * 2 ** this.fails));
    };
  }
  close() { this.over = true; if (this.ws) this.ws.close(); }
  send(m) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }
  watch(filter, got, done) { const id = "pd" + ++this.n; this.subs.set(id, { filter, got, done }); if (this.live) this.send(["REQ", id, filter]); return id; }
  stop(id) { this.subs.delete(id); if (this.live) this.send(["CLOSE", id]); }
  async ask(filter, ms) {
    const out = [];
    let id;
    const ok = await new Promise((r) => { const t = setTimeout(() => r(false), ms); id = this.watch(filter, (e) => out.push(e), (x) => { clearTimeout(t); r(x); }); });
    this.stop(id);
    return ok ? out : null;
  }
  async put(e) {
    for (let i = 0; i < 3; i++) {
      if (!this.live) return false;
      const r = await new Promise((done) => { const t = setTimeout(() => { this.oks.delete(e.id); done("late"); }, 8000); this.oks.set(e.id, (x) => { clearTimeout(t); done(x); }); if (!this.send(["EVENT", e])) done("closed"); });
      if (r === "ok" || /^duplicate/.test(r)) return true;
      this.why = r;
      if (!/^rate/.test(r)) return false;
      await nap(4000 * (i + 1));
    }
    return false;
  }
}
let relays = [];
const relayList = () => { const l = String(prefs.relays || "").split(/[\s,]+/).filter((u) => /^wss?:\/\//.test(u)); return l.length ? l : RELAYS; };
const quorum = () => Math.min(2, relayList().length);
function openRelays() {
  const want = relayList();
  if (relays.map((r) => r.url).join() === want.join()) return;
  for (const r of relays) r.close();
  relays = want.map((u) => new Relay(u));
}
async function reachable() {
  openRelays();
  for (let i = 0; i < 90 && relays.filter((r) => r.live).length < quorum(); i++) await nap(100);
  await nap(relays.every((r) => r.live) ? 0 : 400); // let the slower ones join in
  if (relays.filter((r) => r.live).length < quorum()) throw new Error("Could not reach the account storage. Check your internet connection and try again.");
}
// Asks every relay, and waits for all but the stragglers.
async function look(filter) {
  await reachable();
  const live = relays.filter((r) => r.live), found = new Map();
  let answers = 0;
  await new Promise((done) => {
    let left = live.length, soon;
    for (const r of live) r.ask(filter, 7000).then((l) => {
      if (l) { answers++; for (const e of l) if (!found.has(e.id) && genuine(e)) found.set(e.id, e); }
      if (!--left) { clearTimeout(soon); done(); } else if (answers >= Math.ceil(live.length * 0.6) && !soon) soon = setTimeout(done, 1200);
    });
  });
  if (answers < quorum()) throw new Error("The account storage did not answer. Try again in a moment.");
  return [...found.values()].sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));
}
// Stores a message on every relay. Resolves once enough of them have it.
function post(e, all) {
  return new Promise((ok, bad) => {
    const live = relays.filter((r) => r.live);
    let good = 0, left = live.length;
    const no = () => bad(new Error("The account storage would not take that right now. Your save is safe on this computer, and Joydrome tries again later."));
    if (!left) return no();
    for (const r of live) r.put(e).then((y) => { if (y) good++; left--; if (!all && good >= quorum()) ok(good); if (!left) good ? ok(good) : no(); });
  });
}

/* ---------- usernames ---------- */
// Two names that could be mistaken for each other count as the same name:
// Alier, alier, A1ier and al_ier all belong to whoever took one first.
const shapeOf = (n) => n.toLowerCase().replace(/[._-]/g, "").replace(/0/g, "o").replace(/[1i|]/g, "l").replace(/5/g, "s").replace(/3/g, "e").replace(/8/g, "b").replace(/rn/g, "m").replace(/vv/g, "w");
function nameProblem(n) {
  if (!/^[A-Za-z0-9._-]{3,20}$/.test(n)) return "A username is 3 to 20 letters, numbers, dots, dashes or underscores.";
  if (shapeOf(n).length < 3) return "Use at least 3 letters or numbers in the name.";
  return "";
}
const claimTag = (n) => "playdeck:name:" + shapeOf(n);
async function claimsOf(name) {
  const out = new Map();
  for (const e of await look({ kinds: [KIND], "#d": [claimTag(name)] })) {
    if (out.has(e.pubkey)) continue; // newest first
    try { const c = JSON.parse(e.content); out.set(e.pubkey, c.gone || shapeOf(c.name) !== shapeOf(name) ? null : { pk: e.pubkey, name: c.name, since: +c.since || e.created_at, lock: c.lock, salt: c.salt, event: e }); } catch { out.set(e.pubkey, null); }
  }
  return [...out.values()].filter(Boolean).sort((a, b) => a.since - b.since || (a.pk < b.pk ? -1 : 1));
}

/* ---------- the account ---------- */
// Joydrome was called PlayDeck until version 5.6. The codes that still say
// playdeck, here and in friends.js, are part of how accounts are locked and
// how friends find each other. Changing one would lock everybody out.
let A = null; // the main account: { name, sk, pk, since, claim }, kept in data/account.json
const signedIn = () => !!A;
const aes = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
async function seal(key, bytes) { const iv = random(12); return b64(join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)))); }
async function unseal(key, text) { const b = unb64(text); return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, key, b.subarray(12))); }
// Slow on purpose, so a stolen lock cannot be guessed open quickly.
const passKey = async (name, pass, salt) => aes(await Keys.scryptAsync(utf(pass.normalize("NFKC")), join(utf("playdeck|" + shapeOf(name) + "|"), salt), { N: 2 ** 17, r: 8, p: 1, dkLen: 32, maxmem: 2 ** 28 }));
async function claimFor(sk, name, pass, since, old) {
  const salt = random(16), at = Math.max(nowS(), old ? old.created_at + 1 : 0);
  return signed(sk, KIND, [["d", claimTag(name)], ["t", "playdeck"]], JSON.stringify({ name, since, salt: b64(salt), lock: await seal(await passKey(name, pass, salt), sk) }), at);
}
const passProblem = (p) => ([...p].length < 10 ? "Use at least 10 characters. A few words together is easy to remember and hard to guess." : "");
// An opened account. The vault is the key its data is locked with; it is made
// from the secret and never written down.
async function unlock(rec) { const acc = { name: rec.name, sk: rec.sk, pk: rec.pk, since: rec.since, claim: rec.claim }; Object.defineProperty(acc, "vault", { value: await aes(sha("playdeck-data|" + acc.sk)), enumerable: false }); return acc; }
const make = (name, sk, claim, since) => unlock({ name, sk: Keys.hex(sk), pk: claim.pubkey, since, claim });
async function become(acc) { A = acc; await api("/api/doc/account", A, "PUT"); remember(acc); }
async function createAccount(name, pass) {
  name = name.trim();
  const p = nameProblem(name) || passProblem(pass);
  if (p) throw new Error(p);
  if ((await claimsOf(name)).length) throw new Error(`"${name}" is taken, or too close to a name that is. Try another.`);
  const sk = Keys.schnorr.utils.randomSecretKey(), since = nowS(), claim = await claimFor(sk, name, pass, since);
  await post(claim, true);
  await nap(900); // someone else may have picked it in the same moment
  const first = (await claimsOf(name))[0];
  if (first && first.pk !== claim.pubkey) { await post(signed(sk, KIND, claim.tags, '{"gone":true}', claim.created_at + 1)).catch(() => {}); throw new Error(`Someone took "${name}" just before you. Try another.`); }
  return make(name, sk, claim, since);
}
// Both of these give back an opened account. Who uses it is up to the caller.
async function openAccount(name, pass) {
  const list = await claimsOf(name.trim());
  if (!list.length) throw new Error(`There is no account called "${name.trim()}".`);
  for (const c of list) {
    try { const sk = await unseal(await passKey(c.name, pass, unb64(c.salt)), c.lock); if (Keys.hex(Keys.schnorr.getPublicKey(sk)) === c.pk) return await make(c.name, sk, c.event, c.since); } catch { /* wrong password for this one */ }
  }
  throw new Error("That password is not right.");
}
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function recoveryCode(acc) {
  let bits = "", out = "";
  for (const b of join(Keys.unhex(acc.sk), sha(Keys.unhex(acc.sk)).subarray(0, 3))) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i < bits.length; i += 5) out += LETTERS[parseInt(bits.slice(i, i + 5), 2)];
  return out.match(/.{1,4}/g).join("-");
}
async function recoverAccount(name, code, pass) {
  const p = passProblem(pass);
  if (p) throw new Error(p);
  const bits = [...code.toUpperCase().replace(/[^A-Z0-9]/g, "")].map((c) => LETTERS.indexOf(c).toString(2).padStart(5, "0")).join("");
  const all = Uint8Array.from((bits.match(/.{8}/g) || []).slice(0, 35), (x) => parseInt(x, 2)), sk = all.slice(0, 32);
  if (all.length < 35 || Keys.hex(sha(sk).subarray(0, 3)) !== Keys.hex(all.subarray(32))) throw new Error("That recovery code is not right. Check each letter.");
  const pk = Keys.hex(Keys.schnorr.getPublicKey(sk)), mine = (await claimsOf(name.trim())).find((c) => c.pk === pk);
  if (!mine) throw new Error("That recovery code belongs to a different username.");
  const claim = await claimFor(sk, mine.name, pass, mine.since, mine.event);
  await post(claim, true);
  return make(mine.name, sk, claim, mine.since);
}
async function changePassword(pass) {
  const p = passProblem(pass);
  if (p) throw new Error(p);
  await reachable();
  const sk = Keys.unhex(A.sk), claim = await claimFor(sk, A.name, pass, A.since, A.claim);
  await post(claim, true);
  await become(await make(A.name, sk, claim, A.since));
}
async function forgetAccount() { A = null; await api("/api/doc/account", {}, "PUT"); }
async function eraseAccount() {
  await reachable();
  const sk = Keys.unhex(A.sk), mine = await look({ kinds: [KIND], authors: [A.pk] });
  const tags = [...new Set(mine.map((e) => (e.tags.find((t) => t[0] === "d") || [])[1]).filter(Boolean))];
  await post(signed(sk, KIND, [["d", claimTag(A.name)], ["t", "playdeck"]], '{"gone":true}', Math.max(nowS(), A.claim.created_at + 1)), true);
  for (const d of tags) if (d !== claimTag(A.name)) await post(signed(sk, KIND, [["d", d]], "", nowS() + 1)).catch(() => {});
  await post(signed(sk, 5, tags.filter((d) => d !== claimTag(A.name)).map((d) => ["a", `${KIND}:${A.pk}:${d}`]), "")).catch(() => {});
  const gone = A.pk;
  await forgetAccount(); forgetProfile(gone);
}

/* ---------- private storage ---------- */
const hidden = (acc, name) => "pd-" + Keys.hex(sha("playdeck-tag|" + acc.sk + "|" + name)).slice(0, 32); // names of saves stay private too
const print = (b) => Keys.hex(sha(b)).slice(0, 32); // the same fingerprint Joydrome's own program uses
const lastAt = new Map();
async function putPart(acc, name, bytes) {
  const d = hidden(acc, name), at = Math.max(nowS(), (lastAt.get(d) || 0) + 1);
  lastAt.set(d, at);
  await post(signed(Keys.unhex(acc.sk), KIND, [["d", d], ["t", "playdeck"]], await seal(acc.vault, bytes), at));
}
async function getParts(acc, names) { // name -> every version found, newest first
  const by = new Map(names.map((n) => [hidden(acc, n), n])), out = new Map(names.map((n) => [n, []]));
  for (let i = 0; i < names.length; i += 8) {
    for (const e of await look({ kinds: [KIND], authors: [acc.pk], "#d": names.slice(i, i + 8).map((n) => hidden(acc, n)) })) {
      const d = e.tags.find((t) => t[0] === "d")[1];
      if (!by.has(d) || !e.content) continue;
      lastAt.set(d, Math.max(lastAt.get(d) || 0, e.created_at));
      try { out.get(by.get(d)).push(await unseal(acc.vault, e.content)); } catch { /* damaged copy */ }
    }
  }
  return out;
}
// Big things are cut into parts. Each part carries the fingerprint of the
// whole, so parts of two different versions never get mixed.
async function putBlob(acc, name, bytes) {
  const z = await pack(bytes), hash = Keys.unhex(print(bytes)), n = Math.max(1, Math.ceil(z.length / PART));
  if (z.length > BIGGEST) return 0;
  for (let i = n - 1; i >= 0; i--) await putPart(acc, `${name}:${i}`, join(hash, new Uint8Array([n]), z.subarray(i * PART, (i + 1) * PART)));
  return n;
}
async function getBlob(acc, name, want) {
  const heads = (await getParts(acc, [name + ":0"])).get(name + ":0");
  for (const head of heads) {
    const hash = Keys.hex(head.subarray(0, 16)), n = head[16];
    if (want && hash !== want) continue;
    const names = Array.from({ length: n - 1 }, (_, i) => `${name}:${i + 1}`), rest = n > 1 ? await getParts(acc, names) : new Map();
    const parts = [head, ...names.map((x) => rest.get(x).find((p) => Keys.hex(p.subarray(0, 16)) === hash))];
    if (parts.some((p) => !p)) continue;
    try { const b = await unpack(join(...parts.map((p) => p.subarray(17)))); if (print(b) === hash) return b; } catch { /* try an older one */ }
  }
  return null;
}
const putJSON = (acc, name, o) => putBlob(acc, "doc:" + name, utf(JSON.stringify(o)));
// Null means there is nothing stored. Something that is there but incomplete is
// an error, so it is never mistaken for empty and written over.
async function getJSON(acc, name) {
  const b = await getBlob(acc, "doc:" + name);
  if (b) return JSON.parse(untf(b));
  if ((await getParts(acc, ["doc:" + name + ":0"])).get("doc:" + name + ":0").length) throw new Error("Part of your account is still on its way. Joydrome tries again in a moment.");
  return null;
}
// The first look at an account on this computer: it has a record, so if none is
// found straight away, the servers get a little longer to come up with it.
async function getProgress(acc, first) {
  for (let i = 0; ; i++) {
    let got = null, wrong = null;
    try { got = await getJSON(acc, "progress"); } catch (e) { wrong = e; }
    if (got) return got;
    if (!first || i === 3) { if (wrong) throw wrong; return null; }
    await nap(900);
  }
}

/* ---------- a board everybody can read ---------- */
// One open, signed entry for each player and game, such as how strong their hero is. The newest one counts.
async function boardGet(game) {
  const out = new Map();
  for (const e of await look({ kinds: [KIND], "#t": ["joydrome-board-" + game], limit: 500 })) { if (out.has(e.pubkey) || e.content.length > 16000) continue; try { out.set(e.pubkey, { pk: e.pubkey, at: e.created_at, o: JSON.parse(e.content) }); } catch { /* damaged */ } }
  return [...out.values()];
}
async function boardPut(game, o) { await reachable(); await post(signed(Keys.unhex(A.sk), KIND, [["d", "joydrome:board:" + game], ["t", "joydrome-board-" + game]], JSON.stringify(o), nowS())); }

/* ---------- notes to another player ---------- */
const between = async (sk, pk) => aes(sha(join(utf("playdeck-note|"), Keys.secp256k1.getSharedSecret(sk, Keys.unhex("02" + pk)).slice(1))));
const noteText = (to, n) => sha(["playdeck-note", to, n.from, n.name, n.type, n.at].join("|"));
// Sent from a throwaway key, so a relay cannot tell who writes to whom.
async function sendNote(to, type) {
  await reachable();
  const n = { from: A.pk, name: A.name, type, at: Date.now() };
  n.sig = Keys.hex(Keys.schnorr.sign(noteText(to, n), Keys.unhex(A.sk)));
  const once = Keys.schnorr.utils.randomSecretKey();
  await post(signed(once, KIND, [["d", Keys.hex(random(8))], ["p", to], ["t", "playdeck"], ["expiration", String(nowS() + 90 * 86400)]], await seal(await between(once, to), utf(JSON.stringify(n)))));
}
let noteWatch = [];
function watchNotes(got) {
  for (const [r, id] of noteWatch) r.stop(id);
  noteWatch = [];
  if (!A) return;
  const seen = new Set();
  const open = async (e) => {
    if (seen.has(e.id) || !A) return;
    seen.add(e.id);
    if (!genuine(e)) return;
    try {
      const n = JSON.parse(untf(await unseal(await between(Keys.unhex(A.sk), e.pubkey), e.content)));
      if (/^[0-9a-f]{64}$/.test(n.from) && Keys.schnorr.verify(Keys.unhex(n.sig), noteText(A.pk, n), Keys.unhex(n.from))) got(n);
    } catch { /* not for us, or damaged */ }
  };
  for (const r of relays) noteWatch.push([r, r.watch({ kinds: [KIND], "#p": [A.pk], limit: 300 }, open)]);
}
  const say = (f) => async (...a) => { try { return await f(...a); } catch (e) { throw new Error(String(e.message).replace(/computer/g, "device")); } };
  return { get me() { return A; }, async open(rec) { A = await unlock(rec); openRelays(); return A; }, become, utf, print, shapeOf,
    create: say(createAccount), signIn: say(openAccount), recover: say(recoverAccount), password: say(changePassword), erase: say(eraseAccount), forget: forgetAccount, code: () => recoveryCode(A),
    reachable: say(reachable), getJSON: say(getJSON), putJSON: say(putJSON), getBlob: say(getBlob), putBlob: say(putBlob), claims: say(claimsOf), post: say(post), note: say(sendNote), board: boardGet, boardPut, notes: (f) => { if (A) openRelays(); watchNotes(f); },
    sign: (t) => Keys.hex(Keys.schnorr.sign(sha(t), Keys.unhex(A.sk))), check: (sig, t, pk) => Keys.schnorr.verify(Keys.unhex(sig), sha(t), Keys.unhex(pk)) };
})();
