"use strict";
/* Real console accounts, and getting back in by email.
   Xbox: Microsoft's own sign-in page. PlayStation: Sony has no sign-in for
   other programs, so the name comes from a Discord account it is linked to.
   Without either, a typed name works, for Joydrome only. */

let can = { microsoft: false, discord: false, mail: false }, linkOn = null, gotLink = null;
let mailTyped = "", mailPass = "", mailNew = "", mailSent = false, mailShort = false, mailWay = true;
async function loadCan() { try { can = await api("/api/services"); } catch { /* as before */ } }
const repaintLink = () => { for (const l of layers) l.render(); };

async function startLink(kind, then) {
  if (linkOn) return;
  await loadCan();
  linkOn = { kind, state: "start" };
  try { linkOn = await api("/api/link/" + kind, {}); } catch (e) { linkOn = null; return toast(e.message, true); }
  const mine_ = linkOn;
  openLayer((l) => h("div", { class: "panel small" }, h("section", {}, kind === "microsoft" ? [h("h3", {}, "Sign in with Microsoft"),
    h("p", {}, "On your phone or in your browser, open Microsoft's page and type this code."), h("p", { class: "code" }, mine_.code),
    h("div", { class: "pair" }, qrPicture(mine_.page), h("p", {}, h("strong", {}, mine_.page.replace(/^https?:\/\/(www\.)?/, "")), h("br"), "You sign in on Microsoft's own page. Joydrome never sees your password. It reads your gamertag, picture and gamerscore once, and keeps nothing else.")),
    h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "lk-open", onclick: guard(() => api("/api/link/open", {})) }, "Open the page here"), h("button", { "data-key": "lk-stop", onclick: () => l.close() }, "Cancel"))]
    : [h("h3", {}, "Continue in your browser"), h("p", {}, "Discord's page is open in your browser. Allow Joydrome there and come back."), h("p", { class: "note" }, "Joydrome reads which PlayStation and Xbox accounts you linked to Discord, once. It cannot read messages or do anything else."),
      h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "lk-open", onclick: guard(() => api("/api/link/open", {})) }, "Open it again"), h("button", { "data-key": "lk-stop", onclick: () => l.close() }, "Cancel"))])),
  () => { mine_.closed = true; if (linkOn === mine_) { linkOn = null; api("/api/link", undefined, "DELETE").catch(() => {}); } });
  const layer = layers.at(-1);
  while (linkOn === mine_ && !mine_.closed) {
    await nap(1500); let s; try { s = await api("/api/link"); } catch { continue; }
    if (linkOn !== mine_ || s.state === "wait") continue;
    linkOn = null; layer.close();
    if (s.state !== "done") { toast(s.error || "That did not work. Start again.", true); return; }
    try { await then(s.got); } catch (e) { toast(e.message, true); }
  }
}
async function readXbox(got) {
  const out = { xbl: clean(got.name).slice(0, 40), score: Math.max(0, parseInt(got.score, 10) || 0), pic: "" };
  if (got.pic) try { out.pic = await shrinkPic(await (await fetch(got.pic)).blob()); } catch { /* no picture then */ }
  return out;
}
async function useXbox(x) {
  N.xbl = x.xbl; N.xblReal = true; N.score = x.score; if (x.pic) { N.xboxPic = x.pic; if (!N.pic) N.pic = x.pic; }
  if (!N.tag && TAG.test(x.xbl)) N.tag = x.xbl;
  await saveNets(); sharePic(); if (N.find) publishCard().catch(() => {}); renderMe(); render(); repaintLink(); toast(`Signed in to Xbox as ${x.xbl}`);
}
async function useDiscord(got) {
  if (got.playstation) { N.psn = clean(got.playstation).slice(0, 40); N.psnReal = true; }
  if (got.xbox && !N.xblReal) { N.xbl = clean(got.xbox).slice(0, 40); N.xblReal = true; }
  await saveNets(); if (N.find) publishCard().catch(() => {}); render(); repaintLink(); toast(got.playstation && got.xbox ? `Linked to ${N.psn} on PlayStation and ${N.xbl} on Xbox` : got.playstation ? `Linked to ${N.psn} on PlayStation. No Xbox account is on your Discord.` : `Linked to ${N.xbl} on Xbox. No PlayStation account is on your Discord.`);
}
async function unlink(which) { if (which === "psn") { N.psn = ""; N.psnReal = false; } else { N.xbl = ""; N.xblReal = false; N.score = 0; if (N.pic && N.pic === N.xboxPic) N.pic = ""; N.xboxPic = ""; } await saveNets(); sharePic(); if (N.find) publishCard().catch(() => {}); renderMe(); repaintLink(); toast("Unlinked"); }

