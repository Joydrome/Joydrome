"use strict";
/* Signing in, and progress that goes with you. Without an account everything stays on this device.
   © 2026 Alier Vega-Morales. All rights reserved. */

/* ---------- the saves, as every other Joydrome knows them ---------- */
const CARD = "saves/ps1/PCSX-ReARMed/palewick_576cba.srm"; // PALEWICK keeps a memory card, 1024 pieces of 128 bytes
const HEROES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => [`ashen-hero${i}`, `saves/web/ashen/hero${i}.json`]), LIVES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => [`tenant-life${i}`, `saves/web/tenant/life${i}.json`]), SAVES = [...HEROES, ...LIVES, ["palewick-card", CARD]], titleOf = (k) => (k.startsWith("tenant") ? ((n) => "GRAVE TENANT" + (n > 2 ? ", player " + (Math.floor(n / 3) + 1) : "") + (n % 3 ? ", tenant " + ((n % 3) + 1) : ""))(+k.replace(/\D+/g, "")) : k.startsWith("ashen") ? ((n) => "ASHEN MERIDIAN" + (n % 4 ? ", player " + (n % 4 + 1) : "") + (n > 3 ? ", character " + ((n >> 2) + 1) : ""))(+k.replace(/\D+/g, "")) : "PALEWICK");
const blank = (n) => { const b = new Uint8Array(128); if (n === 0) { b[0] = 77; b[1] = 67; b[127] = 14; } else if (n < 16) { b[0] = 0xA0; b[8] = b[9] = 255; b[127] = 0xA0; } return b; };
const enc64 = (u) => btoa(String.fromCharCode(...u)), dec64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function toBytes(k, s) { if (k !== "palewick-card") return Acct.utf(s); const o = JSON.parse(s), out = new Uint8Array(131072); for (let i = 0; i < 1024; i++) out.set(o[i] ? dec64(o[i]) : blank(i), i * 128); return out; }
function fromBytes(k, b) {
  if (k !== "palewick-card") { const s = new TextDecoder().decode(b); JSON.parse(s); return s; }
  if (b.length !== 131072 || b[0] !== 77 || b[1] !== 67) throw new Error("That save is not whole"); const o = {}; for (let i = 0; i < 1024; i++) { const p = b.subarray(i * 128, i * 128 + 128); if (i < 16 || p.some((x) => x)) o[i] = enc64(p); } return JSON.stringify(o);
}
const read = async (k) => { try { return JSON.parse((await disk.get(k)) || "null"); } catch { return null; } };
// Called for every save of a game: remembers when it was, so the newest one wins everywhere.
let unsent = false; async function saved(slug, n, s) { const k = slug + "-" + n; await disk.set(k, s); if (SAVES.some(([x]) => x === k)) { times[k] = Date.now(); unsent = true; await disk.set("times", JSON.stringify(times)); } }
let times = {}, Y = { who: "", files: {}, last: 0 }, syncing = null, syncNote = "", signedAt = 0;
const repaint = () => { home(); for (const s of sheets) if (s.account) s.draw(); };
const syncNow = (loud) => syncing || (syncing = sync(loud).finally(() => { syncing = null; repaint(); }));

