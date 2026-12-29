"use strict";
/* Messages and voice between friends. Both go straight from one computer to
   the other over the same encrypted connection as games do. A message to
   someone who is away waits here and goes out when they come online. */

let chats = {}; // key -> { list: [{ id, me, text, at, wait }], seen }
const saveChats = guard(() => api("/api/doc/chats", chats, "PUT"));
const chatOf = (code) => (chats[code] ??= { list: [], seen: 0 });
const unread = (code) => (chats[code] ? chats[code].list.filter((m) => !m.me && m.at > chats[code].seen).length : 0);
const PHRASES = ["Nice!", "Wait for me", "Good game", "One more?", "Help!", "My turn", "Look at this", "Be right back"];
const phrases = () => (prefs.phrases && prefs.phrases.length ? prefs.phrases : PHRASES);
async function startChats() { try { chats = await api("/api/doc/chats"); } catch { chats = {}; } }
let chatOpen = "";
const SAY_PART = 3000; // characters in one piece; there is no limit on how long a message is
function postTo(code, m) {
  const l = live_.get(code);
  if (!l || !l.conn.open || (l.info && l.info.phone)) return false; // the iPhone app has no messages
  const n = Math.ceil(m.text.length / SAY_PART) || 1;
  for (let i = 0; i < n; i++) send(l.conn, { t: "say", id: m.id, i, n, text: m.text.slice(i * SAY_PART, (i + 1) * SAY_PART) });
  return true;
}
function say(code, text) {
  if (!text.trim()) return;
  const m = { id: hexId(), me: true, text, at: Date.now() }, c = chatOf(code);
  if (!postTo(code, m)) m.wait = true;
  c.list.push(m); c.list = c.list.slice(-300); c.seen = Date.now(); saveChats();
  for (const l of layers) l.render();
}
const words = new Map();
Object.assign(MORE, {
  say(code, m) {
    const n = Number(m.n), i = Number(m.i), k = code + String(m.id).slice(0, 40);
    if (!(n > 0 && n <= 4000 && i >= 0 && i < n) || typeof m.text !== "string" || m.text.length > SAY_PART * 2) return;
    const w = words.get(k) || { got: 0, parts: [] }; if (w.parts[i] !== undefined) return;
    words.set(k, w); w.parts[i] = m.text; if (++w.got < n) return;
    words.delete(k);
    const c = chatOf(code), text = w.parts.join("").replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, ""), id = clean(m.id);
    if (!text.trim() || c.list.some((x) => x.id === id && !x.me)) return;
    c.list.push({ id, me: false, text, at: Date.now() }); c.list = c.list.slice(-300);
    if (chatOpen === code) c.seen = Date.now();
    else notify("say-" + code, code, nameOf(code), text, () => openChat(code), "Reply");
    saveChats(); if (mode === "browse") render(); else for (const l of layers) l.render();
  },
  talk(code) { voice.asked.add(code); notify("talk-" + code, code, `${nameOf(code)} wants to talk`, "", () => { if (voice.asked.has(code)) voice.toggle(code); }, "Answer"); for (const l of layers) l.render(); if (mode === "browse") { render(); if (!layers.length) voice.ask(code); } },
  hush(code) { voice.lost(code, true); },
});
function catchUp(code) { // they just came online
  const c = chats[code]; let n = 0;
  if (c) for (const m of c.list) if (m.me && m.wait && postTo(code, m)) { delete m.wait; n++; }
  if (n) saveChats();
  dares.catchUp(code);
}