function myAccountsPage() {
  if (!A) return [h("p", {}, "Create your Joydrome account first. Your PlayStation and Xbox names belong to it."), h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "ma-join", onclick: () => { acView = "up"; page = "account"; render(); repaintLink(); } }, "Create account or sign in"))];
  const card = (key, name, real, extra, how, typed) => h("div", { class: "acct", "data-key": "ma-" + key }, h("h4", {}, name),
    real ? [h("p", {}, h("strong", { class: "big_" }, N[key]), extra && h("small", {}, extra)), h("div", { class: "row" }, h("button", { class: "quiet", "data-key": "ma-un-" + key, onclick: guard(() => unlink(key)) }, "Unlink"))] : [how, typed]);
  return [
    h("p", { class: "note" }, "Link your real accounts so friends know it is you. Or type any name, just for Joydrome."),
    card("xbl", "Xbox", N.xblReal, N.score ? `Gamerscore ${N.score.toLocaleString()}` : "Real Xbox account", can.microsoft ? h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "ma-ms", onclick: () => startLink("microsoft", async (g) => useXbox(await readXbox(g))) }, "Sign in with Microsoft")) : can.discord ? [h("p", { class: "note" }, "If your Xbox account is linked to Discord, Joydrome can get your real gamertag from there."), h("div", { class: "row" }, h("button", { class: "main", "data-key": "ma-dx", onclick: () => startLink("discord", useDiscord) }, "Link through Discord"))] : h("p", { class: "note" }, "Signing in with Microsoft is not switched on for Joydrome yet."), ownName("nt-xbl", can.microsoft || can.discord ? "Or just type a gamertag" : "Your gamertag", null, "xbl")),
    card("psn", "PlayStation", N.psnReal, "Real PlayStation account, through Discord", [h("p", { class: "note" }, "Sony does not let other programs sign in to PlayStation, so there is no place here for your PlayStation password. " + (can.discord ? "If your PlayStation account is linked to Discord, Joydrome can get your real name from there." : "Linking it through Discord is not switched on for Joydrome yet.")), can.discord && h("div", { class: "row" }, h("button", { class: "main", "data-key": "ma-dc", onclick: () => startLink("discord", useDiscord) }, "Link through Discord"))], ownName("nt-psn", can.discord ? "Or just type a name" : "Your PlayStation name", null, "psn")),
    h("div", { class: "row", style: "margin-top:16px" }, h("button", { "data-key": "ma-pic", onclick: () => { page = "online"; repaintLink(); } }, "Picture and who can find me")),
  ].flat(3);
}
// Offered while creating an account: name and picture come along.
function startWithXbox() {
  if (!can.microsoft) return null;
  return gotLink ? h("p", { class: "note" }, `Your Xbox account ${gotLink.xbl} will be linked to it.`) : h("div", { class: "row", style: "margin-bottom:10px" }, h("button", { "data-key": "ac-ms", onclick: () => startLink("microsoft", async (g) => { gotLink = await readXbox(g); const n = gotLink.xbl.replace(/[^A-Za-z0-9_-]/g, ""); if (!typedName && !nameProblem(n)) typedName = n; repaintLink(); }) }, "Start with my Xbox account"));
}
async function afterCreate() { if (gotLink) { const x = gotLink; gotLink = null; await useXbox(x); } }