async function sync(loud) {
  const me = Acct.me; if (!me) return; const still = () => { if (Acct.me !== me) throw new Error("signed out"); }; syncNote = ""; unsent = false; if (sheets.length) setTimeout(repaint, 0); let came = 0;
  try {
    await Acct.reachable(); still(); const there = (await Acct.getJSON(me, "files")) || {}, ask = []; still(); let changed = false;
    const send = async (k, p, b) => { if (!await Acct.putBlob(me, "file:" + p, b)) return; still(); there[p] = { hash: Acct.print(b), time: times[k] || Date.now() }; Y.files[p] = there[p].hash; changed = true; };
    const take = async (k, p, c) => { const b = await Acct.getBlob(me, "file:" + p, c.hash); still(); if (!b || (now && k.startsWith(now.g.slug + "-"))) return; const s = fromBytes(k, b), old = await disk.get(k); if (old) await disk.set("before-" + k, old); await disk.set(k, s); times[k] = c.time; await disk.set("times", JSON.stringify(times)); Y.files[p] = c.hash; came++; };
    for (const [k, p] of SAVES) {
      const s = await disk.get(k), c = there[p], was = Y.files[p]; if (!s && !c) continue; if (!s) { await take(k, p, c); continue; }
      const b = toBytes(k, s), h_ = Acct.print(b); if (c && c.hash === h_) { Y.files[p] = h_; continue; }
      if (!c || c.hash === was) await send(k, p, b); else if (h_ === was) await take(k, p, c); else if (!now) ask.push([k, p, c, b]); // played on two devices: the player decides
    }
    for (const [k, p, c, b] of ask) { const mine = await choose(k, c); still(); if (mine === null) continue; if (mine) await send(k, p, b); else await take(k, p, c); }
    if (changed) { const newest = (await Acct.getJSON(me, "files")) || {}; still(); for (const [, p] of SAVES) if (there[p] && there[p].hash === Y.files[p]) newest[p] = there[p]; await Acct.putJSON(me, "files", newest); }
    Y.last = Date.now(); await disk.set("synced", JSON.stringify(Y)); if (loud) toast("Everything is saved to your account"); else if (came) toast("Your progress from your other device is here");
  } catch (e) { unsent = true; if (Acct.me === me) { syncNote = e.message; if (loud) toast(e.message); } }
}
const when = (t) => (t ? new Date(t).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "at an unknown time");
function choose(k, c) { // true: this device, false: the account, null: later
  return new Promise((ok) => { let done = false; const end = (v, s) => { if (done) return; done = true; if (s) s.close(true); ok(v); };
    sheet((s) => [h("h2", {}, "Which progress do you want to keep?"), h("p", {}, `${titleOf(k)} was played on this device and on another one.`), h("div", { class: "list" }, line("From your account", "Saved " + when(c.time), () => end(false, s), true), line("From this device", "Saved " + when(times[k]), () => end(true, s)), line("Decide later", "", () => end(null, s)))], () => end(null)); });
}
// Before a game starts, what is on its way gets a moment to arrive.
async function settled() { if (!syncing) return; toast("Getting your progress"); await Promise.race([syncing, nap(12000)]); }
async function startAccount() {
  times = (await read("times")) || {}; Y = Object.assign({ who: "", files: {}, last: 0 }, await read("synced")); const a = await read("account"); if (a && a.sk) { try { await Acct.open(a); } catch (e) { console.warn(e); } } repaint(); if (Acct.me) { syncNow(); Pals.start(); } setInterval(() => { if (Acct.me && !document.hidden && (unsent || (!now && Date.now() - Y.last > 300000))) syncNow(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (Acct.me && (document.hidden ? unsent : !now && Date.now() - Y.last > 30000)) setTimeout(() => syncNow(), document.hidden ? 60 : 0); });
}

/* ---------- the page ---------- */
let busy_ = "";
function account(view) {
  const f = { name: "", pass: "", code: "" }; let show = false, sure = false, fresh = false; view = view || "in";
  const s = sheet((s) => {
    s.account = true;
    const box_ = (id, type, words, more) => h("input", Object.assign({ type, value: f[id], placeholder: words, "aria-label": words, autocomplete: "off", autocorrect: "off", autocapitalize: id === "code" ? "characters" : "none", spellcheck: "false", oninput: (e) => { f[id] = e.target.value; } }, more));
    const work = (text, fn) => async () => { if (busy_) return; busy_ = text; s.draw(); try { await fn(); } catch (e) { toast(e.message); } busy_ = ""; repaint(); if (sheets.includes(s)) s.draw(); };
    const me = Acct.me;
    if (!me) {
      const go = work(view === "up" ? "Creating your account" : "Signing in", async () => {
        const n = f.name.trim(); if (!n || !f.pass || (view === "code" && !f.code)) throw new Error("Fill in every box first"); if (view === "up" && okName(n) !== n) throw new Error("Pick another username, please");
        const acc = await (view === "up" ? Acct.create(n, f.pass) : view === "code" ? Acct.recover(n, f.code, f.pass) : Acct.signIn(n, f.pass)); await Acct.become(acc); f.pass = f.code = "";
        if (Y.who !== acc.pk) { Y = { who: acc.pk, files: {}, last: 0 }; await disk.set("synced", JSON.stringify(Y)); } if (!A.name) { A.name = okName(acc.name).slice(0, 20); disk.set("name", A.name); } show = fresh = view === "up"; toast(view === "up" ? `Welcome, ${acc.name}` : `Welcome back, ${acc.name}`); syncNow(); Pals.start();
      }), key = { onkeydown: (e) => { if (e.key === "Enter") go(); } }, tab = (v, t) => h("button", { class: view === v && "go", "aria-pressed": String(view === v), onclick: () => { view = v; s.draw(); } }, t);
      return [h("h2", {}, view === "up" ? "Create your account" : view === "code" ? "Forgot your password" : "Sign in"), h("div", { class: "tabs" }, tab("in", "Sign in"), tab("up", "Create account"), tab("code", "Forgot password")),
        h("p", {}, view === "up" ? "Pick a username and a password. No email is needed. Your progress then goes with you to every device." : view === "code" ? "Use the recovery code you kept, and choose a new password." : "Use your Joydrome account. Your progress in both games and your friends come with you."),
        h("div", { class: "fields" }, box_("name", "text", view === "up" ? "Username, 3 to 20 letters or numbers" : "Username"), view === "code" && box_("code", "text", "Recovery code"), box_("pass", "password", view === "in" ? "Password" : "New password, at least 10 characters", key)),
        h("div", { class: "list" }, h("button", { class: "go", disabled: !!busy_, onclick: go }, busy_ || (view === "up" ? "Create account" : view === "code" ? "Set the new password" : "Sign in")), h("button", { onclick: () => s.close() }, "Not now")), h("p", { class: "legal" }, "An account is optional. Your progress and your list of friends are encrypted on this device before they are stored, so nobody else can read them. Only the username is public.")];
    }
    return [h("h2", {}, me.name), h("p", {}, syncing ? "Saving to your account" : (Y.last ? `Last saved ${when(Y.last)}.` : "Not saved yet.") + (syncNote ? " " + syncNote : "")),
      show && [h("h3", {}, "Your recovery code"), h("p", {}, "The only way back in if you forget your password. Keep a copy somewhere safe and show it to nobody."), h("p", { class: "code long" }, Acct.code())],
      h("div", { class: "list" }, line(syncing ? "Saving" : "Save now", "", () => syncNow(true), !fresh), line(show ? "Hide the recovery code" : "Show my recovery code", "", () => { show = !show; fresh = false; s.draw(); }), show && navigator.clipboard && line("Copy the code", "", () => navigator.clipboard.writeText(Acct.code()).then(() => toast("Recovery code copied"), () => toast("Hold the code to copy it"))), line("Done", "", () => s.close(), fresh)),
      h("h3", {}, "Change password"), h("div", { class: "entry" }, box_("pass", "password", "New password"), h("button", { disabled: !!busy_, onclick: work("Changing", async () => { await Acct.password(f.pass); f.pass = ""; toast("Your password is changed"); }) }, busy_ || "Change")),
      h("h3", {}, "Leave"), h("div", { class: "list" }, line("Sign out", "Your progress stays on this device too", async () => { Pals.stop(); await Acct.forget(); show = false; repaint(); s.draw(); toast("Signed out"); }), h("button", { class: "bad", disabled: !!busy_, onclick: sure ? work("Deleting your account", async () => { await Acct.erase(); Pals.stop(); Y = { who: "", files: {}, last: 0 }; await disk.set("synced", "{}"); sure = false; view = "in"; toast("Your account is deleted. Your progress is still on this device"); }) : () => { sure = true; s.draw(); } }, h("span", {}, busy_ || (sure ? "Yes, delete it for good" : "Delete my account")), h("small", {}, sure ? "The username and everything stored in the account are removed" : "")))];
  });
}
