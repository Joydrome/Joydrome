"use strict";
/* Accounts: pick a username and password inside Joydrome, sign in on any
   computer, and your progress, look, friends and memory cards come with you. */

let typedName = "", typedPass = "", typedCode = "", acView = "in", busy = "", syncing = false, syncNote = "", syncTimer, showCode = false, sure = "";
let Y = { files: {}, last: 0, full: 0 }; // what was last stored, in data/synced.json

async function startAccount() {
  try {
    const a = await api("/api/doc/account");
    Y = Object.assign({ files: {}, last: 0, full: 0 }, await api("/api/doc/synced"));
    if (a && a.pk && (a.locked || staleMain())) { await lockAway(a); setTimeout(() => showLock(a), 0); }
    else if (a && a.sk) { A = await unlock(a); openRelays(); remember(A); }
  } catch (e) { toast(e.message, true); }
  renderMe(); render();
  if (signedIn()) { startFriends(); syncNow(true).then(checkName); }
  setInterval(() => { if (mode === "browse" && !S.running) syncNow(true); }, 10 * 60000);
}
function renderMe() {
  const l = progressReady ? myLevel() : { level: 1, part: 0 }, c = $("#meChip");
  c.style.setProperty("--part", Math.round(l.part * 100) + "%");
  fill(c, A && goodPic(N.pic) ? h("b", { class: "pic" }, h("img", { src: N.pic, alt: "" })) : h("b", {}, String(l.level)), h("span", {}, A ? A.name : "Create account"));
}
$("#meChip").addEventListener("click", () => openSettings("account"));

/* ---------- putting two copies of your progress together ---------- */
// Nothing is ever lost: time from each computer adds up, the earliest unlock
// wins, and the newest change to a goal wins.
function mergeProgress(a, b) {
  const out = { games: {}, got: Object.assign({}, a.got) };
  for (const [k, t] of Object.entries(b.got || {})) out.got[k] = Math.min(t, out.got[k] || Infinity);
  for (const id of new Set([...Object.keys(a.games || {}), ...Object.keys(b.games || {})])) {
    const x = a.games[id], y = (b.games || {})[id];
    if (!x || !y) { out.games[id] = x || y; continue; }
    const n = Object.assign({}, y, x);
    for (const f of ["time", "runs", "with"]) { n[f] = Object.assign({}, y[f]); for (const [dev, v] of Object.entries(x[f] || {})) n[f][dev] = Math.max(v, n[f][dev] || 0); }
    if ((y.doneAt || 0) > (x.doneAt || 0)) { n.done = y.done; n.doneAt = y.doneAt; }
    const goals = new Map((y.goals || []).map((g) => [g.id, g]));
    for (const g of x.goals || []) { const o = goals.get(g.id); if (!o || (g.at || 0) >= (o.at || 0)) goals.set(g.id, g); }
    n.goals = [...goals.values()].sort((p, q) => (p.id < q.id ? -1 : 1));
    out.games[id] = n;
  }
  return out;
}

const clone = (o) => JSON.parse(JSON.stringify(o)), alike = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = (o) => (Array.isArray(o) ? o.map(sorted) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])])) : o);
// The newest change to each friend wins, wherever it was made.
function mergeFriends(a, b) {
  const out = clone(a || {});
  for (const [pk, f] of Object.entries(b || {})) if (!out[pk] || (f.at || 0) > (out[pk].at || 0)) out[pk] = f;
  return out;
}

