"use strict";
/* Everything friends send you in one list, with a sign when something new is
   waiting. When Joydrome is behind another window, Windows shows it too. */

let notes = []; // newest first: { id, key, from, title, text, at, seen, act, label }
const freshNotes = () => notes.filter((n) => !n.seen).length;
function notify(key, from, title, text, act, label_) {
  notes = [{ id: hexId(), key, from, title, text: text || "", at: Date.now(), seen: false, act, label: label_ || "Open" }, ...notes.filter((n) => n.key !== key)].slice(0, 60);
  noteCard(notes[0]);
  if (mode !== "play") chime("open"); else if (prefs.notes !== "quiet") ping_();
  if (prefs.notes !== "off" && (document.hidden || !document.hasFocus()) && window.Notification && Notification.permission === "granted") try { const n = new Notification(title, { body: text || "", icon: "/appicon", tag: key }); n.onclick = () => { window.focus(); n.close(); openNote(notes.find((x) => x.key === key)); }; } catch { /* Windows has them switched off */ }
  drawBell(); for (const l of layers) l.render();
}
// Takes back what is no longer true, such as an invitation that ended.
function unnotify(key) { const n = notes.length; notes = notes.filter((x) => x.key !== key); if (n !== notes.length) { drawBell(); for (const l of layers) l.render(); } }
function noteCard(n) {
  const el = h("div", { class: "toast person" }, n.from ? face(n.from, nameOf(n.from), true) : null, h("span", {}, h("strong", {}, n.title), n.text && h("small", {}, [...n.text].length > 160 ? [...n.text].slice(0, 160).join("") + "\u2026" : n.text), n.act && h("small", { class: "how" }, prefs.hotkey !== "off" && mode === "play" ? `Hold ${hotName()} and press ${label("right")}, or press N` : "")));
  $("#toasts").append(el); setTimeout(() => el.remove(), 6500);
}
function ping_() { try { ear ??= new AudioContext({ latencyHint: "interactive" }); const t = ear.currentTime, v = Math.max(0.12, prefs.uiSound) * 0.16; [880, 1318].forEach((f, i) => { const o = ear.createOscillator(), g = ear.createGain(), at = t + i * 0.09; o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22); o.connect(g).connect(ear.destination); o.start(at); o.stop(at + 0.25); }); } catch { /* no sound device */ } }
function drawBell() { const n = freshNotes(), b = $("#bell"); if (!b) return; b.hidden = !notes.length; b.classList.toggle("new", n > 0); fill(b, svg(ICON.bell), h("span", {}, String(n || ""))); hud("bell", mode === "play" && n ? `${n} new ${n === 1 ? "notification" : "notifications"}` : null); }
function openNote(n) { if (!n) return; n.seen = true; drawBell(); if (n.act) n.act(); }
function openNotes() {
  if (mode === "play" && !layers.length) releaseAll();
  openLayer((l) => h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Notifications"),
    notes.length ? h("ul", { class: "people" }, notes.map((n, i) => h("li", { "data-key": "nt_" + n.key, class: n.seen ? "" : "fresh" }, n.from ? face(n.from, nameOf(n.from), live_.has(n.from)) : h("span", { class: "face" }, "J"), h("span", {}, h("strong", {}, n.title), n.text && h("small", {}, n.text), h("small", { class: "when" }, when(n.at))),
      n.act && h("button", { class: n.seen ? "" : "main", "data-first": !i, "data-key": "no-" + n.key, onclick: () => { l.close(true); if (mode === "play") muteUntilReleased(); openNote(n); } }, n.label)))) : h("p", { class: "note" }, "Nothing yet. Messages, invitations and friend requests land here."),
    h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: notes.length ? "" : "main", "data-first": !notes.length, "data-key": "no-ok", onclick: () => l.close() }, "Done"), notes.length > 0 && h("button", { class: "quiet", "data-key": "no-clear", onclick: () => { notes = []; l.close(); drawBell(); } }, "Clear all"), winButton()))),
  () => { for (const n of notes) n.seen = true; drawBell(); if (mode === "play") muteUntilReleased(); });
}
const winButton = () => window.Notification && Notification.permission === "default" && h("button", { "data-key": "no-win", onclick: async () => { const r = await Notification.requestPermission(); toast(r === "granted" ? "Windows shows them too now" : "Windows notifications stay off", r !== "granted"); for (const l of layers) l.render(); } }, "Show them in Windows too");
function noteRows() {
  const p = window.Notification ? Notification.permission : "denied";
  return [h("h4", {}, "Notifications"), field("Messages, invitations and requests", "They always show inside Joydrome and stay in the list at the bell", prefChoice("notes", [["on", "With a sound"], ["quiet", "No sound during a game"], ["off", "Not in Windows"]])),
    p === "default" ? h("div", { class: "row" }, winButton()) : h("p", { class: "note" }, p === "granted" ? "Windows shows them when Joydrome is behind another window." : "Windows notifications are blocked for Joydrome. The list and the cards inside Joydrome still work.")];
}
$("#bell").addEventListener("click", openNotes);