/* ---------- email ---------- */
const mailAsk = (what, q) => api("/api/mail/" + what, q);
const goodMail = (m) => /^\S+@\S+\.\S+$/.test(m.trim());
function mailRows() {
  const m = N.mail, does = (text, fn) => () => doing(text, fn);
  if (!can.mail && !m) return [h("h4", {}, "Recovery email"), h("p", { class: "note" }, "Getting back in by email is not switched on for Joydrome yet. Keep your recovery code safe until then.")];
  if (!m) return [h("h4", {}, "Recovery email"), h("p", { class: "note" }, "If you forget your password, a link to choose a new one is sent here. Only you see the address. The email service keeps a key that can open your account, so whoever runs Joydrome's email could use it too."),
    h("div", { class: "entry" }, h("input", { type: "text", "data-key": "rm-in", placeholder: "you@example.com", "aria-label": "Recovery email", autocomplete: "off", spellcheck: "false", value: mailTyped, oninput: (e) => { mailTyped = e.target.value; } }),
      h("button", { class: "main", "data-key": "rm-go", disabled: !!busy, onclick: does("Sending", async () => { const email = mailTyped.trim(); if (!goodMail(email)) throw new Error("That does not look like an email address."); const r = await mailAsk("protect", { email }); N.mail = { addr: email, pass: r.pass, ok: false }; mailTyped = ""; await saveNets(); toast("Look in your email and click the link"); }) }, busy || "Add"))];
  return [h("h4", {}, "Recovery email"), h("p", {}, h("strong", {}, m.addr), m.ok ? ". If you forget your password, the link goes here." : ". Not confirmed yet. Click the link in the email, then press the button. Look in the spam folder too."),
    h("div", { class: "row" }, !m.ok && h("button", { class: "main", "data-key": "rm-check", disabled: !!busy, onclick: does("Checking", async () => { const r = await mailAsk("check", { email: m.addr, pass: m.pass, secret: `${A.name}|${recoveryCode(A)}` }); if (!r.ok) throw new Error("Not confirmed yet. Open the email and click the link first."); m.ok = true; await saveNets(); toast("Your recovery email is ready"); }) }, busy || "I clicked the link"),
      !m.ok && h("button", { "data-key": "rm-again", disabled: !!busy, onclick: does("Sending", async () => { await mailAsk("again", { email: m.addr, pass: m.pass }); toast("Sent again"); }) }, "Send it again"),
      careful("rm-off", m.ok ? "Remove it" : "Use another email", "Press again to remove it", does("Removing", dropMail), "quiet"))];
}
async function dropMail() { if (!N.mail) return; await mailAsk("undo", { email: N.mail.addr, pass: N.mail.pass }); delete N.mail; await saveNets(); toast("Removed"); }
// The Forgot password page, by email. Gives null when only the code can help.
function mailForgot() {
  if (!can.mail) return null;
  const way = h("div", { class: "row seg" }, h("button", { class: mailWay ? "main" : "quiet", "data-key": "fw-mail", onclick: () => { mailWay = true; repaintLink(); } }, "By email"), h("button", { class: mailWay ? "quiet" : "main", "data-key": "fw-code", onclick: () => { mailWay = false; repaintLink(); } }, "With my recovery code"));
  if (!mailWay) return [way];
  const input = (key, type, label_, value, set, go) => (type === "password" ? secretBox : (x) => x)(h("input", { type, "data-key": key, placeholder: label_, "aria-label": label_, autocomplete: "off", spellcheck: "false", value, oninput: (e) => set(e.target.value), onkeydown: (e) => { if (e.key === "Enter") go(); } }));
  const ask = () => doing("Sending", async () => { if (!goodMail(mailTyped)) throw new Error("That does not look like an email address."); await mailAsk("forgot", { email: mailTyped }); mailSent = true; toast("If that email protects an account, a link is on its way"); });
  const open_ = () => doing("Signing in", async () => {
    const pass = mailShort ? mailNew : mailPass, bad = passProblem(pass);
    if (bad) { const first = !mailShort; mailShort = true; throw new Error(first ? "That one is too short for Joydrome. Choose a longer password in the new box." : bad); }
    const r = mailOpened && mailOpened.mail === mailTyped.trim() ? mailOpened : (mailOpened = Object.assign(await mailAsk("open", { email: mailTyped, pass: mailPass }), { mail: mailTyped.trim() })), at = String(r.secret).lastIndexOf("|");
    if (at < 1) throw new Error("That email was never confirmed for an account. Use your recovery code instead.");
    await become(await recoverAccount(r.secret.slice(0, at), r.secret.slice(at + 1), pass)); dropPlayer(A.pk); await afterSignIn(false);
    N.mail = { addr: mailTyped.trim(), pass: r.pass, ok: true }; await saveNets(); mailOpened = null; mailPass = mailNew = ""; mailSent = mailShort = false; acView = "in"; toast(`Welcome back, ${A.name}. Your new password works now.`);
  });
  return [way, field("Your recovery email", "The one you added on your Account page", input("fm-mail", "text", "Email", mailTyped, (v) => { mailTyped = v; }, mailSent ? open_ : ask)),
    h("div", { class: "row" }, h("button", { class: mailSent ? "" : "main", "data-key": "fm-send", disabled: !!busy, onclick: ask }, busy || (mailSent ? "Send another link" : "Send me the link"))),
    mailSent && h("p", { class: "note", style: "margin-top:16px" }, "Click the link in the email and choose a new password of at least 10 characters. Then type it here."),
    mailSent && field("The password you just chose", null, input("fm-pass", "password", "New password", mailPass, (v) => { mailPass = v; }, open_)), mailShort && field("A longer password for Joydrome", "At least 10 characters", input("fm-new", "password", "Longer password", mailNew, (v) => { mailNew = v; }, open_)),
    mailSent && h("div", { class: "row" }, h("button", { class: "main", "data-key": "fm-go", disabled: !!busy, onclick: open_ }, busy || "Sign in"))];
}
let mailOpened = null;