function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), 1500); }
// Puts what the account holds together with what is here and shows it at once.
async function bringProgress(still, first) {
  const cloud = await getProgress(A, first); still();
  if (cloud) P = mergeProgress(P, cloud);
  recordTimes();
  renderMe(); if (mode === "browse") render();
  await api("/api/doc/progress", P, "PUT");
  return cloud;
}
let syncDone = Promise.resolve();
function syncNow(quiet) { return syncing ? syncDone : (syncDone = syncAll(quiet)); }
async function syncAll(quiet) {
  if (!A || syncing || mode !== "browse" || S.running) return;
  const who = A.pk, still = () => { if (!A || A.pk !== who) throw new Error("signed out"); };
  syncing = true; syncNote = ""; repaintAccount();
  try {
    await reachable();
    const cloud = await bringProgress(still, false);
    if (!cloud || !alike(cloud, P)) await putJSON(A, "progress", clone(P));
    const mine = await getJSON(A, "settings"); still();
    if (mine && mine.changedAt > (prefs.changedAt || 0)) { for (const k of SYNCED) if (mine[k] !== undefined) prefs[k] = mine[k]; prefs.changedAt = mine.changedAt; savePrefs(); }
    else if (prefs.changedAt && (!mine || prefs.changedAt > mine.changedAt)) await putJSON(A, "settings", Object.fromEntries([...SYNCED, "changedAt"].map((k) => [k, prefs[k]])));
    const pals = await getJSON(A, "friends"); still();
    if (pals) { const all = mergeFriends(F.friends, pals); if (!alike(all, F.friends)) { F.friends = all; saveFriends(); } }
    if (!alike(pals || {}, F.friends)) await putJSON(A, "friends", clone(F.friends));
    const nets = await swapNets(A, N, still);
    if (nets !== N) { N = nets; people = null; peopleAt = 0; await api("/api/doc/nets", N, "PUT"); shareStatus(); repaintNets(); }
    const r = await syncSaves(A, Y, still);
    Y.last = Date.now(); await api("/api/doc/synced", Y, "PUT");
    syncNote = r.big ? `${r.big} large ${r.big === 1 ? "save goes" : "saves go"} straight between your computers when both are on.` : "";
    if (r.got) adopt(await api("/api/state"));
    checkWins();
    if (!quiet) toast("Everything is saved to your account"); else if (r.got) toast(r.got === 1 ? "A save came in from your other computer" : `${r.got} saves came in from your other computer`);
  } catch (e) { if (A && A.pk === who) { syncNote = e.message; if (!quiet) toast(e.message, true); } }
  syncing = false;
  renderMe(); if (mode === "browse") render();
}
// Memory cards travel through the relays. Save states are too big for that,
// so they go directly between your computers (see friends.js).
const small = (k, f) => k.startsWith("saves/") && f.size <= 9 << 20;
const asWho = (acc) => (acc && (!A || acc.pk !== A.pk) ? "as=" + acc.pk : "as=");
async function syncSaves(acc, Y, still) {
  const here_ = await api("/api/saves?" + asWho(acc)), there = (await getJSON(acc, "files")) || {}, out = { sent: 0, got: 0, big: 0 };
  const full = Date.now() - (Y.full || 0) > 14 * 86400000; // now and then store everything again, in case a relay cleaned up
  let changed = false;
  for (const k of new Set([...Object.keys(here_), ...Object.keys(there)])) {
    if (!/^saves\//.test(k)) continue;
    const l = here_[k], c = there[k], was = Y.files[k];
    if (l && !small(k, l)) { out.big++; continue; }
    if (l && c && l.hash === c.hash) { Y.files[k] = l.hash; if (!full) continue; }
    still();
    if (c && (!l || (l.hash !== c.hash && (l.hash === was || (c.hash !== was && c.time > l.time))))) { // the stored copy is the one to keep
      const b = await getBlob(acc, "file:" + k, c.hash);
      if (!b) continue; // still on its way up from the other computer
      await putSave(k, b, c.hash, c.time, l && l.hash !== was, acc);
      Y.files[k] = c.hash; out.got++;
      continue;
    }
    if (!l) continue;
    const r = await fetch(`/api/save?${asWho(acc)}&path=${encodeURIComponent(k)}`);
    if (!r.ok) continue;
    const b = new Uint8Array(await r.arrayBuffer()), n = await putBlob(acc, "file:" + k, b);
    if (!n) { out.big++; continue; }
    there[k] = { hash: print(b), time: l.time }; Y.files[k] = there[k].hash; changed = true; out.sent++;
  }
  if (changed) await putJSON(acc, "files", there);
  if (full) Y.full = Date.now();
  return out;
}
async function putSave(k, bytes, hash, time, spare, acc) {
  await api(`/api/save?${asWho(acc)}&path=${encodeURIComponent(k)}&hash=${hash}&time=${Math.round(time)}${spare ? "&spare=1" : ""}`, new Blob([bytes]), "PUT");
}
// Keeps the username ours: puts it back on any relay that lost it, and says so
// if two people managed to take the same name at the same moment.
async function checkName() {
  try {
    if (!A) return;
    const list = await claimsOf(A.name);
    if (!list.some((c) => c.pk === A.pk && c.event.id === A.claim.id)) { const newer = list.find((c) => c.pk === A.pk); if (newer) { A.claim = newer.event; await api("/api/doc/account", A, "PUT"); } }
    await post(A.claim, true);
    if (list[0] && list[0].pk !== A.pk) toast(`Someone else took the name "${A.name}" at the same moment as you, a little earlier. Friends may find them instead, so create a new account when you can.`, true);
  } catch { /* offline: next time */ }
}
const repaintAccount = () => { if (page === "account" && layers.length) layers.at(-1).render(); };

/* ---------- signing in ---------- */
async function doing(text, fn) {
  if (busy) return;
  busy = text; repaintAccount();
  try { await fn(); } catch (e) { toast(e.message, true); }
  busy = ""; render(); repaintAccount();
}
async function afterSignIn(isNew) {
  typedPass = typedCode = "";
  // Someone else may have used this computer: load what belongs to this account.
  adopt(await api("/api/profile", { id: A.pk }));
  P = Object.assign({ games: {}, got: {} }, await api("/api/doc/progress"));
  Y = Object.assign({ files: {}, last: 0, full: 0 }, await api("/api/doc/synced"));
  await loadNets(); await startExtras();
  if (prefs.online !== false) prefs.online = true;
  savePrefs();
  // Level, achievements and goals come first, before the slower memory cards.
  const who = A.pk, still = () => { if (!A || A.pk !== who) throw new Error("signed out"); };
  let late = "";
  if (!isNew) { busy = "Getting your level and achievements"; repaintAccount(); try { await reachable(); await bringProgress(still, !Y.last); } catch (e) { late = e.message; } busy = ""; }
  await startFriends();
  checkWins();
  renderMe(); render();
  // Without this, a slow server could have a nearly empty record replace the real one.
  if (late) { toast(late, true); setTimeout(() => { if (A && A.pk === who) bringProgress(still, true).then(() => { checkWins(); syncNow(true); }, () => {}); }, 6000); } else syncNow(true);
}
async function signOut() { const k = kept.find((x) => A && x.pk === A.pk); if (k) { kept[kept.indexOf(k)] = bare(k); keepPlayers(); } stopFriends(); await forgetAccount(); showCode = false; sure = ""; renderMe(); render(); }
// Buttons that need a second press to go through.
function careful(key, text, again, fn, cls) { return h("button", { class: cls || "", "data-key": key, onclick: () => { if (sure !== key) { sure = key; render(); return; } sure = ""; fn(); } }, sure === key ? again : text); }

function accountPage() {
  const l = myLevel(), input = (key, type, label_, value, set, enter) => (type === "password" ? secretBox : key === "ac-rc" ? capitals : (x) => x)(h("input", { type, "data-key": key, "data-first": key === "ac-name", value, placeholder: label_, "aria-label": label_, autocomplete: "off", spellcheck: "false", oninput: (e) => set(e.target.value), onkeydown: (e) => { if (e.key === "Enter") enter(); } }));
  if (!A) {
    const up = acView === "up", back_ = acView === "code";
    const go = () => {
      if (!typedName.trim() || !typedPass || (back_ && !typedCode)) return toast("Fill in every box first", true);
      doing(up ? "Creating your account" : "Signing in", async () => {
        await become(up ? await createAccount(typedName, typedPass) : back_ ? await recoverAccount(typedName, typedCode, typedPass) : await openAccount(typedName, typedPass));
        dropPlayer(A.pk);
        await afterSignIn(up); toast(up ? `Welcome, ${A.name}!` : `Welcome back, ${A.name}. You are level ${myLevel().level}.`);
        if (up) await afterCreate();
        if (up) { showCode = true; setTimeout(repaintAccount, 0); } acView = "in";
      });
    };
    const tab_ = (v, t) => h("button", { class: acView === v ? "main" : "quiet", "data-key": "ac-v-" + v, onclick: () => { acView = v; render(); } }, t);
    const byMail = back_ ? mailForgot() : null;
    return [h("h3", {}, up ? "Create your account" : back_ ? "Forgot your password" : "Sign in"), levelCard(l, "You"),
      h("div", { class: "row seg" }, tab_("up", "Create account"), tab_("in", "Sign in"), tab_("code", "Forgot password")),
      h("p", { class: "note", style: "margin-top:14px" }, up ? "Pick a username nobody else has and a password. That is all you need. Friends add you by your username, and you can link your real Xbox and PlayStation names afterwards."
        : back_ ? (can.mail ? "Choose how to prove it is you." : "Enter your username, the recovery code you kept, and a new password.") : "Your level, friends, settings and memory cards come with you to any computer."),
      up && startWithXbox(), ...(byMail || []), byMail && mailWay ? null : [
      acView === "in" && kept.length > 0 && [h("h4", {}, "On this computer"), h("ul", { class: "people" }, kept.map((k) => profileRow(k, () => mainFrom(k)))), h("h4", {}, "Someone else")],
      field("Username", up ? "3 to 20 letters or numbers. Friends can see it." : null, input("ac-name", "text", "Username", typedName, (v) => { typedName = v; }, go)),
      back_ && field("Recovery code", null, input("ac-rc", "text", "Recovery code", typedCode, (v) => { typedCode = v; }, go)),
      field(back_ ? "New password" : "Password", up || back_ ? "At least 10 characters" : null, input("ac-pw", "password", "Password", typedPass, (v) => { typedPass = v; }, go)),
      h("div", { class: "row", style: "margin-top:14px" }, h("button", { class: "main", "data-key": "ac-go", disabled: !!busy, onclick: go }, busy || (up ? "Create account" : back_ ? "Set the new password" : "Sign in")))],
      h("p", { class: "note", style: "margin-top:18px" }, "Everything is encrypted on this computer before it is stored, so nobody running the storage can read it. Only your username is public, and your picture and names if you let people find you.")].flat(3);
  }
  const pass = h("input", { type: "password", "data-key": "ac-new", placeholder: "New password", "aria-label": "New password", autocomplete: "off" });
  return [h("h3", {}, A.name), levelCard(l, "Your level"),
    h("p", { class: "note" }, syncing ? "Saving to your account" : (Y.last ? `Last saved ${when(Y.last)}.` : "Not saved yet.") + (syncNote ? " " + syncNote : "")),
    h("div", { class: "row" }, h("button", { class: "main", "data-key": "ac-sync", "data-first": true, disabled: syncing, onclick: () => syncNow(false) }, syncing ? "Saving" : "Save now"),
      h("button", { "data-key": "ac-out", onclick: async () => { await signOut(); toast("Signed out. Your saves are still on this computer."); } }, "Sign out")),
    h("h4", {}, "This computer"),
    lockField(), h("div", { class: "row" }, h("button", { "data-key": "ac-lock", onclick: lockMain }, "Lock my profile now")),
    ...mailRows(),
    h("h4", {}, "Recovery code"),
    h("p", { class: "note" }, (N.mail && N.mail.ok ? "Another way back in if you forget your password. " : "The only way back in if you forget your password. ") + "Keep a photo or a copy somewhere safe, and never show it to anyone."),
    showCode ? h("p", { class: "code" }, recoveryCode(A)) : null,
    h("div", { class: "row" }, h("button", { class: showCode ? "" : "main", "data-key": "ac-code", onclick: () => { showCode = !showCode; render(); } }, showCode ? "Hide it" : "Show my recovery code"),
      showCode && h("button", { "data-key": "ac-copy", onclick: () => navigator.clipboard.writeText(recoveryCode(A)).then(() => toast("Recovery code copied"), () => toast("Select the code and copy it", true)) }, "Copy")),
    h("h4", {}, "Change password"),
    h("div", { class: "entry" }, secretBox(pass), h("button", { "data-key": "ac-newgo", disabled: !!busy, onclick: () => { const v = pass.value; doing("Changing it", async () => { await changePassword(v); toast("Your password is changed"); }); } }, busy || "Change")),
    h("h4", {}, "What comes with you"),
    h("ul", { class: "steps" }, h("li", {}, "Your level, achievements, goals and time played"), h("li", {}, "Friends, looks, effects and button changes"), h("li", {}, "PS1, PSP and DS memory cards"), h("li", {}, "Save states, sent directly when two of your computers are on at once")),
    h("p", { class: "note", style: "margin-top:14px" }, "Games, wallpapers, covers and the saves of PS3, Xbox and 360 games stay on each computer. So does a PS2 memory card that has grown very full."),
    h("h4", {}, "Where it is stored"),
    h("p", { class: "note" }, "On several free public servers at once, encrypted, so no single one matters. They are run by volunteers and could clean up old data, so your saves always stay on this computer too."),
    field("Storage servers", "Leave empty for the usual ones", (() => { const i = input("ac-relays", "text", "Usual servers", prefs.relays || "", () => {}, () => document.activeElement.blur()); i.addEventListener("change", () => { setPref("relays", i.value.trim()); openRelays(); watchFriends(); }); return i; })()),
    h("div", { class: "row", style: "margin-top:22px" }, careful("ac-erase", "Delete my account", "Press again to delete it for good", () => doing("Deleting", async () => { if (N.mail) await dropMail().catch(() => {}); stopFriends(); await eraseAccount(); renderMe(); toast("Your account is deleted. The saves on this computer are still here."); })))];
}
