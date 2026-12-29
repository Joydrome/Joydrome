"use strict";
/* Split screen: up to four people on one computer, or friends taking a seat
   from theirs. "own" gives everyone a screen and an engine of their own, which
   is how PSP and DS games with wireless play need it. "shared" is one screen
   with several controllers, like plugging them all into a console. */

const PLAYER_COLORS = ["#ff5d73", "#3fa9ff", "#ffc93f", "#4fdc8b"];
const WAYS = {
  ps1: [["shared", "One screen", "Everyone plugs into the same PlayStation. For games with their own multiplayer. Three or four players use a multitap."],
    ["own", "A screen each", "Everyone plays the game separately, side by side. Good for racing each other to the end."]],
  psp: [["link", "Linked PSPs", "A screen each, joined over ad hoc. In the game, choose its Ad Hoc or wireless multiplayer, host on one screen and join on the others."],
    ["own", "A screen each", "Everyone plays the game separately, side by side."]],
  vita: [["shared", "One screen", "Runs the game as if on a PS TV, with up to four controllers. For the games that have their own multiplayer on one screen."]],
  nds: [["link", "Linked DS consoles", "A screen each, joined over DS wireless. In the game, choose multi-card or wireless multiplayer."],
    ["own", "A screen each", "Everyone plays the game separately, side by side."]],
};
for (const k of ["ps2", "ps3", "xbox", "x360"]) WAYS[k] = [["shared", "One screen", "Everyone plays on the same console, up to four. Choose multiplayer in the game's own menu."]];
// Cartridge consoles: one screen where the console had several controller
// ports, and a screen each on all of them. The number is how many can join.
const APART = ["own", "A screen each", "Everyone plays the game separately, side by side."];
for (const [k, most, tap] of [["nes", 4, " Three or four use the four-player adapter."], ["snes", 4, " Three or four use a multitap."], ["gen", 4, " Three or four use a multitap."], ["sms", 2, ""], ["a26", 2, ""], ["a78", 2, ""]]) WAYS[k] = [["shared", "One screen", "Everyone plugs into the same console. For games with their own multiplayer." + tap, most], APART];
for (const k of ["gb", "gbc"]) WAYS[k] = [["link", "Link cable", "Two consoles joined with a cable. In the game, choose its two-player, trade or battle option on both screens.", 2], APART];
for (const k of ["gba", "gg"]) WAYS[k] = [APART];
const lastWay = {};

function openSplit(g) {
  const eng = engineFor(g);
  if (eng) return toast(`Split screen needs Joydrome's own ${SHORT[g.system]} engine. Choose it in Settings > ${SYS[g.system]}.`, true);
  if (!isNative(g) && !CONSOLES[g.system].big) return toast(/^(ZIP|7Z)$/.test(g.format) ? "Extract this game's zip first. Split screen needs the plain game file." : `Split screen needs Joydrome's own ${SHORT[g.system]} engine. Choose it in Settings > ${SYS[g.system]}.`, true);
  if (!WAYS[g.system]) return toast(`${SYS[g.system]} games are for one player at a time here.`, true);
  let way = lastWay[g.system] || WAYS[g.system][0][0];
  const seats = [null, null, null, null]; // "pad0", "keys" or "friend:key"
  const sit = (who) => { if (seats.includes(who)) return false; const i = seats.indexOf(null); if (i < 0) return false; seats[i] = who; layer.render(); return true; };
  const rise = (i) => { seats.splice(i, 1); seats.push(null); layer.render(); };
  const who = (s) => {
    if (s === "keys") return ["Keyboard", "The keys from Settings"];
    if (s.startsWith("friend:")) return [nameOf(s.slice(7)), "Friend, on their computer"];
    const p = pads.get(+s.slice(3));
    return [nameFor(holderOf(+s.slice(3))), p ? padName(p.id) : "Controller"];
  };
  const saveNote = () => { const signed = seats.slice(1).filter((s) => s && s.startsWith("pad") && personOf(s).kind === "acc").map((s) => nameFor(personOf(s))); const one = seats[0] ? nameFor(personOf(seats[0])) : "Player 1";
    if (way !== "shared") return `Everyone who is signed in plays with their own saves. Guests keep a set on this computer.`;
    return `${one}'s saves are used` + (signed.length && ["ps1", "ps2"].includes(g.system) && personOf(seats[1] || "").kind === "acc" ? `, and ${nameFor(personOf(seats[1]))}'s memory card is in slot 2.` : "."); };
  const taken = () => seats.filter(Boolean).length;
  const go = () => {
    const n = taken();
    if (n < 2) return toast("At least two players have to join first", true);
    const [, kind, , most] = WAYS[g.system].find(([k]) => k === way);
    if (most && n > most) return toast(`"${kind}" is for ${most} players on this console. Someone has to leave, or choose A screen each.`, true);
    lastWay[g.system] = way;
    layer.close();
    play(g, null, { players: n, split: way === "shared" ? "shared" : "own", link: way === "link", seats: seats.slice(0, n) });
  };
  const layer = openLayer((l) => {
    const pals = friends().filter((f) => f.status === "friend" && f.live && !seats.includes("friend:" + f.code));
    return h("div", { class: "panel one lobby" }, h("section", {},
      h("h3", {}, "Split screen"), h("p", { class: "note" }, g.title),
      h("div", { class: "seats" }, seats.map((s, i) => h("div", { class: "seat" + (s ? " on" : ""), style: `--p:${PLAYER_COLORS[i]}` },
        h("b", {}, "P" + (i + 1)), h("strong", {}, s ? who(s)[0] : "Open"), h("small", {}, s ? who(s)[1] : "Press a button to join"),
        s && s.startsWith("pad") && h("button", { class: "quiet", "data-key": "sp-w" + i, onclick: () => openWho(+s.slice(3)) }, "Who?"),
        s && h("button", { class: "quiet", "data-key": "sp-x" + i, onclick: () => rise(i) }, "Leave")))),
      h("div", { class: "row" }, !seats.includes("keys") && h("button", { "data-key": "sp-keys", onclick: () => sit("keys") }, "Add the keyboard"),
        pals.map((f) => h("button", { "data-key": "sp-f" + f.code, onclick: () => sit("friend:" + f.code) }, "Seat " + f.name))),
      h("h4", {}, "How to play"),
      h("div", { class: "ways" }, WAYS[g.system].map(([k, t, note]) => h("button", { "aria-pressed": String(way === k), "data-key": "sp-w" + k, onclick: () => { way = k; l.render(); } }, h("strong", {}, t), h("small", {}, note)))),
      h("div", { class: "row", style: "margin-top:20px" },
        h("button", { class: "main", "data-first": true, "data-key": "sp-go", onclick: go }, taken() < 2 ? "Waiting for players" : `Start with ${taken()} players`),
        h("button", { class: "quiet", "data-key": "sp-back", onclick: () => l.close() }, "Back")),
      h("p", { class: "note", style: "margin-top:14px" }, saveNote())));
  });
  // Any button on a controller that has no seat yet takes the next one.
  layer.join = (index) => sit("pad" + index);
  layer.keyboard = (e) => e.code === "KeyX" && sit("keys");
  if (pads.size) sit("pad" + (pads.has(lastPad) ? lastPad : pads.keys().next().value)); else sit("keys");
  const f = $("[data-first]", layer.el); if (f) f.focus();
}

// Friends with a seat are invited as soon as the game is up.
function inviteSeats() {
  if (!playing || !playing.split) return;
  playing.split.seats.forEach((s, i) => { if (s && s.startsWith("friend:")) invite(s.slice(7), "seat", i + 1); });
}
