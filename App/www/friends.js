"use strict";
/* Friends: found by their username, seen when they are here, invited into a game. The same friends as on Windows
   and in the browser (web/friends.js), and the same way of reaching them: requests wait on the account storage,
   and while two friends have Joydrome open their devices talk directly. There is no chat in this version.
   © 2026 Alier Vega-Morales. All rights reserved. */
const Pals = (() => {
  const PRE = "playdeck4-", GOOD = /^[0-9a-f]{64}$/, live = new Map(), invites = new Map(), asks = new Set(), waiting = []; // waiting: who gets an invitation once the game is open
  const safely = (f) => async (...a) => { try { return await f(...a); } catch (e) { toast(e.message); } };
  let F = {}, me = null, peer = null, state = "off", slot = 1, beat = 0, timer = 0, syncing_ = null;
  const say = (n) => okName(clean(n)).slice(0, 20) || "Player", nameOf = (c) => (F[c] ? say(F[c].name) : "Somebody"), is = (c) => !!F[c] && F[c].status === "friend", all = () => Object.entries(F).filter(([, f]) => ["friend", "sent", "incoming"].includes(f.status)), here = () => all().filter(([c, f]) => f.status === "friend" && live.has(c));
  const game = (m) => GAMES.find((g) => g.slug === m), draw = () => { badge(); for (const s of sheets) if (s.pals && !s.el.contains(typing())) s.draw(); }, typing = () => (document.activeElement && document.activeElement.tagName === "INPUT" ? document.activeElement : null);
  const badge = () => { const n = all().filter(([, f]) => f.status === "incoming").length + invites.size, e = $("#pals"); e.textContent = n ? `Friends, ${n} new` : here().length ? `Friends, ${here().length} online` : "Friends"; e.classList.toggle("new", n > 0); };

  /* ---- the list, kept with the account ---- */
  const keep = () => disk.set("pals", JSON.stringify({ who: me && me.pk, friends: F })), set = (c, name, status) => { F[c] = Object.assign({}, F[c] && F[c].net ? { net: F[c].net } : {}, { name, status, at: Date.now() }); keep(); draw(); clearTimeout(timer); timer = setTimeout(sync, 1500); };
  const flat = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, o[k].name, o[k].status, o[k].at]));
  function merge(a, b) { const out = Object.assign({}, a); for (const [k, f] of Object.entries(b || {})) if (GOOD.test(k) && f && (!out[k] || (f.at || 0) > (out[k].at || 0))) out[k] = f; return out; }
  const sync = () => syncing_ || (syncing_ = (async () => { const m = me; if (!m) return; try { await Acct.reachable(); const there = (await Acct.getJSON(m, "friends")) || {}; if (me !== m) return; const both = merge(F, there); if (flat(both) !== flat(F)) { F = both; keep(); draw(); dial(); } if (flat(both) !== flat(there)) await Acct.putJSON(m, "friends", both); } catch (e) { console.warn("friends:", e.message); } })().finally(() => { syncing_ = null; }));
  // Requests, answers and goodbyes. They also arrive when they were sent while nobody was here.
  function heard(n) {
    const f = F[n.from]; if (!me || n.from === me.pk || (f && n.at <= f.at) || !/^[A-Za-z0-9._-]{3,20}$/.test(n.name)) return;
    if (n.type === "request") { if (f && f.status === "blocked") return; if (f && (f.status === "sent" || f.status === "friend")) return befriend(n.from, n.name, f.status === "friend"); if (all().filter(([, x]) => x.status === "incoming").length >= 50) return; set(n.from, n.name, "incoming"); notice(`${say(n.name)} wants to be friends`, "Answer", () => open()); }
    else if (n.type === "accept" && f && f.status === "sent") befriend(n.from, n.name, false, true); else if (n.type === "remove" && f && f.status !== "blocked") { set(n.from, f.name, "gone"); lose(n.from); }
  }
  function befriend(c, name, was, quiet) { set(c, name, "friend"); if (!quiet) Acct.note(c, "accept").catch((e) => toast(e.message)); if (!was) toast(`You and ${say(name)} are friends now`); beat = 0; dial(); }
  async function ask(c, name) { set(c, name, "sent"); try { await Acct.note(c, "request"); toast(`Request sent to ${say(name)}`); } catch (e) { if (F[c] && F[c].status === "sent") set(c, name, "gone"); throw e; } }
  function drop(c, how) { const n = F[c].name; set(c, n, how); if (how === "gone") Acct.note(c, "remove").catch(() => {}); lose(c); }
  function lose(c) { const l = live.get(c); live.delete(c); invites.delete(c); asks.delete(c); if (l) { send(l.conn, { t: "bye" }); setTimeout(() => l.conn.close(), 300); } draw(); }

  /* ---- who is here ---- */
  const send = (c, m) => { if (c && c.open) try { c.send(m); } catch (e) { console.warn(e); } }, tell = (c, m) => { const l = live.get(c); if (l) send(l.conn, m); };
  const mine = () => ({ t: "status", name: me.name, level: 1, phone: true, game: now ? now.g.title : "", system: now ? "web" : "", joinable: !!now, visiting: false, crew: null }), share = () => { if (me) for (const [c] of here()) tell(c, mine()); };
  function goOn() {
    if (peer || !me || document.hidden) return; state = "connecting"; const p = peer = new Peer(`${PRE}${me.pk}-${slot}`, peerOptions());
    p.on("open", () => { state = "online"; beat = 0; dial(); draw(); }); p.on("connection", greet); p.on("call", (c) => c.close());
    p.on("disconnected", () => { if (peer === p) { state = "connecting"; setTimeout(() => { if (peer === p && p.disconnected && !p.destroyed) p.reconnect(); }, 4000); } });
    p.on("error", (e) => { if (e.type === "peer-unavailable" || peer !== p || !["network", "server-error", "socket-error", "socket-closed", "unavailable-id", "invalid-id"].includes(e.type)) return; const full = e.type === "unavailable-id"; if (full) slot = (slot % 3) + 1; peer = null; state = "connecting"; p.destroy(); live.clear(); draw(); setTimeout(goOn, full ? 300 : 10000); });
  }
  function goOff() { for (const l of live.values()) send(l.conn, { t: "bye" }); const p = peer; peer = null; state = "off"; live.clear(); invites.clear(); if (p) setTimeout(() => p.destroy(), 200); draw(); }
  function dial() { if (!peer || state !== "online") return; const s = beat++ % 6 === 0 ? [1, 2, 3] : [1]; for (const [c, f] of all()) if (f.status === "friend" && !live.has(c)) for (const n of s) { const q = peer.connect(`${PRE}${c}-${n}`, { reliable: true, serialization: "json" }); if (q) greet(q); } }
  // Both sides prove who they are before anything else is listened to.
  function greet(conn) {
    const m = /^playdeck4-([0-9a-f]{64})-\d$/.exec(conn.peer), c = m && m[1], mine_ = enc64(random(24)); if (!me || !c || (c !== me.pk && !is(c)) || ["lan", "crew"].includes(conn.label)) return conn.close(); let ok = false;
    const hello = () => send(conn, { t: "hello", nonce: mine_ }), t = setTimeout(() => { if (!ok) conn.close(); }, 20000); if (conn.open) hello(); else conn.on("open", hello);
    conn.on("data", (d) => {
      if (!me || !d || typeof d !== "object" || typeof d.t !== "string") return; if (ok) { const l = live.get(c); if (l) l.seen = Date.now(); return c === me.pk ? 0 : got(c, conn, d); }
      try { if (d.t === "hello") send(conn, { t: "auth", sig: Acct.sign(`playdeck4|${clean(d.nonce)}|${c}|${me.pk}`) }); else if (d.t === "auth") { if (!Acct.check(d.sig, `playdeck4|${mine_}|${me.pk}|${c}`, c)) throw new Error("bad proof"); ok = true; clearTimeout(t); if (c === me.pk) return; const was = live.get(c); live.set(c, { conn, seen: Date.now(), info: was ? was.info : null }); send(conn, mine()); if (!was && !now) toast(`${nameOf(c)} is online`); draw(); } } catch (e) { console.warn("friends: refused", e.message); conn.close(); }
    });
    conn.on("close", () => { clearTimeout(t); const l = live.get(c); if (l && l.conn === conn) { live.delete(c); invites.delete(c); draw(); } }); conn.on("error", () => {});
  }
  function got(c, conn, m) {
    if (!is(c)) return; const l = live.get(c); if (!l) return;
    if (m.t === "bye") { conn.close(); if (l.conn === conn) { live.delete(c); invites.delete(c); draw(); } }
    else if (m.t === "status") { l.info = { game: clean(m.game).slice(0, 60), joinable: !!m.joinable }; draw(); }
    else if (m.t === "invite") { const g = game(clean(m.made)), room = /^[A-Z0-9]{4,8}$/.test(m.room) ? m.room : ""; if (!g || !room) return toast(`${nameOf(c)} invited you to a game that is not in this app`); invites.set(c, { g, room }); draw(); notice(`${nameOf(c)} invites you to ${g.title}`, "Join", () => join_(c)); }
    else if (m.t === "uninvite") { invites.delete(c); draw(); } else if (m.t === "ask") { if (!now) return tell(c, { t: "busy" }); asks.add(c); draw(); notice(`${nameOf(c)} wants to join your game`, "Let them in", () => invite(c)); } else if (m.t === "busy") toast(`${nameOf(c)} is not in a game any more`);
  }
  setInterval(() => { if (!peer || !me) return; for (const [c, l] of [...live]) if (Date.now() - l.seen > 75000) lose(c); else send(l.conn, { t: "ping" }); dial(); }, 10000);
  document.addEventListener("visibilitychange", () => { if (!me) return; if (document.hidden) goOff(); else { goOn(); sync(); } }); addEventListener("pagehide", () => goOff());

  /* ---- playing together ---- */
  const invitation = (g, r) => ({ t: "invite", title: g.title, system: "web", role: "seat", seat: 2, room: r.code, made: g.slug });
  const invite = safely(async (c, g) => { if (!live.has(c)) return toast(`${nameOf(c)} is not online any more`); asks.delete(c); if (!now) { waiting.push(c); return play(g, { make: true }); } if (!room()) { if (!now.game) return toast("The game is still starting"); toast("Opening your game"); await now.game.make(false, 8); } const r = room(); if (r) { tell(c, invitation(now.g, r)); toast(`Invited ${nameOf(c)}`); } draw(); });
  // The game that was started for somebody is open: they hear about it now. Answers whether there was anybody.
  function opened(g, r) { const l = waiting.splice(0).filter((c) => live.has(c)); for (const c of l) tell(c, invitation(g, r)); if (l.length) setTimeout(() => toast(`Invited ${l.map(nameOf).join(" and ")}. The code is ${r.code}`), 80); return l.length > 0; }
  async function join_(c) { const i = invites.get(c); if (!i) return toast("That invitation is over"); invites.delete(c); while (sheets.length) sheets.at(-1).close(true); if (now) { quit(); await nap(900); } badge(); play(i.g, { code: i.room }); }

  /* ---- the pages ---- */
  function open() {
    if (!me) return sheet((s) => [h("h2", {}, "Friends"), h("p", {}, "With a free Joydrome account you can add friends by their username, see who is online, and invite each other into your games."), h("div", { class: "list" }, line("Sign in or create an account", "", () => { s.close(true); account(); }, true), line("Not now", "", () => s.close()))]);
    if (sheets.some((s) => s.pals === 1)) return; let name = "", found = null, wait = false;
    sheet((s) => {
      s.pals = 1; const rank = ([c, f]) => (f.status === "incoming" ? 0 : invites.has(c) || asks.has(c) ? 1 : live.has(c) ? 2 : f.status === "friend" ? 3 : 4), l = all().sort((a, b) => rank(a) - rank(b) || say(a[1].name).localeCompare(say(b[1].name))), blocked = Object.entries(F).filter(([, f]) => f.status === "blocked");
      const input = h("input", { type: "text", value: name, placeholder: "Their username", "aria-label": "Their username", maxlength: "20", autocomplete: "off", autocorrect: "off", autocapitalize: "none", spellcheck: "false", oninput: (e) => { name = e.target.value; } });
      const look = async () => { name = name.trim(); if (wait || !name) return; input.blur(); wait = true; s.draw(); try { found = (await Acct.claims(name)).filter((p) => p.pk !== me.pk).slice(0, 1); if (!found.length) toast(`Nobody is called ${name}`); } catch (e) { toast(e.message); found = null; } wait = false; if (sheets.includes(s)) s.draw(); }; input.onkeydown = (e) => { if (e.key === "Enter") look(); };
      return [h("h2", {}, "Friends"), h("p", {}, `Your friends can add you as ${me.name}.${state === "online" ? "" : " Connecting."}`),
        l.length > 0 && h("div", { class: "list" }, l.map(([c, f]) => { const i = live.get(c) && live.get(c).info; return h("button", { class: rank([c, f]) < 2 && "go", onclick: () => one(c) }, h("span", {}, say(f.name)), h("small", {}, f.status === "incoming" ? "Wants to be friends" : f.status === "sent" ? "Has not answered yet" : invites.has(c) ? `Invites you to ${invites.get(c).g.title}` : asks.has(c) ? "Wants to join your game" : !live.has(c) ? "Offline" : i && i.game ? `Playing ${i.game}` : "Online")); })),
        h("h3", {}, "Add a friend"), h("div", { class: "entry" }, input, h("button", { disabled: wait, onclick: look }, wait ? "Looking" : "Search")),
        found && found.map((p) => { const st = (F[p.pk] || {}).status; return h("div", { class: "list" }, h("button", { class: "go", disabled: st === "friend" || st === "sent", onclick: safely(async () => { if (st === "incoming") befriend(p.pk, p.name); else await ask(p.pk, p.name); found = null; name = ""; s.draw(); }) }, h("span", {}, say(p.name)), h("small", {}, st === "friend" ? "Your friend" : st === "sent" ? "Request sent" : st === "incoming" ? "Accept their request" : "Send a request"))); }),
        blocked.length > 0 && [h("h3", {}, "Blocked"), h("div", { class: "list" }, blocked.map(([c, f]) => line(say(f.name), "Tap to unblock", () => set(c, f.name, "gone"))))], h("div", { class: "list" }, line("Done", "", () => s.close()))];
    }); sync();
  }
  function one(c) {
    let sure = "";
    sheet((s) => {
      s.pals = 2; const f = F[c], l = live.get(c); if (!f || !["friend", "sent", "incoming"].includes(f.status)) return [h("p", {}, "This person is not on your list any more."), h("div", { class: "list" }, line("Done", "", () => s.close(), true))];
      const twice = (k, a, b, n, fn) => h("button", { class: "bad", onclick: () => { if (sure !== k) { sure = k; return s.draw(); } s.close(); fn(); } }, h("span", {}, sure === k ? b : a), h("small", {}, sure === k ? n : ""));
      return [h("h2", {}, say(f.name)), h("p", {}, f.status === "incoming" ? "Wants to be friends with you." : f.status === "sent" ? "Has not answered yet." : l ? (l.info && l.info.game ? `Playing ${l.info.game}.` : "Online.") : "Offline. You can invite friends while they have Joydrome open."),
        h("div", { class: "list" }, f.status === "incoming" && line("Accept", "", () => { s.close(); befriend(c, f.name); }, true), f.status === "incoming" && line("No thanks", "", () => { s.close(); set(c, f.name, "gone"); }),
          invites.has(c) && line(`Join ${invites.get(c).g.title}`, "", () => join_(c), true), l && l.info && l.info.joinable && !invites.has(c) && line("Ask to join their game", "", () => { tell(c, { t: "ask" }); toast(`Asked ${nameOf(c)}`); s.close(); }, !now), l && now && line(`Invite to ${now.g.title}`, room() ? "" : "Opens your game for them", () => { s.close(); invite(c); }, true), l && !now && GAMES.map((g) => line(`Play ${g.title} together`, "Starts the game and invites them", () => { while (sheets.length) sheets.at(-1).close(true); invite(c, g); })),
          f.status !== "incoming" && twice("rm", f.status === "sent" ? "Take the request back" : "Remove friend", "Yes, remove", "They leave your list, and you leave theirs", () => drop(c, "gone")), twice("bl", "Block", "Yes, block", "They cannot reach you any more", () => drop(c, "blocked")), line("Report", "For names or behavior that hurt somebody", () => { s.close(); report(c); }), line("Back", "", () => s.close()))];
    });
  }
  function report(c) { sheet((s) => [h("h2", {}, `Report ${nameOf(c)}`), h("p", {}, "They are blocked on your side right away. Then write what happened on Joydrome's help page, with their username. That page is public, so leave out anything private."), h("div", { class: "list" }, line("Block and report", "", () => { drop(c, "blocked"); s.close(); window.open(SITE + "app-support.html#report"); }, true), line("Back", "", () => s.close()))]); }

  // Somebody met in a game: they come from there, so there is nothing to search for.
  const add = safely(async (c, name) => { if (!me) return open(); if (!GOOD.test(c) || c === me.pk || is(c) || !/^[A-Za-z0-9._-]{3,20}$/.test(name)) return; if (F[c] && F[c].status === "incoming") befriend(c, name); else await ask(c, name); });
  function stranger(c, name) { const can = me && GOOD.test(c) && /^[A-Za-z0-9._-]{3,20}$/.test(name); if (can && !F[c]) F[c] = { name, status: "gone", at: 0 }; sheet((s) => [h("h2", {}, `Report ${say(name)}`), h("p", {}, "You do not see them any more. Write what happened on Joydrome's help page, with their name. That page is public, so leave out anything private."), h("div", { class: "list" }, line("Report", "", () => { if (can) drop(c, "blocked"); s.close(); window.open(SITE + "app-support.html#report"); }, true), line("Back", "", () => s.close()))]); }

  return { add, stranger, status: (c) => (F[c] ? F[c].status : ""), open, invite, share, opened, get here() { return here().length; }, get live() { return live; }, get list() { return F; }, get state() { return state; },
    async start() { const a = Acct.me; if (!a || (me && me.pk === a.pk)) return; me = a; const o = await read("pals"); if (me !== a) return; F = o && o.who === a.pk ? o.friends : {}; badge(); Acct.notes(heard); goOn(); sync(); },
    stop() { if (!me) return; goOff(); me = null; F = {}; Acct.notes(() => {}); disk.set("pals", "{}"); badge(); } };
})();

/* ---------- a line at the top with something to answer, one at a time ---------- */
const told = []; function notice(text, yes, fn) { told.push({ text, yes, fn }); if (told.length === 1) tellNext(); }
function tellNext() { const n = told[0], e = $("#note"); clearTimeout(tellNext.t); document.body.classList.toggle("noted", !!n); e.hidden = !n; if (!n) return; const done = (f) => { told.shift(); tellNext(); if (f) f(); }; e.replaceChildren(h("span", {}, n.text), h("button", { class: "go", onclick: () => done(n.fn) }, n.yes), h("button", { "aria-label": "Close", onclick: () => done() }, "\u00d7")); tellNext.t = setTimeout(() => done(), 14000); }
