"use strict";
/* Levels and achievements. Joydrome cannot see what happens inside a game, so
   these come from what it can measure (time, sessions, saves, friends) and
   from goals the player writes for each game. */

let P = { games: {}, got: {} }; // saved as data/progress.json
let progressReady = false;
const saveProgress = guard(() => api("/api/doc/progress", P, "PUT"));
// One record per game. Time, sessions and time with friends are kept per
// computer and added up, so playing on two computers never loses any.
function noteOf(id) {
  const n = (P.games[id] ??= { goals: [], done: 0 });
  n.time ??= {}; n.runs ??= {}; n.with ??= {};
  if (n.together) { n.with[S.device] = n.together; delete n.together; }
  return n;
}
const total = (m) => Object.values(m || {}).reduce((a, b) => a + b, 0);
const played = (id) => total(noteOf(id).time), runs = (id) => total(noteOf(id).runs), withFriends = (id) => total(noteOf(id).with);
const goalsOf = (id) => noteOf(id).goals.filter((x) => !x.gone);
function recordTimes() {
  for (const g of S.games) if (g.sessions || g.seconds || P.games[g.id]) {
    const n = noteOf(g.id);
    n.title = g.title; n.system = g.system;
    n.time[S.device] = Math.max(Math.round(g.seconds), n.time[S.device] || 0); n.runs[S.device] = Math.max(g.sessions, n.runs[S.device] || 0);
  }
}

const GAME_WINS = [
  ["first", "First start", "Start the game", 20, (g) => [runs(g.id), 1]],
  ["saved", "Safe spot", "Keep a save state", 20, (g) => [S.states.some((s) => s.id === g.id) ? 1 : 0, 1], (g) => !engineFor(g) && hasStates(g.system)],
  ["hour1", "Getting into it", "Play for 1 hour", 50, (g) => [played(g.id) / 3600, 1]],
  ["back5", "Back for more", "Play it 5 times", 40, (g) => [runs(g.id), 5]],
  ["friend", "Better together", "Play 10 minutes with a friend", 80, (g) => [withFriends(g.id) / 600, 1], (g) => !engineFor(g)],
  ["hour5", "Regular", "Play for 5 hours", 100, (g) => [played(g.id) / 3600, 5]],
  ["back25", "Old friend", "Play it 25 times", 120, (g) => [runs(g.id), 25]],
  ["hour20", "Devoted", "Play for 20 hours", 250, (g) => [played(g.id) / 3600, 20]],
  ["done", "The end", "Finish the game and mark it here", 300, (g) => [noteOf(g.id).done ? 1 : 0, 1]],
  ["hour50", "Expert", "Play for 50 hours", 500, (g) => [played(g.id) / 3600, 50]],
];
const started = () => Object.keys(P.games).filter((id) => runs(id) > 0).map((id) => P.games[id]);
const allTime = () => Object.keys(P.games).reduce((n, id) => n + played(id), 0);
const ALL_WINS = [
  ["shelf5", "Small shelf", "Have 5 games in the library", 30, () => [S.games.length, 5]],
  ["shelf25", "Full shelf", "Have 25 games in the library", 100, () => [S.games.length, 25]],
  ["kinds3", "Collector", "Play on 3 different consoles", 60, () => [new Set(started().map((g) => g.system)).size, 3]],
  ["kinds7", "Every console", "Play on all 7 consoles", 300, () => [new Set(started().map((g) => g.system)).size, 7]],
  ["time10", "Ten hours in", "Play for 10 hours across all games", 100, () => [allTime() / 3600, 10]],
  ["time100", "Hundred hours", "Play for 100 hours across all games", 600, () => [allTime() / 3600, 100]],
  ["pal", "Player two", "Add a friend", 50, () => [friendCount(), 1]],
  ["style", "Make it yours", "Change the look of any screen", 20, () => [Object.keys(prefs.looks).length || Object.keys(S.wallpapers).length, 1]],
  ["finish3", "Closer", "Finish 3 games", 200, () => [Object.values(P.games).filter((n) => n.done).length, 3]],
];
const GOAL_XP = 50;

