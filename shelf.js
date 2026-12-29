"use strict";
/* Finding games: favorites, collections, sorting and search. The list in the
   Games section always shows what is chosen here. */

const shelf = { text: "", list: "all" }; // what is shown right now; not remembered between visits
const FIXED = [["all", "Every game"], ["fav", "Favorites"], ["done", "Finished"], ["new", "Never played"], ["pair", "For two or more players"]];
const SORTS = [["played", "Last played"], ["name", "Name"], ["time", "Most played"], ["level", "Game level"]];
const shelves = () => ({ fav: {}, lists: {}, ...prefs.shelves });
const isFav = (id) => !!shelves().fav[id];
const setShelves = (fn) => { const s = clone(shelves()); fn(s); setPref("shelves", s); };
function setFav(g, on) { setShelves((s) => { if (on) s.fav[g.id] = 1; else delete s.fav[g.id]; }); toast(on ? `${g.title} is a favorite` : `${g.title} is no longer a favorite`); }
const simple_ = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const inList = (g, l) => (l === "all" ? true : l === "fav" ? isFav(g.id) : l === "done" ? !!(P.games[g.id] && P.games[g.id].done) : l === "new" ? !(g.lastPlayed > "0002") : l === "pair" ? !!(WAYS[g.system] || []).some(([k]) => k !== "own") : !!(shelves().lists[l] || {})[g.id]);
const suits = (g, text) => { const t = simple_(g.title + " " + (SYS[g.system] || "") + " " + (SHORT[g.system] || "")); return simple_(text).split(" ").every((w) => t.includes(w)); };
function onShelf(list) {
  const by = { played: (a, b) => (b.lastPlayed > a.lastPlayed ? 1 : b.lastPlayed < a.lastPlayed ? -1 : 0), name: (a, b) => a.title.localeCompare(b.title), time: (a, b) => played(b.id) - played(a.id), level: (a, b) => xpOf(b.id) - xpOf(a.id) }[prefs.sortBy];
  const out = list.filter((g) => inList(g, shelf.list) && (!shelf.text || suits(g, shelf.text)));
  return by ? out.sort(by) : out;
}
const listName = (l) => (FIXED.find(([k]) => k === l) || [0, l])[1];
const recentGames = () => S.games.filter((g) => g.system && g.lastPlayed > "0002").sort((a, b) => (b.lastPlayed > a.lastPlayed ? 1 : -1));
// The moment you left a game, or its cover.
function lastShot(g) {
  const s = S.states.find((x) => x.id === g.id && x.slot === "auto" && x.thumb);
  return s ? h("div", { class: "art", "data-sys": g.system }, h("img", { src: `/states/${g.id}/auto.jpg?v=${Date.parse(s.time)}`, alt: "" })) : art(g);
}

