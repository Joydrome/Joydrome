"use strict";
/* Online play for the newer consoles, each the way its engine can do it.

   PS3       the network the makers of RPCS3 run in place of Sony's (rpcn.go)
   Xbox 360  the engine finds other Joydrome players by itself; it needs a name
   Xbox      system link: friends in one room are joined as if by a cable (link.go) */

let N = {};                  // data/nets.json: { ps3: {name, key, token, ok}, tag, psn, xbl, changedAt }
let netTab = "me";
let people = null, peopleAt = 0, peopleNote = "", ps3Busy = "", ps3View = "up";
let nName = "", nPass = "", nMail = "", nCode = "", nFriend = "";

const PS3_NAME = /^[A-Za-z0-9_-]{3,16}$/, TAG = /^(?=.{1,15}$)[A-Za-z][A-Za-z0-9]*( [A-Za-z0-9]+)*$/;
const ps3Me = () => (N.ps3 && N.ps3.ok ? N.ps3 : null);
const tidyTag = (t) => clean(t).replace(/[^A-Za-z0-9 ]/g, "").replace(/ +/g, " ").replace(/^[^A-Za-z]+/, "").slice(0, 15).trim();
const myTag = () => N.tag || (A && tidyTag(A.name)) || "";
const repaintNets = () => { if (page === "nets" && layers.length) layers.at(-1).render(); };

async function loadNets() { people = null; peopleAt = 0; peopleNote = ""; try { N = await api("/api/doc/nets"); } catch { N = {}; } }
async function saveNets() { N.changedAt = Date.now(); await api("/api/doc/nets", N, "PUT"); shareStatus(); if (A) syncSoon(); repaintNets(); }
// The newest version wins, whichever computer it was changed on.
async function swapNets(acc, mine, still) {
  const there = await getJSON(acc, "nets"); still();
  if (there && (there.changedAt || 0) > (mine.changedAt || 0)) return there;
  if (mine.changedAt && (!there || mine.changedAt > (there.changedAt || 0))) await putJSON(acc, "nets", clone(mine));
  return mine;
}
// What the person who starts a game brings to its network.
async function onlineFor(sys, as, name) {
  if (sys !== "ps3" && sys !== "x360" || as === "guest") return {};
  let n = N;
  if (as) try { n = await api("/api/doc/nets?as=" + as); } catch { n = {}; }
  if (sys === "x360") return { tag: n.tag || tidyTag(name) || "Player" };
  return n.ps3 && n.ps3.ok ? { ps3: { name: n.ps3.name, key: n.ps3.key, token: n.ps3.token }, options: { rpcs3_network_enabled: "enabled", rpcs3_psn_status: "rpcn", rpcs3_show_rpcn_popups: "enabled" } } : {};
}
// The names friends see next to yours.
const myNames = () => ({ ps3: ps3Me() ? N.ps3.name : "", x360: N.tag || "", psn: N.psn || "", xbl: N.xbl || "" });
function readNames(n) {
  const s = (v, max) => (typeof v === "string" ? [...clean(v)].slice(0, max).join("") : "");
  return n && typeof n === "object" ? { ps3: PS3_NAME.test(n.ps3) ? n.ps3 : "", x360: TAG.test(n.x360) ? n.x360 : "", psn: s(n.psn, 40), xbl: s(n.xbl, 40) } : null;
}
const NAME_LABELS = [["ps3", "PS3 online in Joydrome"], ["x360", "Xbox 360 in Joydrome"], ["psn", "PlayStation"], ["xbl", "Xbox"]];
const nameTags = (n) => { const l = NAME_LABELS.filter(([k]) => n && n[k]); return l.length ? h("dl", { class: "tags" }, l.map(([k, t]) => [h("dt", {}, t), h("dd", {}, n[k])]).flat()) : null; };