const winsFor = (g) => GAME_WINS.filter((w) => !w[5] || w[5](g));
const hasWin = (key) => !!P.got[key];
// Level n starts at 50 * n * (n - 1) points, so each level takes longer.
function levelFrom(xp, unit) {
  const level = Math.floor((1 + Math.sqrt(1 + (4 * xp) / unit)) / 2), from = unit * level * (level - 1), to = unit * level * (level + 1);
  return { level, xp: Math.floor(xp), part: (xp - from) / (to - from), left: Math.ceil(to - xp) };
}
// Works from your record alone, so your level is right on a computer that does
// not have the games.
function xpOf(id) {
  return played(id) / 60 + GAME_WINS.reduce((n, w) => n + (hasWin(id + ":" + w[0]) ? w[3] : 0), 0) + goalsOf(id).filter((x) => x.done).length * GOAL_XP;
}
const gameLevel = (g) => levelFrom(xpOf(g.id), 50);
const myLevel = () => levelFrom(Object.keys(P.games).reduce((n, id) => n + xpOf(id), 0) + ALL_WINS.reduce((n, w) => n + (hasWin("all:" + w[0]) ? w[3] : 0), 0), 100);

// Looks for anything newly earned. Earned achievements are never taken away.
function checkWins() {
  if (!progressReady) return;
  recordTimes();
  const before = myLevel().level, fresh = [];
  const test = (key, w, g) => {
    if (hasWin(key)) return;
    const [have, need] = w[4](g);
    if (have >= need) { P.got[key] = Date.now(); fresh.push([w, g]); }
  };
  for (const g of S.games) for (const w of winsFor(g)) test(g.id + ":" + w[0], w, g);
  for (const w of ALL_WINS) test("all:" + w[0], w);
  if (!fresh.length) return;
  saveProgress();
  if (fresh.length > 3) toast(`${fresh.length} achievements unlocked`);
  else for (const [w, g] of fresh) toast(`Achievement: ${w[1]}${g ? " in " + g.title : ""}, +${w[3]}`);
  announceLevel(before);
  if (mode === "browse") render();
}
function announceLevel(before) {
  const now = myLevel().level;
  if (now > before) { toast(`You reached level ${now}`); shareStatus(); renderMe(); }
}

async function startProgress() {
  try { P = Object.assign({ games: {}, got: {} }, await api("/api/doc/progress")); } catch (e) { toast(e.message, true); return; }
  progressReady = true;
  checkWins();
  render();
  // Only time spent actually playing counts, not time in the menu.
  let ticks = 0, frames = 0;
  setInterval(() => {
    if (mode !== "play" || layers.length || document.hidden || !PD) return;
    const f = PD.frame();
    if (f === frames) return;
    frames = f;
    if (++ticks % 15) return;
    const g = gameById(playing.game.id);
    if (!g) return;
    const before = myLevel().level;
    countPlayers(g, 15);
    if (!playing.who.includes(ME)) return; // someone else's session
    g.seconds += 15;
    api("/api/time/" + g.id, { seconds: 15 }).catch(() => {});
    if (guestCount()) { const n = noteOf(g.id); n.with[S.device] = (n.with[S.device] || 0) + 15; saveProgress(); }
    checkWins(); announceLevel(before);
  }, 1000);
}

/* ---------- showing them ---------- */
const bar = (part) => { const i = h("i"); i.style.width = Math.max(0, Math.min(1, part)) * 100 + "%"; return h("div", { class: "bar wide" }, i); };
function levelCard(l, name) {
  return h("div", { class: "level" }, h("b", {}, String(l.level)), h("div", {}, h("strong", {}, name), bar(l.part), h("small", {}, `${l.xp} points, ${l.left} to level ${l.level + 1}`)));
}
function winRow([, name, what, xp, measure], key, g) {
  const [have, need] = measure(g), got = P.got[key];
  return h("li", { class: got ? "got" : "" }, h("span", {}, h("strong", {}, name), h("small", {}, what), !got && need > 1 && bar(have / need)),
    h("small", {}, got ? "Unlocked " + when(got) : need > 1 ? `${Math.floor(have * 10) / 10} of ${need}` : "+" + xp));
}
const gotCount = (g) => winsFor(g).filter((w) => hasWin(g.id + ":" + w[0])).length;