function findItem(n) {
  const on = shelf.list !== "all" || shelf.text;
  return { key: "find", title: on ? (shelf.text ? `\u201c${shelf.text}\u201d` : listName(shelf.list)) : "Search and collections", sub: on ? (n === 1 ? "1 game shown" : n + " games shown") : "Favorites, finished, your own lists", pic: () => svg(on ? ICON.star : ICON.find), run: openFind,
    info: () => [h("h2", {}, on ? "Showing some of your games" : "Find a game"), h("p", {}, on ? "Open this to choose something else." : "Type part of a name, or show only your favorites or one of your collections."),
      on && h("button", { class: "main", tabindex: "-1", onclick: () => { shelf.list = "all"; shelf.text = ""; render(); focusGame(); } }, "Show every game")].filter(Boolean) };
}
function openFind() {
  let typed = shelf.text;
  if (view === "consoles") { tab = peek = "all"; view = "home"; cat = "games"; $("#screen").replaceChildren(); render(); }
  cat = "games";
  openLayer((layer) => {
    const all = S.games.filter((g) => onTab(g)), found = typed ? S.games.filter((g) => suits(g, typed)).slice(0, 12) : [];
    const pick = (l) => () => { shelf.list = l; shelf.text = ""; layer.close(true); chime("ok"); spot.games = null; render(); focusGame(); };
    const row = (l) => { const n = all.filter((g) => inList(g, l)).length; return h("button", { "data-key": "fl-" + l, class: shelf.list === l && !shelf.text ? "main" : "", onclick: pick(l) }, listName(l), h("small", {}, String(n))); };
    const show_ = () => { if (!typed.trim()) return; shelf.text = typed.trim(); shelf.list = "all"; layer.close(true); spot.games = null; render(); focusGame(); };
    return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, tab === "all" ? "Find a game" : "Find a game, " + SYS[tab]),
      h("div", { class: "entry" }, h("input", { type: "text", "data-key": "find-text", "data-first": true, placeholder: "Part of the name, or a console", "aria-label": "Search your games", spellcheck: "false", value: typed, oninput: (e) => { typed = e.target.value; layer.render(); }, onkeydown: (e) => { if (e.key === "Enter") show_(); } }),
        typed && h("button", { "data-key": "find-show", onclick: show_ }, "Show these")),
      typed && h("div", { class: "found" }, found.length ? found.map((g) => h("button", { "data-key": "ff-" + g.id, onclick: () => { layer.close(true); shelf.list = "all"; shelf.text = ""; if (!onTab(g)) tab = peek = g.made ? "made" : g.system || "all"; spot.games = "g-" + g.id; render(); focusGame(); } }, art(g), h("span", {}, h("strong", {}, g.title), h("small", {}, SYS[g.system] || "Console not known")))) : h("p", { class: "note" }, "No game has that in its name.")),
      h("h4", {}, "Show"), h("div", { class: "shelfs" }, [...FIXED.map(([k]) => k), ...Object.keys(shelves().lists)].map(row)),
      field("Order", null, prefChoice("sortBy", SORTS)),
      h("div", { class: "row", style: "margin-top:18px" }, h("button", { "data-key": "find-lists", onclick: () => openLists() }, "Edit collections"), h("button", { class: "quiet", "data-key": "find-back", onclick: () => layer.close() }, "Back"))));
  });
}

// With a game: which collections it is in. Without: the collections themselves.
function openLists(g) {
  let name = "", sure = "";
  openLayer((layer) => {
    const lists = shelves().lists, names = Object.keys(lists);
    const add_ = () => { const n = name.trim(); if (!n) return; if (names.some((x) => x.toLowerCase() === n.toLowerCase()) || FIXED.some(([k]) => k === n)) return toast("There is already a collection with that name", true); name = ""; setShelves((s) => { s.lists[n] = g ? { [g.id]: 1 } : {}; }); toast(g ? `${g.title} is in ${n}` : `${n} is ready. Add games from their game menu.`); };
    return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Collections"), h("p", { class: "note" }, g ? `Tick every collection ${g.title} belongs to.` : "Your own lists, such as \u201cCo-op night\u201d. Add games to them from any game's menu."),
      names.map((n) => (g ? field(n, null, h("input", { type: "checkbox", "data-key": "in-" + n, checked: !!lists[n][g.id], onchange: (e) => setShelves((s) => { if (e.target.checked) s.lists[n][g.id] = 1; else delete s.lists[n][g.id]; }) }))
        : field(n, Object.keys(lists[n]).filter(gameById).length + " games", h("button", { "data-key": "del-" + n, onclick: () => { if (sure !== n) { sure = n; return layer.render(); } setShelves((s) => { delete s.lists[n]; }); if (shelf.list === n) { shelf.list = "all"; render(); } } }, sure === n ? "Press again to delete" : "Delete")))),
      h("h4", {}, "New collection"),
      h("div", { class: "entry" }, h("input", { type: "text", "data-key": "list-name", placeholder: "Co-op night", "aria-label": "Name of the collection", value: name, oninput: (e) => { name = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") add_(); } }), h("button", { "data-key": "list-add", onclick: add_ }, "Make it")),
      h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-first": true, "data-key": "list-ok", onclick: () => layer.close() }, "Done"))));
  });
}