function openChat(code) {
  let text = "";
  chatOpen = code; unnotify("say-" + code);
  const layer = openLayer((l) => {
    const c = chatOf(code); if (c.list.some((m) => m.at > c.seen)) { c.seen = Date.now(); saveChats(); }
    const go = (t) => { say(code, t); text = ""; const i = $("[data-key=chat-in]", l.el); if (i) i.value = ""; l.render(); down(); };
    return h("div", { class: "panel one chat" }, h("section", {}, h("div", { class: "with" }, face(code, nameOf(code), live_.has(code)), h("h3", {}, nameOf(code))), h("p", { class: "note" }, live_.has(code) ? "Online" : "Offline. What you write now arrives when they open Joydrome while you are online too."),
      h("div", { class: "talk" }, c.list.length ? c.list.map((m) => h("p", { "data-key": "m-" + m.id, class: m.me ? "mine" : "" }, h("span", {}, m.text), h("small", {}, when(m.at) + (m.wait ? ", waiting" : "")))) : h("p", { class: "empty_" }, "No messages yet")),
      h("div", { class: "row phrases" }, phrases().map((p, i) => h("button", { "data-key": "ph-" + i, onclick: () => go(p) }, p))),
      h("div", { class: "entry" }, h("input", { type: "text", "data-key": "chat-in", "data-first": true, placeholder: "Write a message", "aria-label": "Message", autocomplete: "off", value: text, oninput: (e) => { text = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") go(e.target.value); } }), h("button", { class: "main", "data-key": "chat-go", onclick: () => go($("[data-key=chat-in]", l.el).value) }, "Send")),
      h("div", { class: "row", style: "margin-top:14px" }, h("button", { "data-key": "chat-talk", onclick: () => voice.toggle(code) }, voice.label(code)), h("button", { "data-key": "chat-ph", onclick: openPhrases }, "Change the quick messages"), h("button", { class: "quiet", "data-key": "chat-ok", onclick: () => l.close() }, "Done"))));
  }, () => { chatOpen = ""; render(); });
  const down = () => { const t = $(".talk", layer.el); if (t) t.scrollTop = t.scrollHeight; };
  down();
}
function openPhrases() {
  const list = [...phrases()]; while (list.length < 8) list.push("");
  openLayer((l) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Quick messages"), h("p", { class: "note" }, "The ones you can send without leaving a game."),
    h("div", { class: "menu" }, list.map((p, i) => h("input", { type: "text", "data-key": "pe-" + i, "aria-label": "Quick message " + (i + 1), value: p, oninput: (e) => { list[i] = e.target.value; } }))),
    h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-first": true, "data-key": "pe-ok", onclick: () => { setPref("phrases", list.map((x) => x.trim()).filter(Boolean)); l.close(); } }, "Done"), h("button", { "data-key": "pe-reset", onclick: () => { setPref("phrases", []); l.close(); } }, "Back to the usual ones")))));
}
// A small list over the running game. The game goes on behind it.
function openSay(code) {
  const pals = code ? friends().filter((f) => f.code === code) : onlinePals();
  if (!pals.length) return toast(friendCount() ? "None of your friends are online right now" : "Add friends to send them messages", true);
  const play_ = [...guests.keys()], to = code ? [code] : play_.length ? play_ : pals.map((f) => f.code);
  releaseAll();
  openLayer((l) => h("div", { class: "panel small says" }, h("section", {}, h("h3", {}, to.length === 1 ? "To " + nameOf(to[0]) : play_.length ? "To everyone in the game" : "To every friend online"),
    h("div", { class: "menu two" }, phrases().map((p, i) => h("button", { "data-key": "qs-" + i, "data-first": !i, onclick: () => { for (const c of to) say(c, p); l.close(); toast(`Sent: ${p}`); } }, p))), h("button", { class: "quiet", "data-key": "qs-no", onclick: () => l.close() }, "Back"))), muteUntilReleased);
}

/* ---------- voice ---------- */
const voice = {
  calls: new Map(), asked: new Set(), asking: new Set(), mic: null, muted: false,
  label(code) { return this.calls.has(code) ? "Stop talking" : this.asked.has(code) ? "Answer" : this.asking.has(code) ? "Cancel the call" : "Talk"; },
  async open() {
    if (this.mic && this.mic.getAudioTracks().some((t) => t.readyState === "live")) return this.mic;
    try { this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(prefs.micId ? { deviceId: { ideal: prefs.micId } } : {}) } }); }
    catch (e) { throw new Error(e.name === "NotAllowedError" ? "Joydrome may not use your microphone. When the window asks, choose Allow with the mouse. If it does not ask, check Windows Settings > Privacy > Microphone." : "No microphone was found"); }
    for (const t of this.mic.getAudioTracks()) t.enabled = !this.muted;
    return this.mic;
  },
  async toggle(code) {
    if (crew.on && crew.list().some(([pk]) => pk === code)) return crew.panel(); // already talking there
    try {
      if (this.calls.has(code)) { tell(code, { t: "hush" }); this.lost(code); toast("You stopped talking"); }
      else if (this.asked.has(code)) { const mic = await this.open(); this.asked.delete(code); if (!live_.has(code)) throw new Error(`${nameOf(code)} went offline`); this.keep(code, peer.call(live_.get(code).conn.peer, mic, { metadata: { voice: 1 } })); }
      else if (this.asking.has(code)) { this.asking.delete(code); tell(code, { t: "hush" }); }
      else {
        if (!live_.has(code)) throw new Error(`${nameOf(code)} is offline`);
        this.asking.add(code); this.show(); toast(`Calling ${nameOf(code)}`);
        try { await this.open(); } catch (e) { this.asking.delete(code); throw e; }
        if (this.asking.has(code)) tell(code, { t: "talk" });
      }
    } catch (e) { toast(e.message, true); }
    this.show();
  },
  ask(code) {
    openLayer((l) => (this.asked.has(code) ? h("div", { class: "panel small" }, h("section", {}, h("h3", {}, `${nameOf(code)} wants to talk`), h("div", { class: "row", style: "margin-top:14px" }, h("button", { class: "main", "data-first": true, "data-key": "vo-yes", onclick: () => { l.close(); this.toggle(code); } }, "Answer"), h("button", { "data-key": "vo-no", onclick: () => { this.asked.delete(code); tell(code, { t: "hush" }); l.close(); render(); } }, "Not now"))))
      : h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "The call has ended"), h("button", { class: "main", "data-key": "vo-ok", "data-first": true, onclick: () => l.close() }, "Done")))));
  },
  answer(call) { // only from someone you called yourself
    const code = call.peer.slice(PREFIX.length, PREFIX.length + 64);
    if (!this.asking.has(code) || !live_.has(code) || !this.mic) return call.close();
    this.asking.delete(code); call.answer(this.mic); this.keep(code, call);
  },
  keep(code, call) {
    const el = new Audio(); el.autoplay = true; el.volume = prefs.voiceVol;
    this.calls.set(code, { call, el });
    call.on("stream", (s) => { if (el.srcObject !== s) { el.srcObject = s; el.play().catch(() => {}); toast(`You are talking to ${nameOf(code)}`); } });
    call.on("close", () => { if (this.calls.get(code)?.call === call) this.lost(code, true); });
    this.show();
  },
  lost(code, said) {
    const was = this.calls.get(code); this.calls.delete(code);
    const waited = this.asking.delete(code), asked_ = this.asked.delete(code); unnotify("talk-" + code);
    if (was) { was.el.srcObject = null; was.call.close(); }
    if (said && (was || waited || asked_)) toast(was ? `${nameOf(code)} stopped talking` : waited ? `${nameOf(code)} cannot talk right now` : `${nameOf(code)} hung up`);
    if (!this.calls.size && !this.asking.size && this.mic) { for (const t of this.mic.getTracks()) t.stop(); this.mic = null; }
    this.show();
  },
  mute() { if (!this.calls.size) return toast("You are not talking to anyone right now", true); this.muted = !this.muted; for (const t of this.mic ? this.mic.getAudioTracks() : []) t.enabled = !this.muted; toast(this.muted ? "Your microphone is muted" : "Your microphone is on"); this.show(); },
  show() { hud("voice", this.calls.size ? `${this.muted ? "Muted" : "Talking"}: ${[...this.calls.keys()].map(nameOf).join(", ")}` : null); for (const l of layers) l.render(); if (mode === "browse") render(); },
};
function voiceRows() {
  return [h("h4", {}, "Voice"), field("How loud friends are", null, h("input", { type: "range", "data-key": "p-voiceVol", min: 0, max: 1, step: 0.05, value: prefs.voiceVol, oninput: (e) => { prefs.voiceVol = +e.target.value; for (const c of voice.calls.values()) c.el.volume = prefs.voiceVol; savePrefs(); } })),
    voice.calls.size > 0 && field("Microphone", null, h("button", { "data-key": "vo-mute", onclick: () => voice.mute() }, voice.muted ? "Unmute" : "Mute")),
    h("div", { class: "row" }, h("button", { "data-key": "on-ph", onclick: openPhrases }, "Change the quick messages"))];
}