// Games you played on another computer keep their place here too.
const elsewhere = (id) => { const n = P.games[id]; return n && n.title ? { id, title: n.title, system: n.system || "", discs: [], hasArt: false, away: true } : null; };
const awayGames = () => Object.keys(P.games).filter((id) => !gameById(id)).map(elsewhere).filter((g) => g && g.system && onTab(g) && (xpOf(g.id) >= 1 || runs(g.id))).sort((a, b) => xpOf(b.id) - xpOf(a.id));

function winItems(list) {
  const l = myLevel(), all = ALL_WINS.filter((w) => hasWin("all:" + w[0])).length;
  return [
    { key: "w-me", title: "Your level: " + l.level, sub: `${l.xp} points`, pic: () => svg(ICON.wins), run: () => openWins(null),
      info: () => [levelCard(l, "You"), h("p", {}, `${all} of ${ALL_WINS.length} general achievements. Press to see them all.`)] },
    ...[...list.filter((g) => g.system), ...awayGames()].map((g) => {
      const gl = gameLevel(g), goals = goalsOf(g.id);
      return { key: "w-" + g.id, game: g, title: g.title, sub: `Level ${gl.level}, ${gotCount(g)} of ${winsFor(g).length} achievements` + (g.away ? ", not on this computer" : ""), pic: () => art(g), run: () => openWins(g.id),
        info: () => [art(g), h("h2", {}, g.title), levelCard(gl, "Game level"),
          h("p", {}, `${spent(played(g.id))} played.` + (goals.length ? ` ${goals.filter((x) => x.done).length} of ${goals.length} of your own goals done.` : " Add goals of your own, like beating a boss.")),
          h("button", { class: "main", tabindex: "-1", onclick: () => openWins(g.id) }, "See achievements")] };
    }),
  ];
}

function openWins(id) {
  openLayer((layer) => {
    const g = id && (gameById(id) || elsewhere(id));
    if (id && !g) return h("div");
    const done = h("button", { class: "main", "data-key": "w-close", "data-first": true, onclick: () => layer.close() }, "Done");
    if (!g) return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Your achievements"), levelCard(myLevel(), "You"),
      h("ul", { class: "wins" }, ALL_WINS.map((w) => winRow(w, "all:" + w[0]))), done));
    const n = noteOf(id), change = (fn) => { const before = myLevel().level; fn(noteOf(id)); saveProgress(); checkWins(); announceLevel(before); render(); };
    const input = h("input", { type: "text", "data-key": "goal", placeholder: "Beat the first boss", "aria-label": "New goal", onkeydown: (e) => { if (e.key === "Enter") add(); } });
    const add = () => { const text = input.value.trim(); if (!text) return; input.value = ""; change((n) => n.goals.push({ id: Date.now().toString(36) + S.device.slice(0, 3), text, done: 0, at: Date.now() })); };
    return h("div", { class: "panel one" }, h("section", {},
      h("h3", {}, g.title), levelCard(gameLevel(g), "Game level"),
      h("h4", {}, "Your goals"),
      h("p", { class: "note" }, `Write what you want to pull off in this game and tick it when you do. Each one is worth ${GOAL_XP} points.`),
      h("ul", { class: "wins goals" }, goalsOf(id).map((x) => h("li", { class: x.done ? "got" : "" },
        h("label", {}, h("input", { type: "checkbox", "data-key": "t-" + x.id, checked: !!x.done, onchange: () => change((n) => { x = n.goals.find((y) => y.id === x.id) || x; x.done = x.done ? 0 : Date.now(); x.at = Date.now(); if (x.done) toast(`Goal done: ${x.text}, +${GOAL_XP}`); }) }), h("strong", {}, x.text)),
        h("button", { class: "quiet", "data-key": "x-" + x.id, onclick: () => change((n) => { x = n.goals.find((y) => y.id === x.id) || x; x.gone = true; x.at = Date.now(); }) }, "Remove")))),
      h("div", { class: "entry" }, input, h("button", { "data-key": "goal-add", onclick: add }, "Add goal")),
      playing && playing.game.id === id && raRows(),
      h("h4", {}, "Achievements"),
      h("ul", { class: "wins" }, winsFor(g).map((w) => winRow(w, g.id + ":" + w[0], g))),
      h("div", { class: "row" }, done, h("button", { "data-key": "w-done", onclick: () => change((n) => { n.done = n.done ? 0 : Date.now(); n.doneAt = Date.now(); }) }, n.done ? "Not finished after all" : "I finished this game"))));
  });
}