/* ---------- PS3 ---------- */
const ps3Ask = (what, body) => api("/api/ps3net/" + what, body);
function ps3Do(text, fn) {
  if (ps3Busy) return;
  ps3Busy = text; repaintNets();
  fn().catch((e) => toast(e.message, true)).finally(() => { ps3Busy = ""; repaintNets(); });
}
const inPS3Game = () => !!(playing && playing.game.system === "ps3");
const mine3 = () => ({ name: N.ps3.name, key: N.ps3.key, token: N.ps3.token });
async function lookPeople() {
  if (!ps3Me() || inPS3Game() || ps3Busy || Date.now() - peopleAt < 30000) return;
  peopleAt = Date.now(); ps3Busy = "Looking who is there"; repaintNets();
  try { people = (await ps3Ask("login", mine3())).people; peopleNote = ""; } catch (e) { peopleNote = e.message; }
  ps3Busy = ""; repaintNets();
}
function ps3Friend(name, add) {
  name = name.trim();
  if (!name) return;
  if (inPS3Game()) return toast("Your PS3 account is in use by the game. Do this after you quit.", true);
  ps3Do(add ? "Adding " + name : "Removing " + name, async () => {
    people = (await ps3Ask(add ? "add" : "remove", Object.assign(mine3(), { friend: name }))).people; peopleAt = Date.now(); peopleNote = "";
    if (add) nFriend = "";
    toast(!add ? `${name} is off your PS3 friends` : people.friends.some((f) => f.name.toLowerCase() === name.toLowerCase()) ? `You and ${name} are PS3 friends now` : `PS3 friend request sent to ${name}`);
  });
}
function netInput(key, type, label_, value, set, enter, first) {
  return (type === "password" ? secretBox : key === "n3-code" ? capitals : (x) => x)(h("input", { type, "data-key": key, "data-first": !!first, value, placeholder: label_, "aria-label": label_, autocomplete: "off", spellcheck: "false", oninput: (e) => set(e.target.value), onkeydown: (e) => { if (e.key === "Enter") enter(); } }));
}
function ps3Page() {
  if (ps3Me()) return ps3Home();
  const wait = N.ps3 && !N.ps3.ok, view = wait && ps3View !== "forgot" && ps3View !== "reset" ? "code" : ps3View;
  const finish = async (body) => {
    const r = await ps3Ask("login", body);
    N.ps3 = { name: r.name, key: r.key, token: r.token, ok: true }; people = r.people; peopleAt = Date.now(); peopleNote = "";
    nPass = nCode = nMail = ""; ps3View = "in";
    await saveNets(); toast(`${r.name} is signed in to PS3 online`); renderMe();
  };
  const go = () => {
    if (view === "code") return ps3Do("Signing in", () => finish(Object.assign(mine3(), { token: nCode })));
    if (!nName.trim() || (view !== "forgot" && !nPass) || ((view === "up" || view === "forgot") && !nMail.trim()) || (view === "reset" && !nCode.trim())) return toast("Fill in every box first", true);
    if ((view === "up" || view === "in") && nName.includes("@")) { nPass = ""; repaintNets(); return toast("That looks like your PlayStation sign-in. It does not work here, and nothing was sent. RPCN names have no @ in them.", true); }
    if (view === "up") return ps3Do("Creating the account", async () => {
      const r = await ps3Ask("create", { name: nName, pass: nPass, email: nMail });
      N.ps3 = { name: r.name, key: r.key, token: "", ok: false }; nPass = "";
      await saveNets(); toast("Account made. Look in your email for the code.");
    });
    if (view === "in") return ps3Do("Signing in", () => finish({ name: nName, pass: nPass, token: nCode }));
    if (view === "forgot") return ps3Do("Sending the email", async () => { await ps3Ask("forgot", { name: nName, email: nMail }); ps3View = "reset"; nPass = nCode = ""; toast("Look in your email for the reset code."); });
    ps3Do("Setting the password", async () => { await ps3Ask("reset", { name: nName, pass: nPass, token: nCode }); if (N.ps3) { delete N.ps3; await saveNets(); } ps3View = "in"; nPass = nCode = ""; toast("Password set. Sign in with it and the code from your very first email."); });
  };
  const F_ = {
    name: field("RPCN username", view === "up" ? "3 to 16 letters, numbers, - or _. Other players see it." : null, netInput("n3-name", "text", "RPCN username", nName, (v) => { nName = v; }, go, true)),
    pass: field(view === "reset" ? "New RPCN password" : "RPCN password", view === "in" ? "Not your PlayStation password" : "Use one you use nowhere else", netInput("n3-pass", "password", "RPCN password", nPass, (v) => { nPass = v; }, go)),
    mail: field("Email", view === "up" ? "The network sends your code here" : "The one you signed up with", netInput("n3-mail", "text", "Email", nMail, (v) => { nMail = v; }, go)),
    code: field("Code from the email", "16 letters and numbers", netInput("n3-code", "text", "Code", nCode, (v) => { nCode = v; }, go, view === "code")),
  };
  const act = { up: "Create RPCN account", in: "Sign in to RPCN", code: "Finish signing in", forgot: "Send me a reset code", reset: "Set the new password" }[view];
  const tab_ = (v, t) => h("button", { class: view === v || (v === "forgot" && view === "reset") ? "main" : "quiet", "data-key": "n3-v-" + v, onclick: () => { ps3View = v; repaintNets(); } }, t);
  return [
    view === "code" ? h("p", { class: "note" }, `Almost there. The network sent a code to your email for ${N.ps3.name}. If it is not there in a few minutes, look in the spam folder.`)
      : h("p", { class: "note" }, h("strong", {}, "This is not your PlayStation account. "), "PS3 games in Joydrome go online through RPCN, a free network run by fans. Sony does not let emulators onto the real PlayStation Network. Make a new RPCN account here, and never type your PlayStation password."),
    view !== "code" && h("div", { class: "row seg" }, tab_("up", "New RPCN account"), tab_("in", "I have an RPCN account"), tab_("forgot", "Forgot password")),
    ...{ up: ["name", "pass", "mail"], in: ["name", "pass", "code"], code: ["code"], forgot: ["name", "mail"], reset: ["name", "code", "pass"] }[view].map((k) => F_[k]),
    h("div", { class: "row", style: "margin-top:14px" }, h("button", { class: "main", "data-key": "n3-go", disabled: !!ps3Busy, onclick: go }, ps3Busy || act),
      view === "code" && h("button", { "data-key": "n3-again", disabled: !!ps3Busy, onclick: () => ps3Do("Sending it again", async () => { await ps3Ask("resend", mine3()); toast("Sent again. Look in your email."); }) }, "Send it again"),
      view === "code" && h("button", { class: "quiet", "data-key": "n3-other", disabled: !!ps3Busy, onclick: guard(async () => { delete N.ps3; ps3View = "in"; nCode = ""; await saveNets(); }) }, "Use another account")),
  ];
}
function ps3Home() {
  setTimeout(lookPeople, 0);
  const row = (key, name, note, on, ...b) => h("li", { "data-key": "r-" + key }, h("span", { class: "face" + (on ? " on" : "") }, name[0].toUpperCase()), h("span", {}, h("strong", {}, name), h("small", {}, note)), h("div", { class: "row" }, b));
  const btn = (key, text, name, add, cls) => h("button", { class: cls || "", "data-key": key, disabled: !!ps3Busy, onclick: () => ps3Friend(name, add) }, text);
  const p = people || { friends: [], sent: [], received: [] }, low = (l) => new Set(l.map((x) => (x.name || x).toLowerCase()));
  const known = new Set([...low(p.friends), ...low(p.sent), ...low(p.received), N.ps3.name.toLowerCase()]);
  const pals = friends().filter((f) => f.status === "friend" && f.net && f.net.ps3 && !known.has(f.net.ps3.toLowerCase()));
  return [
    h("p", { class: "note" }, `Signed in as ${N.ps3.name}. PS3 games you start go online with this name, and invites show up inside the game.`),
    inPS3Game() ? h("p", {}, "The game is using your account right now. Your friends list is back here when you quit.") : [
      p.received.length > 0 && h("h4", {}, "Want to be friends"),
      p.received.length > 0 && h("ul", { class: "people" }, p.received.map((n) => row("in-" + n, n, "Sent you a request", false, btn("n3-yes-" + n, "Accept", n, true, "main"), btn("n3-no-" + n, "Refuse", n, false)))),
      pals.length > 0 && h("h4", {}, "Joydrome friends you can add"),
      pals.length > 0 && h("ul", { class: "people" }, pals.map((f) => row("pal-" + f.code, f.name, `${f.net.ps3} on PS3`, !!f.live, btn("n3-pal-" + f.code, "Add on PS3", f.net.ps3, true, "main")))),
      h("h4", {}, "PS3 friends"),
      peopleNote ? h("p", {}, peopleNote) : !people ? h("p", {}, "Looking who is there.") : !p.friends.length && !p.sent.length ? h("p", {}, "Nobody yet. Add a friend by their PS3 username.") : null,
      (p.friends.length > 0 || p.sent.length > 0) && h("ul", { class: "people" }, [...p.friends].sort((a, b) => b.online - a.online || a.name.localeCompare(b.name)).map((f) => row("fr-" + f.name, f.name, f.online ? (f.game ? "Playing " + f.game : "Online") : "Offline", f.online, btn("n3-rm-" + f.name, "Remove", f.name, false, "quiet"))),
        p.sent.map((n) => row("out-" + n, n, "Has not answered yet", false, btn("n3-un-" + n, "Cancel", n, false, "quiet")))),
      h("div", { class: "entry", style: "margin-top:14px" }, netInput("n3-add", "text", "Their PS3 username", nFriend, (v) => { nFriend = v; }, () => ps3Friend(nFriend, true)),
        h("button", { class: "main", "data-key": "n3-addgo", disabled: !!ps3Busy, onclick: () => ps3Friend(nFriend, true) }, ps3Busy || "Add friend"))].flat(),
    h("div", { class: "row", style: "margin-top:14px" },
      !inPS3Game() && h("button", { "data-key": "n3-look", "data-first": true, disabled: !!ps3Busy, onclick: () => { peopleAt = 0; lookPeople(); } }, "Look again"),
      h("button", { class: "quiet", "data-key": "n3-out", disabled: !!ps3Busy || inPS3Game(), onclick: guard(async () => { nName = N.ps3.name; delete N.ps3; people = null; ps3View = "in"; await saveNets(); toast("Signed out of PS3 online"); }) }, "Sign out")),
    h("p", { class: "note", style: "margin-top:14px" }, "You both need your own copy of the game, in the same version. Many PS3 games work online this way, but not all of them. For the others, start the game and invite your friend from the pause menu: they join over Joydrome itself."),
  ].flat();
}
const ownName = (key, label_, note, prop) => field(label_, note, h("input", { type: "text", "data-key": key, value: N[prop] || "", placeholder: "Not shown", spellcheck: "false", autocomplete: "off", onchange: guard(async (e) => { const v = clean(e.target.value); if (v === (N[prop] || "")) return; N[prop] = v; await saveNets(); toast(v ? "Your friends can see it now" : "Not shown any more"); }) }));

