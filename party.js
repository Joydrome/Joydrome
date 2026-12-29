"use strict";
/* Party night: short rounds from different games with one score for everyone.
   With enough controllers everybody plays at once in games made for it.
   Otherwise the controller goes round, and each turn starts from the very
   same moment. */

const party = { set: { players: 2, rounds: "5", secs: "120", from: "all", saves: true }, names: [], now: null };
const partyGames = (from) => S.games.filter((g) => g.system && isNative(g) && !CONSOLES[g.system].big && hasStates(g.system) && inList(g, from));
const seatsHere = () => [...pads.keys()].map((i) => "pad" + i);
const together = (g, n) => seatsHere().length >= n && (CONSOLES[g.system].pads || 1) >= n && (WAYS[g.system] || []).some(([k]) => k === "shared");
function openParty() {
  if (mode !== "browse") return toast("Finish this game first", true);
  const q = party.set; q.players = Math.max(q.players, Math.min(4, pads.size));
  openLayer((l) => {
    const n = +q.players, games = partyGames(q.from), all = games.filter((g) => together(g, n)).length;
    for (let i = 0; i < 4; i++) { const p = [...pads.keys()][i]; party.names[i] ??= p !== undefined && holderOf(p).kind !== "guest" ? nameFor(holderOf(p)) : "Player " + (i + 1); }
    const go = () => {
      if (!games.length) return toast("There are no games for this yet. Add some, or choose another list.", true);
      const mix_ = [...games].sort(() => Math.random() - 0.5).sort((a, b) => together(b, n) - together(a, n)), list = []; while (list.length < +q.rounds) list.push(mix_[list.length % mix_.length]);
      list.sort(() => Math.random() - 0.5);
      party.now = { n, names: party.names.slice(0, n).map((x, i) => x.trim() || "Player " + (i + 1)), points: Array(n).fill(0), list, at: 0, secs: +q.secs, saves: q.saves };
      l.close(true); partyBoard();
    };
    return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Party night"), h("p", { class: "note" }, "Everyone in one room, one score for the night. You decide who won each round."),
      field("Players", pads.size ? `${pads.size} ${pads.size === 1 ? "controller" : "controllers"} connected` : "No controller connected", choice("pt-n", [2, 3, 4].map((x) => [x, String(x)]), q.players, (v) => { q.players = +v; l.render(); })),
      h("div", { class: "names" }, Array.from({ length: n }, (_, i) => h("input", { type: "text", "data-key": "pt-name" + i, style: `--p:${PLAYER_COLORS[i]}`, "aria-label": "Name of player " + (i + 1), value: party.names[i], oninput: (e) => { party.names[i] = e.target.value; } }))),
      field("Rounds", null, choice("pt-r", ["3", "5", "8", "12"].map((x) => [x, x]), q.rounds, (v) => { q.rounds = v; })),
      field("Time for each round", "Or for each turn, when the controller goes round", choice("pt-s", [["60", "1 minute"], ["120", "2 minutes"], ["180", "3 minutes"], ["300", "5 minutes"]], q.secs, (v) => { q.secs = v; })),
      field("Games from", `${games.length} ${games.length === 1 ? "game fits" : "games fit"}, ${all} of them for everyone at once`, choice("pt-f", [...FIXED, ...Object.keys(shelves().lists).map((x) => [x, x])], q.from, (v) => { q.from = v; l.render(); })),
      field("Start from my last save when there is one", "Skips title screens. Your own saves are never changed.", h("input", { type: "checkbox", "data-key": "pt-sv", checked: q.saves, onchange: (e) => { q.saves = e.target.checked; } })),
      h("div", { class: "row", style: "margin-top:18px" }, h("button", { class: "main", "data-first": true, "data-key": "pt-go", onclick: go }, "Start the party"), h("button", { "data-key": "pt-ph", onclick: openPhone }, "Add phones as controllers"), h("button", { class: "quiet", "data-key": "pt-no", onclick: () => l.close() }, "Back"))));
  });
}
// The table between rounds, and at the end of the night.
function partyBoard() {
  const t = party.now; if (!t) return;
  const over = t.at >= t.list.length, order = t.names.map((name, i) => ({ name, i, p: t.points[i] })).sort((a, b) => b.p - a.p), best = order[0].p, g = t.list[t.at], first = order.filter((x) => x.p === best);
  if (over) fanfare();
  openLayer((l) => h("div", { class: "panel one" }, h("section", {}, h("h3", {}, over ? (first.length > 1 ? `A draw between ${first.map((x) => x.name).join(" and ")}` : `${order[0].name} wins the night`) : t.at ? `Round ${t.at + 1} of ${t.list.length}` : "Ready"),
    h("ol", { class: "board" }, order.map((x) => h("li", { style: `--p:${PLAYER_COLORS[x.i]}` }, h("b", {}, String(1 + order.filter((y) => y.p > x.p).length)), h("span", {}, x.name), h("strong", {}, x.p === 1 ? "1 point" : x.p + " points")))),
    !over && h("div", { class: "nextgame" }, art(g), h("div", {}, h("small", {}, "Next game"), h("strong", {}, g.title), h("p", { class: "note" }, together(g, t.n) ? `${SYS[g.system]}. Everyone plays at once.` : `${SYS[g.system]}. One after the other, from the same moment.`))),
    h("div", { class: "row", style: "margin-top:18px" }, over ? h("button", { class: "main", "data-first": true, "data-key": "pb-again", onclick: () => { party.now = null; l.close(true); openParty(); } }, "Play again") : h("button", { class: "main", "data-first": true, "data-key": "pb-go", onclick: () => { l.close(true); partyRound(g); } }, "Go"),
      !over && t.list.length > 1 && h("button", { "data-key": "pb-skip", onclick: () => { const pool = partyGames(party.set.from).filter((x) => x !== g); if (pool.length) t.list[t.at] = pool[Math.floor(Math.random() * pool.length)]; l.close(true); partyBoard(); } }, "Another game"),
      h("button", { class: "quiet", "data-key": "pb-end", onclick: () => { party.now = null; l.close(); } }, over ? "Done" : "End the party")))), () => { party.now = null; });
}
function partyRound(g) {
  const t = party.now, all = together(g, t.n);
  let phase = "ready", turn = 0, zero = 0, timer = 0, start = null, sofar = false;
  const go_ = () => { muteUntilReleased(); if (PD) PD.setPaused(false); };
  const over = () => { clearInterval(timer); timer = 0; hud("clock", null); };
  const ask = (title, note_, list, stay) => { releaseAll(); PD.setPaused(true); while (layers.length) layers.at(-1).close(true); const l = openLayer((l) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, title), note_ && h("p", { class: "note" }, note_), h("div", { class: "menu" }, list.map(([k, text, fn], i) => h("button", { class: i ? "" : "main", "data-first": !i, "data-key": "pr-" + k, onclick: () => { l.close(true); fn(); } }, text)))))); l.locked = !!stay; };
  const run = () => { phase = "on"; zero = PD.clock(); go_(); over(); timer = setInterval(() => { if (!PD) return over(); const left_ = t.secs - (PD.clock() - zero); hud("clock", (all ? "" : t.names[turn] + "  ") + clockText(Math.max(0, left_)), left_ / t.secs); if (left_ <= 10 && Math.ceil(left_) !== sofar) sofar = Math.ceil(left_); if (left_ <= 0) next(); }, 100); };
  const next = () => { over(); if (all || turn >= t.n - 1) return judge_(); turn++; ask(`${t.names[turn]}, it is your turn`, "Take the controller. You start from the same moment.", [["go", "I am ready", async () => { await PD.goTo(start); run(); }]], true); };
  const judge_ = () => { phase = "done"; ask("Who won this round?", g.title, [...t.names.map((x, i) => ["w" + i, x, () => finish([i])]), ["draw", "It was a draw", () => finish(t.names.map((_, i) => i))]], true); };
  const finish = async (who) => { if (who) for (const i of who) t.points[i]++; t.at++; await stopSpecial(); };
  const begin = async () => { if (!all) { start = await PD.moment(); if (!start) return toast("Not at this exact moment. Try again in a second.", true); } turn = 0; run(); toast(all ? "Go!" : `Go, ${t.names[0]}!`); };
  const special = {
    began() { hud("clock", "Get ready"); toast(`Get to where the round should start, then open the menu${HAND && !pads.size ? "" : ` (hold ${label("select")} + ${label("start")}, or Esc)`}`); },
    left() { over(); if (party.now) partyBoard(); },
    pause() {
      if (phase === "done") return judge_();
      const skip = () => { t.at++; stopSpecial(); }, end = () => { party.now = null; stopSpecial(); };
      releaseAll(); PD.setPaused(true);
      openLayer((l) => { const b = (k, text, fn, cls) => h("button", { class: cls || "", "data-first": !!cls, "data-key": "pp-" + k, onclick: () => { l.close(true); go_(); fn && fn(); } }, text); return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, g.title), h("p", { class: "note" }, phase === "ready" ? "The clock starts when you start the round." : `${all ? "Everyone" : t.names[turn]} is playing`), h("div", { class: "menu" },
        phase === "ready" ? b("start", "Start the round", begin, "main") : b("on", "Keep playing", null, "main"), phase === "ready" && b("wait", "Not yet"), phase === "on" && b("stop", all ? "Round is over" : "End this turn", next), b("skip", "Skip this game", skip), b("end", "End the party", end)))); }, go_);
    },
  };
  const s = t.saves && S.states.filter((x) => x.id === g.id)[0], url = s ? `/states/${g.id}/${s.slot}.state` : undefined;
  play(g, url, all ? { players: t.n, split: "shared", link: false, seats: seatsHere().slice(0, t.n) } : undefined, undefined, special);
}
