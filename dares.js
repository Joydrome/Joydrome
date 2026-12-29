"use strict";
/* Challenges: a friend starts from the exact moment you were in, and the best
   result wins. The one who made it keeps the table and tells everyone. */

const DARE_KINDS = [["time", "Fastest wins", "Beat something as quickly as you can"], ["score", "Highest score wins", "Play as long as you like and enter your score"]];
let D = { list: {} }; // saved as data/dares.json
const saveDares = guard(() => api("/api/doc/dares", D, "PUT"));
async function startDares() { try { D = Object.assign({ list: {} }, await api("/api/doc/dares")); } catch { D = { list: {} }; } }
const clockText = (v) => { const s = Math.floor(v); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${Math.floor((v * 10) % 10)}`; };
const dareValue = (d, v) => (d.kind === "time" ? clockText(v) : v.toLocaleString());
const dareRows = (d) => Object.entries(d.board).sort((a, b) => (d.kind === "time" ? a[1].v - b[1].v : b[1].v - a[1].v));
const beats = (d, v, old) => old === undefined || (d.kind === "time" ? v < old : v > old);
const dareGame = (d) => gameById(d.game.id) || S.games.find((g) => g.system === d.game.system && simple_(g.title) === simple_(d.game.title));
const myDares = () => Object.values(D.list).sort((a, b) => b.at - a.at);

const dares = {
  asked: new Set(), waiting: new Map(),
  open(d) { return { t: "dare", id: d.id, game: d.game, kind: d.kind, text: d.text, at: d.at, board: d.board }; },
  catchUp(code) {
    for (const d of Object.values(D.list)) {
      if (d.mine && d.to.includes(code)) tell(code, this.open(d));
      else if (d.owner === code && me && d.board[me.pk] && d.own !== undefined) tell(code, { t: "dare-result", id: d.id, v: d.own });
    }
  },
  tellAll(d) { for (const c of d.to) tell(c, this.open(d)); },
  // A result, mine or a friend's. True if it is a new best.
  put(d, pk, name, v) { const old = d.board[pk]; if (!beats(d, v, old && old.v)) return false; d.board[pk] = { name, v, at: Date.now() }; saveDares(); if (d.mine) this.tellAll(d); return true; },
  arrived(code, a, blob) {
    const id = clean(a.dare), d = D.list[id]; if (!d || d.owner !== code) return;
    api(`/dares/${id}.${a.kind === "dare" ? "state" : "jpg"}`, blob, "PUT").then(() => { if (a.kind === "dare") { d.here = true; this.asked.delete(id); saveDares(); const w = this.waiting.get(id); this.waiting.delete(id); if (w) w(true); } if (mode === "browse") render(); }, (e) => toast(e.message, true));
  },
  fetch(d) { // the saved moment, from the friend who made it
    if (d.mine || d.here) return Promise.resolve(true);
    if (!live_.has(d.owner)) { toast(`${nameOf(d.owner)} has to be online the first time you open their challenge`, true); return Promise.resolve(false); }
    this.asked.add(d.id); tell(d.owner, { t: "dare-want", id: d.id }); toast("Getting the challenge");
    return new Promise((ok) => { this.waiting.set(d.id, ok); setTimeout(() => { if (this.waiting.has(d.id)) { this.waiting.delete(d.id); this.asked.delete(d.id); toast("The challenge did not arrive. Try again.", true); ok(false); } }, 180000); });
  },
};
Object.assign(MORE, {
  dare(code, m) {
    const id = clean(m.id); if (!/^[a-z0-9]{10,40}$/.test(id) || !m.game || !CONSOLES[m.game.system] || !DARE_KINDS.some(([k]) => k === m.kind)) return;
    const old = D.list[id]; if (old && old.owner !== code) return;
    if (!old && Object.keys(D.list).length > 300) return;
    const board = {}; for (const [pk, r] of Object.entries(m.board || {}).slice(0, 60)) if (/^[0-9a-f]{64}$/.test(pk) && r && Number.isFinite(+r.v)) board[pk] = { name: clean(r.name).slice(0, 40), v: +r.v, at: +r.at || 0 };
    const mine_ = me && old && old.own !== undefined ? old.own : undefined, was = old ? dareRows(old)[0] : null;
    if (mine_ !== undefined && beats(m, mine_, board[me.pk] && board[me.pk].v)) board[me.pk] = { name: A.name, v: mine_, at: Date.now() };
    const d = D.list[id] = Object.assign({ here: false }, old, { id, owner: code, mine: false, game: { id: clean(m.game.id), title: clean(m.game.title), system: m.game.system }, kind: m.kind, text: clean(m.text), at: +m.at || Date.now(), board });
    if (old && old.gone) d.gone = true;
    saveDares();
    if (!old) notify("dare-" + id, code, `${nameOf(code)} challenged you`, `${d.text}, in ${d.game.title}`, () => openDare(id), "Look");
    else if (was && dareRows(d)[0] && me && was[0] === me.pk && dareRows(d)[0][0] !== me.pk) notify("beat-" + id, code, `${dareRows(d)[0][1].name} beat your result`, d.game.title, () => openDare(id), "Look");
    if (mode === "browse") render(); else for (const l of layers) l.render();
  },
  async "dare-want"(code, m) {
    const d = D.list[clean(m.id)]; if (!d || !d.mine || !d.to.includes(code)) return;
    try { const s = await fetch(`/dares/${d.id}.state`); if (!s.ok) return; await sendGift(code, { kind: "darepic", dare: d.id, type: "image/jpeg" }, await fetch(`/dares/${d.id}.jpg`).then((r) => (r.ok ? r.blob() : new Blob([])))); await sendGift(code, { kind: "dare", dare: d.id, type: "" }, await s.blob()); } catch (e) { console.warn("challenge:", e.message); }
  },
  "dare-result"(code, m) {
    const d = D.list[clean(m.id)], v = Number(m.v); if (!d || !d.mine || !d.to.includes(code) || !Number.isFinite(v) || v < 0 || v > 1e12) return;
    const lead = dareRows(d)[0]; if (dares.put(d, code, nameOf(code), v)) toast(`${nameOf(code)}: ${dareValue(d, v)} in ${d.game.title}${!lead || beats(d, v, lead[1].v) ? ", the new best" : ""}`);
    if (mode === "browse") render();
  },
});

/* ---------- making one, from the pause menu ---------- */
const makeDare = guard(async () => {
  await shotReady;
  if (!me || !A) return toast("Create an account first, so friends can answer", true);
  const pals = friends().filter((f) => f.status === "friend"); if (!pals.length) return toast("Add a friend first, under Friends on the home menu", true);
  const data = await PD.moment(); if (!data) return toast("This exact moment cannot be saved. Try again in a second.", true);
  if (data.byteLength > 90e6) return toast("This console's saved moments are too big to send to a friend", true);
  let kind = "time", text = ""; const to = new Set(pals.length === 1 ? [pals[0].code] : []), game = playing.game, pic = shot;
  openLayer((l) => h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "New challenge"), h("p", { class: "note" }, `Friends start ${game.title} exactly where you are now. They need the game too.`),
    h("h4", {}, "What to do"), h("div", { class: "entry" }, h("input", { type: "text", "data-key": "da-text", "data-first": true, placeholder: "Beat this boss from here", "aria-label": "What friends have to do", value: text, oninput: (e) => { text = e.target.value; } })),
    field("Who wins", DARE_KINDS.find(([k]) => k === kind)[2], choice("da-kind", DARE_KINDS.map(([k, t]) => [k, t]), kind, (v) => { kind = v; l.render(); })),
    h("h4", {}, "Send it to"), pals.map((f) => field(f.name, f.live ? "Online" : "Gets it when you are both online", h("input", { type: "checkbox", "data-key": "da-" + f.code, checked: to.has(f.code), onchange: (e) => { if (e.target.checked) to.add(f.code); else to.delete(f.code); } }))),
    h("div", { class: "row", style: "margin-top:18px" }, h("button", { class: "main", "data-key": "da-go", onclick: guard(async () => {
      if (!to.size) return toast("Choose at least one friend", true);
      const id = hexId(); await api(`/dares/${id}.state`, new Blob([data]), "PUT"); if (pic) await api(`/dares/${id}.jpg`, pic, "PUT");
      const d = D.list[id] = { id, owner: me.pk, mine: true, here: true, to: [...to], game: { id: game.id, title: game.title, system: game.system }, kind, text: text.trim() || (kind === "time" ? "Finish this as fast as you can" : "Get the highest score"), at: Date.now(), board: {} };
      saveDares(); dares.tellAll(d); l.close(); toast("Challenge sent. Set a result of your own under Friends > Challenges.");
    }) }, "Send the challenge"), h("button", { class: "quiet", "data-key": "da-no", onclick: () => l.close() }, "Cancel")))));
});

/* ---------- taking one ---------- */
function openDares() {
  openLayer((l) => { const list = myDares().filter((d) => !d.gone); return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Challenges"),
    h("p", { class: "note" }, "To make one, open the menu in the middle of a game and choose Clips and challenges."),
    h("div", { class: "found" }, list.map((d, i) => { const top = dareRows(d)[0]; return h("button", { "data-key": "dl-" + d.id, "data-first": !i, onclick: () => openDare(d.id) }, h("div", { class: "art", "data-sys": d.game.system }, d.here ? h("img", { src: `/dares/${d.id}.jpg`, alt: "", onerror: (e) => e.target.remove() }) : h("b", {}, SHORT[d.game.system])), h("span", {}, h("strong", {}, d.text), h("small", {}, `${d.game.title}, from ${d.mine ? "you" : nameOf(d.owner)}. ${top ? `Best: ${top[1].name}, ${dareValue(d, top[1].v)}` : "Nobody has a result yet"}`))); })),
    !list.length && h("p", {}, "No challenges yet."), h("div", { class: "row", style: "margin-top:18px" }, h("button", { class: "main", "data-first": !list.length, "data-key": "dl-ok", onclick: () => l.close() }, "Done")))); });
}
function openDare(id) {
  let sure = false;
  openLayer((l) => {
    const d = D.list[id]; if (!d) return h("div", { class: "panel small" }, h("section", {}, h("button", { "data-key": "dx", onclick: () => l.close() }, "Close")));
    const g = dareGame(d), rows = dareRows(d);
    return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, d.text), h("p", { class: "note" }, `${d.game.title} on ${SYS[d.game.system]}, from ${d.mine ? "you" : nameOf(d.owner)}. ${DARE_KINDS.find(([k]) => k === d.kind)[1]}.`),
      d.here && h("img", { class: "darepic", src: `/dares/${d.id}.jpg`, alt: "", onerror: (e) => { e.target.hidden = true; } }),
      h("ol", { class: "board" }, rows.map(([pk, r], i) => h("li", { class: me && pk === me.pk ? "me" : "" }, h("b", {}, String(i + 1)), h("span", {}, r.name), h("strong", {}, dareValue(d, r.v))))), !rows.length && h("p", { class: "note" }, "Nobody has a result yet. Be the first."),
      !g && h("p", { class: "note" }, `You need ${d.game.title} in your library to play this.`),
      d.kind === "time" && h("p", { class: "note" }, "The clock starts right away. When you have done it, open the menu and choose \u201cI did it\u201d. Everyone is on their honor."),
      h("div", { class: "row", style: "margin-top:16px" }, g && h("button", { class: "main", "data-first": true, "data-key": "dg", onclick: guard(async () => { if (mode !== "browse") return toast("Finish this game first", true); if (!(await dares.fetch(d))) return; if (mode !== "browse") return; while (layers.length) layers.at(-1).close(true); playDare(d, g); }) }, d.here ? "Play it" : "Get it and play"),
        h("button", { "data-key": "drm", onclick: () => { if (!sure) { sure = true; return l.render(); } for (const x of ["state", "jpg"]) api(`/dares/${id}.${x}`, undefined, "DELETE").catch(() => {}); if (d.mine) delete D.list[id]; else { d.gone = true; d.here = false; } saveDares(); l.close(); } }, sure ? "Press again to remove" : "Remove"), h("button", { class: "quiet", "data-key": "db", onclick: () => l.close() }, "Back"))));
  });
}
function playDare(d, g) {
  let zero = 0, timer = 0, state = null;
  const close_ = () => { muteUntilReleased(); if (PD) PD.setPaused(false); };
  const again = guard(async () => { if (!(await PD.goTo(state))) throw new Error("This challenge was made with a different version of Joydrome. Both of you need the newest one."); zero = PD.clock(); });
  const special = {
    async ready(game) { state = await (await fetch(`/dares/${d.id}.state`)).arrayBuffer(); for (let i = 0; i < 60 && game.tiles[0].frames < 12; i++) await nap(30); if ((await game.tiles[0].ask("L", state)) !== "1") throw new Error("This challenge was made with a different version of Joydrome. Both of you need the newest one."); },
    began() { zero = PD.clock(); if (d.kind === "time") timer = setInterval(() => { if (PD) hud("clock", clockText(PD.clock() - zero)); }, 100); toast(d.text); },
    left() { clearInterval(timer); hud("clock", null); openDare(d.id); },
    pause() {
      const v = PD.clock() - zero; let score = "";
      const done = (x) => { d.own = d.own === undefined || beats(d, x, d.own) ? x : d.own; const best = dares.put(d, me ? me.pk : "0".repeat(64), A ? A.name : "You", x); saveDares(); if (!d.mine) tell(d.owner, { t: "dare-result", id: d.id, v: x }); toast(best ? `Your new best: ${dareValue(d, x)}` : `${dareValue(d, x)}. Your best stays as it was.`); if (best) fanfare(); };
      openLayer((l) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, d.text), h("p", { class: "note" }, d.kind === "time" ? `${clockText(v)} so far` : g.title), h("div", { class: "menu" },
        h("button", { class: "main", "data-first": true, "data-key": "dp-go", onclick: () => l.close() }, "Keep playing"),
        d.kind === "time" ? h("button", { "data-key": "dp-did", onclick: async () => { l.close(true); done(v); await stopSpecial(); } }, "I did it")
          : h("div", { class: "entry" }, h("input", { type: "text", "data-key": "dp-score", inputmode: "numeric", placeholder: "My score", "aria-label": "My score", value: score, oninput: (e) => { score = e.target.value; } }), h("button", { "data-key": "dp-did", onclick: async () => { const x = Number(score.replace(/[^0-9]/g, "")); if (!score.trim() || !Number.isFinite(x)) return toast("Type your score in numbers", true); l.close(true); done(x); await stopSpecial(); } }, "Send it")),
        h("button", { "data-key": "dp-again", onclick: () => { l.close(); again(); } }, "Start over"), h("button", { "data-key": "dp-full", onclick: toggleFullscreen }, "Fullscreen"), h("button", { "data-key": "dp-quit", onclick: async () => { l.close(true); await stopSpecial(); } }, "Stop playing")))), close_);
    },
  };
  play(g, undefined, undefined, undefined, special);
}
async function stopSpecial() { if (!playing || playing.quitting) return; playing.quitting = true; if (PD) await PD.quit(); await leave(); }

/* ---------- entries under Friends ---------- */
function socialItems() {
  const list = myDares().filter((d) => !d.gone), fresh = list.filter((d) => !d.mine && !(me && d.board[me.pk])).length;
  return [
    notes.length > 0 && { key: "f-notes", title: "Notifications", sub: freshNotes() ? `${freshNotes()} new` : "Nothing new", pic: () => svg(ICON.bell), run: openNotes, info: () => [h("h2", {}, "Notifications"), h("p", {}, "Messages, invitations and friend requests."), h("button", { class: "main", tabindex: "-1", onclick: openNotes }, "Open")] },
    { key: "f-crew", title: crew.on ? `Party, ${crew.size()} here` : "Party", sub: crew.on ? crewNames() : "Talk with up to 8 people, in a game or not", pic: () => svg(ICON.mic), run: () => crew.panel(), info: () => [h("h2", {}, "Party"), h("p", {}, crew.on ? "You are in a party. It goes on while you play." : "Voice chat for up to eight people. Everyone can do something different: play, browse, or only talk."), h("button", { class: "main", tabindex: "-1", onclick: () => crew.panel() }, crew.on ? "Open" : "Start or join one")] },
    A && { key: "f-dares", title: "Challenges", sub: fresh ? `${fresh} waiting for you` : list.length ? `${list.length} so far` : "Send friends a moment to beat", pic: () => svg(ICON.trophy), run: openDares, info: () => [h("h2", {}, "Challenges"), h("p", {}, "Freeze a moment in a game and send it to friends. Everyone starts from the same spot, and the table shows who did best."), h("button", { class: "main", tabindex: "-1", onclick: openDares }, "Open")] },
    { key: "f-party", title: "Party night", sub: "Quick rounds from different games, one winner", pic: () => svg(ICON.games), run: () => openParty(), info: () => [h("h2", {}, "Party night"), h("p", {}, "Two to four people in one room. Joydrome picks games from your library, keeps the time, and adds up who won."), h("button", { class: "main", tabindex: "-1", onclick: () => openParty() }, "Set it up")] },
    { key: "f-phone", title: "Use a phone as a controller", sub: phonePads.size ? `${phonePads.size} connected` : "When there are not enough controllers", pic: () => svg(ICON.phone), run: openPhone, info: () => [h("h2", {}, "Phones as controllers"), h("p", {}, "Scan a code and a phone becomes a controller, up to four of them. Nothing to install."), h("button", { class: "main", tabindex: "-1", onclick: openPhone }, "Show the code")] },
  ].filter(Boolean);
}