/* ---------- Xbox 360 ---------- */
function x360Page() {
  const pals = friends().filter((f) => f.status === "friend" && f.net && f.net.x360);
  return [
    h("p", { class: "note" }, "Xbox 360 games find other players who use the same free engine, directly from computer to computer, in place of Xbox Live. Nothing to sign in to: pick Xbox Live in the game's own menu, then find or make a match there."),
    field("Your gamertag", "Up to 15 letters and numbers, starting with a letter", h("input", { type: "text", "data-key": "nx-tag", "data-first": true, value: myTag(), placeholder: "Gamertag", spellcheck: "false", autocomplete: "off", onchange: guard(async (e) => {
      const v = clean(e.target.value).replace(/ +/g, " ");
      if (v === myTag()) return;
      if (v && !TAG.test(v)) { toast("A gamertag has up to 15 letters and numbers and starts with a letter.", true); return; }
      N.tag = v; await saveNets(); toast(v ? `Your gamertag is ${v}` : "Your gamertag is your Joydrome name again");
    }) })),
    h("p", { class: "note" }, "The engine makes your Xbox 360 profile the first time you start a game, with this name. A profile that is there already keeps its old name, so its saves stay safe."),
    pals.length > 0 && h("h4", {}, "Your friends' gamertags"),
    pals.length > 0 && h("ul", { class: "people" }, pals.map((f) => h("li", {}, h("span", { class: "face" + (f.live ? " on" : "") }, f.net.x360[0].toUpperCase()), h("span", {}, h("strong", {}, f.net.x360), h("small", {}, f.name + (f.live && f.live.info && f.live.info.game ? `, playing ${f.live.info.game}` : f.live ? ", online" : ", offline")))))),
    h("p", { class: "note", style: "margin-top:14px" }, "You both need your own copy of the game. This is new in the engine, so some games connect and others do not. For those, invite your friend from the pause menu: they join over Joydrome itself."),
  ];
}

