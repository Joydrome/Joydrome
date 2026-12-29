"use strict";
/* Phones as controllers. A phone on the same home network opens a small page
   from this computer, and from then on it counts as one more controller. */

const phonePads = new Map(); // number -> something that looks like a controller
let phoneWs = null, phoneUrls = [], phoneAt = 0;
const gamepads = () => [...navigator.getGamepads(), ...phonePads.values()];
function phoneListen() {
  if (phoneWs) return;
  const ws = phoneWs = new WebSocket(`ws://${location.host}/phones`); ws.binaryType = "arraybuffer";
  ws.onmessage = (e) => {
    const m = JSON.parse(new TextDecoder().decode(new Uint8Array(e.data, 1)));
    if (m.on === false) { phonePads.delete(m.n); return; }
    if (m.on) {
      const owner = clean(m.name) || "A";
      phonePads.set(m.n, { phone: true, n: m.n, id: owner === "A" ? "Phone" : `${owner}'s phone`, index: 50 + m.n, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        vibrationActuator: { playEffect: async (_, o) => phoneTell({ n: m.n, shake: Math.round(Math.max(o.strongMagnitude, o.weakMagnitude) * 100), ms: o.duration }), reset: async () => phoneTell({ n: m.n, shake: 0 }) } });
      setTimeout(phoneSay, 120); return;
    }
    const p = phonePads.get(m.n); if (!p) return;
    for (let i = 0; i < 17; i++) { const d = !!(m.b & (1 << i)); if (p.buttons[i].pressed !== d) p.buttons[i] = { pressed: d, value: d ? 1 : 0 }; }
    for (let i = 0; i < 4; i++) p.axes[i] = Math.max(-1, Math.min(1, m.a[i] / 127));
  };
  ws.onclose = () => { if (phoneWs === ws) phoneWs = null; phonePads.clear(); if (phoneUrls.length) setTimeout(phoneListen, 1000); };
}
const phoneTell = (m) => { if (phoneWs && phoneWs.readyState === 1) phoneWs.send(new TextEncoder().encode(JSON.stringify(m))); };
// Which buttons matter on this console, and which player the phone is.
const PHONE_KEYS = { nes: "1100", snes: "1111", gb: "1100", gbc: "1100", gba: "1100", sms: "1100", gg: "1100", gen: "1111", a26: "1000", a78: "1100" };
let phoneSaid = "";
function phoneSay() {
  if (!phonePads.size) { phoneSaid = ""; return; }
  const sys = playing && mode === "play" ? playing.game.system : "", key = [...pads.keys()].join() + sys;
  if (key === phoneSaid) return; phoneSaid = key;
  for (const [n, p] of phonePads) { const at = padNo(p.index); phoneTell({ n, player: at, color: PLAYER_COLORS[(at - 1) % 4] || PLAYER_COLORS[0], keys: PHONE_KEYS[sys] || "1111", sticks: sys ? !isCart(sys) : false, shoulders: !["nes", "gb", "gbc", "sms", "gg", "a78"].includes(sys), title: sys ? playing.game.title : "Joydrome", accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() }); }
}
setInterval(phoneSay, 500);

function qrPicture(text) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  const t = document.createElement("template"); t.innerHTML = `<svg class="qr" viewBox="0 0 ${n + 6} ${n + 6}" role="img" aria-label="Code to scan"><path fill="#fff" d="M0 0h${n + 6}v${n + 6}H0z"/><path fill="#000" shape-rendering="crispEdges" d="${d}"/></svg>`;
  return t.content.firstChild;
}
let phoneOpening = false;
const openPhone = guard(async () => {
  if (phoneOpening) return; phoneOpening = true; setTimeout(() => { phoneOpening = false; }, 1500);
  phoneUrls = (await api("/api/phone", { on: true })).urls; phoneAt = 0; phoneListen();
  openLayer((l) => { const url = phoneUrls[phoneAt]; return h("div", { class: "panel one phonebox" }, h("section", {}, h("h3", {}, "Use a phone as a controller"),
    h("div", { class: "scan" }, qrPicture(url), h("div", {}, h("ol", { class: "steps" }, h("li", {}, "Put the phone on the same Wi-Fi as this computer."), h("li", {}, "Point its camera at this picture and open the link."), h("li", {}, "Hold the phone sideways. It joins as the next player.")),
      h("p", { class: "note", style: "margin-top:14px" }, "Or type this in the phone's browser:"), h("p", { class: "code small_" }, url.replace("http://", "")),
      h("p", { class: "note" }, "Windows may ask whether Joydrome can use your network. Allow it for private networks."),
      phoneUrls.length > 1 && h("button", { "data-key": "ph-next", onclick: () => { phoneAt = (phoneAt + 1) % phoneUrls.length; l.render(); } }, "It does not open? Try another address"))),
    h("h4", {}, phonePads.size ? "Connected" : "No phone connected yet"), h("div", { class: "row" }, [...phonePads.values()].map((p) => h("span", { class: "chip" }, `${p.id}, player ${padNo(p.index)}`))),
    h("div", { class: "row", style: "margin-top:20px" }, h("button", { class: "main", "data-first": true, "data-key": "ph-ok", onclick: () => l.close() }, "Done"),
      h("button", { "data-key": "ph-off", onclick: guard(async () => { phoneUrls = []; await api("/api/phone", { on: false }); if (phoneWs) phoneWs.close(); phonePads.clear(); l.close(); toast("Phones are disconnected"); }) }, "Disconnect all phones")))); });
});