/* ---------- original Xbox: system link rooms ---------- */
let L = null;               // { id, host (null when it is you), game, title, invited: code -> ticket, out: code -> connection, macs, ws }
const lanFrom = new Map();  // code -> an invitation to their room
const ROOM = 8, MAX_FRAME = 2048;
const lanSay = (code) => (L.out.has(code) && L.out.get(code).open ? "In the room" : L.invited.has(code) ? "Invited" : "Online");
const repaintRoom = () => { for (const l of layers) l.render(); };

function openRoom(g) {
  if (!L || L.host || L.game !== g.id) { closeRoom(); L = { id: crypto.randomUUID(), host: null, game: g.id, title: g.title, invited: new Map(), out: new Map(), macs: new Map(), ws: null }; }
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, roomPanel(),
    L && h("div", { class: "row", style: "margin-top:16px" },
      mode === "browse" && h("button", { class: "main", "data-first": true, "data-key": "lan-go", onclick: () => { layer.close(); chooseGame(gameById(L.game)); } }, "Start game"),
      h("button", { "data-key": "lan-end", onclick: () => { closeRoom(); layer.close(); toast("The room is closed"); } }, "Close the room"),
      h("button", { class: "quiet", "data-key": "lan-back", onclick: () => layer.close() }, "Back")))));
}
// The same for someone who is in a friend's room.
function openRoomInGame() {
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, roomPanel(), h("div", { class: "row", style: "margin-top:16px" },
    L && mode === "browse" && h("button", { class: "main", "data-first": true, "data-key": "lan-go", onclick: () => { layer.close(); chooseGame(gameById(L.game)); } }, "Start game"),
    h("button", { "data-key": "lan-leave", onclick: () => { closeRoom(); layer.close(); } }, "Leave the room"), h("button", { class: "quiet", "data-key": "lan-back", onclick: () => layer.close() }, "Back")))));
}
function roomPanel() {
  if (!L) return [h("h3", {}, "System link"), h("p", { class: "note" }, "The room is closed.")];
  const out = [h("h3", {}, "System link: " + L.title)];
  if (L.host) return [...out, h("p", { class: "note" }, `You are in ${nameOf(L.host)}'s room. ${linked() ? "The cable is connected." : "Connecting."} Choose System Link in the game's own menu.`)];
  out.push(h("p", { class: "note" }, "Joins your Xbox to your friends' as if with a cable. Everyone starts the same game on their own Joydrome, then chooses System Link in its menu: one makes the match, the others join it."));
  if (!A || !prefs.online) return [...out, h("button", { class: "main", "data-key": "lan-on", onclick: () => openSettings(A ? "online" : "account") }, A ? "Go online" : "Create a Joydrome account first")];
  const list = friends().filter((f) => f.status === "friend" && f.live);
  return [...out, list.length ? h("ul", { class: "people" }, list.map((f) => h("li", {}, face(f.code, f.name, true), h("span", {}, h("strong", {}, f.name), h("small", {}, lanSay(f.code))),
    h("div", { class: "row" }, h("button", { class: L.invited.has(f.code) ? "quiet" : "main", "data-key": "lan-" + f.code, onclick: () => (L.invited.has(f.code) ? lanDrop(f.code) : lanInvite(f.code)) }, L.out.has(f.code) ? "Take out" : L.invited.has(f.code) ? "Cancel" : "Invite")))))
    : h("p", {}, friendCount() ? "None of your friends are online right now." : "Add a friend first, from Friends on the home menu.")];
}
const linked = () => !!L && [...L.out.values()].some((c) => c.open);
function lanInvite(code) {
  if (L.invited.size >= ROOM - 1) return toast(`A room has space for ${ROOM} consoles`, true);
  const ticket = nonce(); L.invited.set(code, ticket);
  tell(code, { t: "lan", id: L.id, ticket, title: L.title, serial: gameById(L.game).serial || "" });
  repaintRoom();
}
function lanDrop(code, byThem) {
  if (!L) return;
  L.invited.delete(code); const c = L.out.get(code); L.out.delete(code); if (c) c.close();
  if (!byThem) tell(code, { t: "lan-end", id: L.id });
  repaintRoom();
}
function closeRoom(quiet) {
  if (!L) return;
  const was = L; L = null;
  for (const code of was.host ? [was.host] : was.invited.keys()) if (!quiet) tell(code, { t: was.host ? "lan-leave" : "lan-end", id: was.id });
  setTimeout(() => { for (const c of was.out.values()) c.close(); }, 300);
  if (was.ws) was.ws.close();
  repaintRoom();
}
// Messages about rooms that come in from friends.
function lanMessage(code, m) {
  if (m.t === "lan") {
    if (typeof m.ticket !== "string" || typeof m.id !== "string") return;
    lanFrom.set(code, { id: m.id, ticket: m.ticket, title: clean(m.title), serial: clean(m.serial) }); render();
    notify("link-" + code, code, `${nameOf(code)} invited you to system link`, clean(m.title), () => { if (mode === "browse") openLanInvite(code); else toast("Finish this game first, then open it again", true); }, "Join");
    if (mode === "browse" && !S.running && !layers.length) openLanInvite(code);
  } else if (m.t === "lan-end") {
    const i = lanFrom.get(code); if (i && i.id === m.id) lanFrom.delete(code); unnotify("link-" + code);
    if (L && L.host === code && L.id === m.id) { closeRoom(true); toast(`${nameOf(code)} closed the system link room`); }
    render();
  } else if (m.t === "lan-leave" && L && !L.host && L.id === m.id && L.invited.has(code)) { lanDrop(code, true); toast(`${nameOf(code)} left the system link room`); }
}
const plain = (t) => t.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]/g, "");
function openLanInvite(code) {
  const i = lanFrom.get(code);
  if (!i) return;
  const all = S.games.filter((g) => g.system === "xbox"), same = all.filter((g) => (i.serial && g.serial === i.serial) || plain(g.title) === plain(i.title));
  openLayer((layer) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, `${nameOf(code)} invited you to system link`),
    h("p", { class: "note" }, all.length ? `They are starting ${i.title}. You play on your own Xbox here, so start the same game.` : `They are starting ${i.title}. You need your own copy of the game for this. Add it to Joydrome, then join from Friends.`),
    h("div", { class: "menu" }, (same.length ? same : all).map((g, n) => h("button", { class: n ? "" : "main", "data-first": !n, "data-key": "lj-" + g.id, onclick: () => { layer.close(); lanJoin(code, g); } }, `Join with ${g.title}`)),
      h("button", { class: "quiet", "data-first": !all.length, "data-key": "lj-no", onclick: () => layer.close() }, "Not now")))));
}
function lanJoin(code, g) {
  const i = lanFrom.get(code);
  if (!i || !live_.has(code)) return toast(`${nameOf(code)}'s room is not there any more`, true);
  closeRoom(); lanFrom.delete(code);
  L = { id: i.id, host: code, ticket: i.ticket, game: g.id, title: g.title, invited: new Map(), out: new Map(), macs: new Map(), ws: null };
  lanDial(); chooseGame(g);
}
function lanDial() {
  const room = L, l = room && live_.get(room.host);
  if (!l || !peer) return;
  const c = peer.connect(l.conn.peer, { label: "lan", metadata: { ticket: room.ticket }, reliable: false, serialization: "raw" });
  if (!c) return;
  room.out.set(room.host, c);
  c.on("open", () => { if (L === room) { toast(`Connected to ${nameOf(room.host)}'s Xbox`); repaintRoom(); } });
  lanWire(c, room, () => { room.out.delete(room.host); setTimeout(() => { if (L === room && !room.out.size) lanDial(); }, 3000); });
}
// The ticket was sent over a connection where the friend had proved who they are.
function lanGreet(c) {
  const m = /^playdeck4-([0-9a-f]{64})-\d$/.exec(c.peer), code = m && m[1];
  if (!L || L.host || !isFriend(code) || !L.invited.has(code) || !c.metadata || c.metadata.ticket !== L.invited.get(code)) { c.close(); return; }
  const room = L, was = room.out.get(code);
  room.out.set(code, c); if (was) was.close();
  c.on("open", () => { if (L === room) { toast(`${nameOf(code)} is in the system link room`); repaintRoom(); } });
  lanWire(c, room, () => { if (room.out.get(code) === c) room.out.delete(code); if (L === room) repaintRoom(); });
}
function lanWire(c, room, gone) {
  c.on("data", (d) => { if (L === room && d instanceof ArrayBuffer) lanPass(c, new Uint8Array(d)); });
  c.on("close", gone); c.on("error", () => {});
}
// Works like a network switch: it learns which console is behind which
// connection, and only sends to everyone what is meant for everyone.
const MAC = (f, at) => String.fromCharCode(...f.subarray(at, at + 6));
function lanPass(from, f) {
  if (!L || f.length < 14 || f.length > MAX_FRAME) return;
  if (!(f[6] & 1)) { if (L.macs.size > 64) L.macs.clear(); L.macs.set(MAC(f, 6), from); }
  const all = [null, ...L.out.values()], known = f[0] & 1 ? undefined : L.macs.get(MAC(f, 0));
  for (const to of known !== undefined && all.includes(known) ? [known] : all) {
    if (to === from) continue;
    if (to) { if (to.open && !(to.dataChannel && to.dataChannel.bufferedAmount > 262144)) to.send(f.slice().buffer); }
    else if (L.ws && L.ws.readyState === 1) { const b = new Uint8Array(f.length + 1); b[0] = 112; b.set(f, 1); L.ws.send(b); }
  }
}
// Plugs the Xbox that is about to start into the room.
async function lanPlug() {
  const room = L, ws = new WebSocket("ws://" + location.host + "/link");
  ws.binaryType = "arraybuffer";
  await new Promise((ok, no) => {
    ws.onmessage = (e) => { const b = new Uint8Array(e.data); if (b[0] === 114) ok(); else no(new Error(new TextDecoder().decode(b.subarray(1)))); };
    ws.onclose = ws.onerror = () => no(new Error("The system link could not be opened."));
  });
  ws.onmessage = (e) => { const b = new Uint8Array(e.data); if (b[0] === 112) lanPass(null, b.subarray(1)); };
  ws.onclose = ws.onerror = null;
  room.ws = ws;
}
const lanGame = (g) => !!(L && L.game === g.id);
function xboxPage() {
  const games = S.games.filter((g) => g.system === "xbox");
  return [
    h("p", { class: "note" }, "Original Xbox games that have System Link can be played with friends anywhere. Make a room for a game, invite your Joydrome friends, and it is as if your consoles were joined by a cable. There is no account to make."),
    L && h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "nb-room", onclick: () => { if (L) L.host ? openRoomInGame() : openRoom(gameById(L.game)); } }, `Open room: ${L.title}`)),
    h("h4", {}, "Make a room"),
    games.length ? h("div", { class: "menu" }, games.map((g) => h("button", { "data-key": "nb-" + g.id, disabled: mode !== "browse", onclick: () => openRoom(g) }, g.title))) : h("p", {}, "Add an Xbox game first. Its rooms are made here."),
    h("p", { class: "note", style: "margin-top:14px" }, "Games that only have Xbox Live, and no System Link, cannot be joined this way. For those, start the game and invite your friend from the pause menu: they join over Joydrome itself."),
  ];
}

/* ---------- the page ---------- */
function netsPage() {
  const tab_ = (v, t) => h("button", { class: netTab === v ? "main" : "quiet", "data-key": "nt-" + v, onclick: () => { netTab = v; repaintNets(); } }, t);
  return [h("h3", {}, "PlayStation and Xbox"), h("div", { class: "row seg" }, tab_("me", "My accounts"), tab_("ps3", "PS3 online"), tab_("x360", "Xbox 360 online"), tab_("xbox", "Xbox system link")),
    h("div", { "data-key": "net-" + netTab, class: "netpage" }, { me: myAccountsPage, ps3: ps3Page, x360: x360Page, xbox: xboxPage }[netTab]())];
}
const hasOnline = (sys) => sys === "ps3" || sys === "x360" || sys === "xbox";
function openOnline(g) { if (g.system === "xbox") return openRoom(g); netTab = g.system; openSettings("nets"); }
