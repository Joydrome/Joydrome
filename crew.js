"use strict";
/* Parties: up to eight people who talk with each other, whatever each of them
   is doing. Everyone is connected to everyone, so nothing passes through a
   server and the party goes on when the one who started it leaves. */

const CREW = 8;
const crew = {
  on: null, asking: "", invites: new Map(), muted: false,
  /* on: { id, open, roster: key -> { name, slot, at, v, gone }, links: key -> { conn, ok, call, el, meter, talking, muted }, chat, invited, since } */
  list() { return this.on ? [...this.on.roster].filter(([, r]) => !r.gone).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1)) : []; },
  size() { return this.list().length; },
  host() { const l = this.list(); return l.length ? l[0][0] : ""; },
  ready() { if (!A || !me) { toast("Create an account first, so friends know who you are", true); openSettings("account"); return false; } if (!prefs.online || netState !== "online") { toast(prefs.online ? "Joydrome is still connecting. Try again in a moment." : "Go online first, in Settings > Friends and privacy", true); return false; } return true; },

  async start() {
    if (this.on || !this.ready()) return;
    this.begin(hexId() + hexId(), { [me.pk]: { name: A.name, slot, at: 1, v: 1 } }, true);
    this.hear(); this.show(); toast("Your party is ready. Invite friends into it."); // the microphone may take a while, the party does not
  },
  begin(id, roster, open) {
    this.on = { id, open, roster: new Map(Object.entries(roster)), links: new Map(), chat: [], invited: new Set(), since: Date.now(), waits: new Map() };
    this.muted = false; this.timer = setInterval(() => this.tend(), 1500); this.meters = setInterval(() => this.measure(), 150);
    for (const [pk] of this.on.roster) if (voice.calls.has(pk)) voice.lost(pk);
    shareStatus(); tunes.check();
  },
  // What the others hear. The microphone can come and go without a new connection.
  hear() { return (this.waking ??= this.wake().finally(() => { this.waking = null; this.show(); })); },
  async wake() {
    this.ctx ??= new AudioContext({ latencyHint: "interactive" }); if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
    if (!this.out) { this.out = this.ctx.createMediaStreamDestination(); this.gain = this.ctx.createGain(); this.gain.connect(this.out); }
    if (this.mic) return;
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(prefs.micId ? { deviceId: { ideal: prefs.micId } } : {}) } });
      if (!this.on) return this.deaf();
      this.src = this.ctx.createMediaStreamSource(this.mic); this.src.connect(this.gain); this.mine = this.ctx.createAnalyser(); this.mine.fftSize = 512; this.src.connect(this.mine); this.gain.gain.value = this.muted ? 0 : 1;
    } catch (e) { this.mic = null; if (!this.on) return; toast(e.name === "NotAllowedError" ? "You can listen, but nobody hears you: Joydrome may not use your microphone. Choose Allow with the mouse when the window asks." : "You can listen. No microphone was found.", true); }
  },
  deaf() { if (this.src) this.src.disconnect(); if (this.mic) for (const t of this.mic.getTracks()) t.stop(); this.mic = this.src = this.mine = null; },
  mute(on) { this.muted = on === undefined ? !this.muted : on; if (this.gain) this.gain.gain.value = this.muted ? 0 : 1; this.send({ t: "muted", on: this.muted }); toast(this.muted ? "Your microphone is muted" : "Your microphone is on"); this.show(); },

  /* ---- getting in ---- */
  invite(code) { const c = this.on; if (!c) return; if (this.size() >= CREW) return toast(`A party has room for ${CREW}`, true); c.invited.add(code); tell(code, { t: "crew-in", id: c.id, n: this.size(), names: this.list().map(([, r]) => r.name) }); toast(`Invited ${nameOf(code)} to the party`); this.show(); },
  async join(code, id) {
    if (this.on && this.on.id === id) return this.panel();
    if (!this.ready()) return;
    if (!live_.has(code)) return toast(`${nameOf(code)} is offline`, true);
    if (this.on) this.leave(true);
    this.asking = code; tell(code, { t: "crew-ask", id, slot }); this.show(); if (!this.open_ && mode === "browse") this.panel();
    setTimeout(() => { if (this.asking === code) { this.asking = ""; this.show(); toast("The party did not answer. Try again.", true); } }, 12000);
  },
  admit(code, m) {
    const c = this.on; if (!c || c.id !== m.id) return tell(code, { t: "crew-no", why: "gone" });
    const was = c.roster.get(code), full = this.size() >= CREW && !(was && !was.gone);
    if (full || !(c.open || c.invited.has(code))) return tell(code, { t: "crew-no", why: full ? "full" : "closed" });
    if (c.out && c.out.has(code) && !c.invited.has(code)) return tell(code, { t: "crew-no", why: "closed" });
    c.roster.set(code, { name: nameOf(code), slot: Math.min(3, Math.max(1, +m.slot || 1)), at: Math.max(0, ...[...c.roster.values()].map((r) => r.at)) + 1, v: (was ? was.v : 0) + 1 });
    tell(code, { t: "crew-ok", id: c.id, open: c.open, roster: Object.fromEntries(c.roster), tag: c.tag }); this.spread(); this.show();
  },
  spread() { this.send({ t: "roster", open: this.on.open, roster: Object.fromEntries(this.on.roster) }); shareStatus(); },
  // Two lists become one: for each person the newest word counts, and leaving beats staying.
  merge(r) {
    const c = this.on; let changed = false; if (!c || !r || typeof r !== "object") return false;
    for (const [pk, x] of Object.entries(r).slice(0, 64)) {
      if (!/^[0-9a-f]{64}$/.test(pk) || !x || nameProblem(x.name) || !(x.v > 0)) continue;
      const o = c.roster.get(pk); if (o && (o.v > x.v || (o.v === x.v && (o.gone || !x.gone)))) continue;
      const before = o && !o.gone; c.roster.set(pk, { name: x.name, slot: Math.min(3, Math.max(1, +x.slot || 1)), at: +x.at || 1, v: +x.v, gone: !!x.gone }); changed = true;
      if (pk === me.pk) { if (x.gone) { setTimeout(() => { this.leave(true, true); toast("You were taken out of the party", true); }, 0); return false; } continue; }
      if (!before && !x.gone) { toast(`${x.name} joined the party`); if (mode === "play") ping_(); } else if (before && x.gone) { this.cut(pk); toast(`${x.name} left the party`); }
    }
    if (this.size() > CREW && this.list().slice(CREW).some(([pk]) => pk === me.pk)) { this.leave(); toast("The party filled up just before you", true); return false; }
    return changed;
  },
  leave(quiet, out) {
    const c = this.on; if (!c) return;
    if (!out) { const r = c.roster.get(me.pk); if (r) c.roster.set(me.pk, Object.assign({}, r, { gone: true, v: r.v + 1 })); this.send({ t: "roster", open: c.open, roster: { [me.pk]: c.roster.get(me.pk) } }); }
    clearInterval(this.timer); clearInterval(this.meters); this.on = null;
    setTimeout(() => { for (const l of c.links.values()) this.close(l); }, 250);
    this.deaf(); hud("crew", null); if (!quiet) toast("You left the party"); shareStatus(); tunes.check(); this.show();
  },
  drop(pk) { const c = this.on, r = c && c.roster.get(pk); if (!r || r.gone) return; c.roster.set(pk, Object.assign({}, r, { gone: true, v: r.v + 1 })); (c.out ??= new Set()).add(pk); c.invited.delete(pk); this.spread(); setTimeout(() => this.cut(pk), 300); toast(`${r.name} is out of the party`); this.show(); },

  /* ---- everyone connected to everyone ---- */
  tend() {
    const c = this.on; if (!c || !me) return;
    if (!peer || netState !== "online") return;
    const mine_ = c.roster.get(me.pk); if (mine_ && !mine_.gone && mine_.slot !== slot) { c.roster.set(me.pk, Object.assign({}, mine_, { slot, v: mine_.v + 1 })); this.spread(); }
    for (const [pk, r] of this.list()) {
      if (pk === me.pk) continue;
      const l = c.links.get(pk), w = c.waits.get(pk) || { since: Date.now(), tried: 0 };
      if (l && l.ok && l.conn.open) { c.waits.delete(pk); if (me.pk < pk && !l.call && Date.now() - (l.rang || 0) > 4000) this.ring(pk, l); continue; }
      c.waits.set(pk, w);
      if (Date.now() - w.since > 45000) { c.waits.delete(pk); c.roster.set(pk, Object.assign({}, r, { gone: true, v: r.v + 1 })); this.cut(pk); this.spread(); toast(`${r.name} lost the connection to the party`); this.show(); continue; }
      if (!l && Date.now() - w.tried > (me.pk < pk ? 4000 : 9000) && (me.pk < pk || Date.now() - w.since > 6000)) { w.tried = Date.now(); const conn = peer.connect(inSlot(pk, r.slot), { label: "crew", metadata: { id: c.id }, reliable: true, serialization: "json" }); if (conn) this.wire(conn, pk); }
    }
  },
  greet(conn) { const m = /^playdeck4-([0-9a-f]{64})-\d$/.exec(conn.peer); if (!m || !this.on || !conn.metadata || conn.metadata.id !== this.on.id) return conn.close(); this.wire(conn, m[1]); },
  // Both prove who they are, and only people on the list get further.
  wire(conn, pk) {
    const c = this.on, l = { conn, ok: false, muted: false }, mine_ = nonce(), hello = () => send(conn, { t: "hello", nonce: mine_ });
    if (!c.links.has(pk)) c.links.set(pk, l);
    if (conn.open) hello(); else conn.on("open", hello);
    const timer = setTimeout(() => { if (!l.ok) conn.close(); }, 20000);
    const gone = () => { clearTimeout(timer); if (c.links.get(pk) === l) { this.close(l); c.links.delete(pk); this.show(); } };
    conn.on("close", gone); conn.on("error", gone);
    conn.on("data", async (d) => {
      if (this.on !== c || !me || !d || typeof d !== "object") return;
      if (l.ok) return this.got(pk, l, d);
      if (d.t === "hello") send(conn, { t: "auth", sig: me.sign(proof(clean(d.nonce), pk, me.pk)) });
      else if (d.t === "auth") {
        try { if (!Keys.schnorr.verify(Keys.unhex(d.sig), sha(proof(mine_, me.pk, pk)), Keys.unhex(pk))) throw new Error("bad proof"); } catch { return conn.close(); }
        for (let i = 0; i < 40 && this.on === c && !(c.roster.get(pk) && !c.roster.get(pk).gone); i++) await nap(250); // the list may still be on its way
        const r = c.roster.get(pk); if (this.on !== c || !r || r.gone) return conn.close();
        const was = c.links.get(pk); if (was && was !== l) { if (was.ok && was.conn.open) return conn.close(); this.close(was); }
        c.links.set(pk, l); l.ok = true; clearTimeout(timer); send(conn, { t: "roster", open: c.open, roster: Object.fromEntries(c.roster) }); send(conn, { t: "muted", on: this.muted }); if (N.pic) send(conn, { t: "face", pic: N.pic }); if (c.tag) send(conn, { t: "tag", tag: c.tag });
        if (me.pk < pk) this.ring(pk, l); this.show();
      }
    });
  },
  got(pk, l, d) {
    const c = this.on;
    if (d.t === "roster") { if (typeof d.open === "boolean") c.open = d.open; if (this.merge(d.roster)) { this.spread(); this.show(); } else this.show(); }
    else if (d.t === "muted") { l.muted = !!d.on; this.show(); }
    else if (d.t === "face") { const p = goodPic(d.pic); if (p) { cards.set(pk, Object.assign({}, cards.get(pk), { pic: p })); this.show(); } }
    else if (d.t === "tag") { c.tag = clean(d.tag).slice(0, 200); this.show(); }
    else if (d.t === "say" && typeof d.text === "string" && d.text.length <= 12000) { const text = d.text.replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, ""); const id = clean(d.id), o = c.chat.find((x) => x.id === id && x.pk === pk); if (o) o.text += text; else { c.chat.push({ id, pk, text, at: Date.now() }); c.chat = c.chat.slice(-200); } if (!d.more && !this.open_) notify("crew-say", pk, `${(c.roster.get(pk) || {}).name || "Someone"} in the party`, (o || c.chat.at(-1)).text, () => this.panel()); this.show(); }
  },
  send(m) { if (this.on) for (const l of this.on.links.values()) if (l.ok) send(l.conn, m); },
  say(text) { if (!text.trim() || !this.on) return; const id = hexId(); for (let i = 0; i < text.length; i += SAY_PART) this.send({ t: "say", id, text: text.slice(i, i + SAY_PART), more: i + SAY_PART < text.length }); this.on.chat.push({ id, pk: me.pk, text, at: Date.now() }); this.show(); },
  ring(pk, l) { if (!this.out) return; l.rang = Date.now(); const call = peer.call(l.conn.peer, this.out.stream, { metadata: { crew: this.on.id } }); if (call) this.keep(pk, l, call); },
  answer(call) { // only from someone on the list who proved who they are
    const pk = call.peer.slice(PREFIX.length, PREFIX.length + 64), c = this.on, l = c && c.links.get(pk);
    if (!l || !l.ok || call.metadata.crew !== c.id || l.conn.peer !== call.peer) return call.close();
    this.hear(); call.answer(this.out.stream); this.keep(pk, l, call); // they are heard right away, your microphone joins when it is ready
  },
  keep(pk, l, call) {
    if (l.call && l.call !== call) this.hang(l);
    l.call = call; l.el = new Audio(); l.el.autoplay = true; l.el.volume = this.volume(pk);
    call.on("stream", (s) => { if (l.call !== call || l.el.srcObject === s) return; l.el.srcObject = s; l.el.play().catch(() => {}); try { const a = this.ctx.createAnalyser(); a.fftSize = 512; this.ctx.createMediaStreamSource(s).connect(a); l.meter = a; } catch { /* only the light by the name is missing */ } this.show(); });
    call.on("close", () => { if (l.call === call) this.hang(l); });
  },
  hang(l) { const c = l.call; l.call = null; l.meter = null; l.talking = false; if (l.el) l.el.srcObject = null; if (c) c.close(); },
  close(l) { this.hang(l); if (l.conn) l.conn.close(); },
  cut(pk) { const l = this.on && this.on.links.get(pk); if (l) { this.on.links.delete(pk); this.close(l); } },
  volume: (pk) => ((prefs.crewVol || {})[pk] ?? 1) * prefs.voiceVol,
  measure() {
    const c = this.on; if (!c) return; const loud = (a) => { if (!a) return false; const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m > 0.035; };
    let was = this.talkers || ""; const now = Date.now(), names = [];
    for (const [pk, l] of c.links) { if (loud(l.meter)) l.until = now + 600; l.talking = now < (l.until || 0) && !l.muted; if (l.talking) names.push(pk); }
    if (!this.muted && loud(this.mine)) this.until = now + 600; this.talking = now < (this.until || 0) && !this.muted; if (this.talking) names.push(me.pk);
    this.talkers = names.join(); if (was === this.talkers) return;
    for (const el of document.querySelectorAll("[data-talk]")) el.classList.toggle("talking", names.includes(el.dataset.talk));
    const others = names.filter((pk) => pk !== me.pk).map((pk) => (c.roster.get(pk) || {}).name).filter(Boolean); hud("crew", mode === "play" && others.length ? others.join(", ") : null);
  },
  show() { drawCrew(); const n = this.on ? `${this.size()}${this.on.open}` : ""; if (n !== this.told) { this.told = n; shareStatus(); } for (const l of layers) l.render(); if (mode === "browse") render(); },

  /* ---- the panel ---- */
  panel() {
    let text = ""; this.open_ = true; unnotify("crew-say"); if (mode === "play" && !layers.length) releaseAll();
    const layer = openLayer((l) => {
      const c = this.on;
      if (!c && this.asking) return h("div", { class: "panel one" }, h("section", {}, h("div", { class: "with" }, face(this.asking, nameOf(this.asking), true, "big"), h("h3", {}, `Joining ${nameOf(this.asking)}'s party`)), h("div", { class: "row", style: "margin-top:16px" }, h("button", { "data-first": true, "data-key": "cw-stop", onclick: () => { this.asking = ""; this.show(); } }, "Cancel"))));
      if (!c) return h("div", { class: "panel one" }, h("section", {}, h("h3", {}, "Party"), h("p", { class: "note" }, `Up to ${CREW} people, talking with each other while everyone does what they like. You do not have to be in a game, and it goes on while people play.`),
        [...this.invites].filter(([code]) => live_.has(code)).map(([code, i]) => h("div", { class: "row", style: "margin:10px 0" }, h("button", { class: "main", "data-key": "cw-j" + code, onclick: () => this.join(code, i.id) }, `Join ${nameOf(code)}'s party`))),
        friends().filter((f) => f.live && f.live.info && f.live.info.crew && f.live.info.crew.open && !this.invites.has(f.code)).map((f) => h("div", { class: "row", style: "margin:10px 0" }, h("button", { "data-key": "cw-f" + f.code, onclick: () => this.join(f.code, f.live.info.crew.id) }, `Join ${f.name}'s party, ${f.live.info.crew.n} in it`))),
        h("div", { class: "row", style: "margin-top:14px" }, h("button", { class: "main", "data-first": true, "data-key": "cw-new", onclick: () => this.start() }, "Start a party"), h("button", { class: "quiet", "data-key": "cw-no", onclick: () => l.close() }, "Back"))));
      const boss = this.host() === me.pk, inIt = new Set(this.list().map(([pk]) => pk)), pals = onlinePals().filter((f) => !inIt.has(f.code)), go = () => { const i = $("[data-key=cw-say]", l.el); this.say(i ? i.value : text); text = ""; if (i) i.value = ""; const t = $(".talk", l.el); if (t) t.scrollTop = t.scrollHeight; };
      return h("div", { class: "panel crewbox" }, h("aside", {}, h("h2", {}, `Party, ${this.size()} of ${CREW}`),
        h("button", { class: this.muted || !this.mic ? "main" : "", "data-first": true, "data-key": "cw-mute", onclick: () => (this.mic ? this.mute() : this.hear()) }, !this.mic && this.waking ? "Starting your microphone" : !this.mic ? "Turn on my microphone" : this.muted ? "Unmute" : "Mute"),
        h("button", { "data-key": "cw-inv", onclick: () => this.pickPeople() }, "Invite friends"),
        mode === "play" && PD && PD.native && h("button", { "data-key": "cw-game", onclick: () => { let n = 0; for (const [pk] of this.list()) if (pk !== me.pk && live_.has(pk) && !guests.has(pk)) { const s = openSeats().find((x) => ![...guests.values()].some((g) => g.seat === x)); invite(pk, s ? "seat" : "watch", s || 0); n++; } if (!n) toast("Nobody here can be invited into the game. They have to be your friend, not only in the party.", true); } }, "Invite them into my game"),
        h("button", { "data-key": "cw-open", onclick: () => { c.open = !c.open; this.spread(); toast(c.open ? "Friends of everyone here can join" : "Only people who are invited can join"); this.show(); } }, c.open ? "Friends can join: on" : "Friends can join: off"),
        h("button", { class: "end", "data-key": "cw-out", onclick: () => { this.leave(); l.close(); } }, "Leave the party"), h("button", { "data-key": "cw-ok", onclick: () => l.close() }, "Done")),
      h("section", {}, h("div", { class: "crewlist" }, this.list().map(([pk, r]) => { const k = c.links.get(pk), mine_ = pk === me.pk, f = live_.get(pk), game = !mine_ && f && f.info && f.info.game;
        return h("div", { class: "mate" + ((mine_ ? this.talking : k && k.talking) ? " talking" : ""), "data-talk": pk, "data-key": "mate-" + pk }, face(pk, r.name, true), h("span", {}, h("strong", {}, r.name + (pk === this.host() ? " \u2605" : "")), h("small", {}, mine_ ? (!this.mic ? (this.waking ? "Starting your microphone" : "Listening only") : this.muted ? "Muted" : "You") : !k || !k.ok ? "Connecting" : k.muted ? "Muted" : game ? "Playing " + game : k.call ? "Here" : "Connecting the sound")),
          !mine_ && h("div", { class: "row" }, h("input", { type: "range", min: 0, max: 1, step: 0.1, value: (prefs.crewVol || {})[pk] ?? 1, "data-key": "cv-" + pk, "aria-label": `How loud ${r.name} is`, oninput: (e) => { prefs.crewVol = Object.assign({}, prefs.crewVol, { [pk]: +e.target.value }); if (k && k.el) k.el.volume = this.volume(pk); savePrefs(); } }), boss && h("button", { class: "quiet", "data-key": "ck-" + pk, onclick: () => this.drop(pk) }, "Take out"), !F.friends[pk] && h("button", { class: "quiet", "data-key": "cf-" + pk, onclick: () => { askFriend(pk, r.name); this.show(); } }, "Add friend"))); })),
        h("div", { class: "talk" }, c.chat.length ? c.chat.map((m) => h("p", { "data-key": "cm-" + m.id, class: m.pk === me.pk ? "mine" : "" }, m.pk !== me.pk && h("small", {}, (c.roster.get(m.pk) || {}).name || ""), h("span", {}, m.text))) : h("p", { class: "empty_" }, pals.length ? "Nobody has written anything" : "Invite friends, or let theirs join")),
        h("div", { class: "entry" }, h("input", { type: "text", "data-key": "cw-say", placeholder: "Write to the party", "aria-label": "Message to the party", autocomplete: "off", value: text, oninput: (e) => { text = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") go(); } }), h("button", { class: "main", "data-key": "cw-send", onclick: go }, "Send"))));
    }, () => { this.open_ = false; if (mode === "play") muteUntilReleased(); });
  },
  pickPeople() { openLayer((l) => { const inIt = new Set(this.list().map(([pk]) => pk)), pals = onlinePals().filter((f) => !inIt.has(f.code)); return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Invite friends"), h("div", { class: "menu" }, pals.map((f, i) => h("button", { class: "with", "data-key": "ci-" + f.code, "data-first": !i, onclick: () => this.invite(f.code) }, face(f.code, f.name, true), h("span", {}, f.name, h("small", {}, this.on && this.on.invited.has(f.code) ? "Invited" : f.live.info && f.live.info.game ? "Playing " + f.live.info.game : "Online"))))), !pals.length && h("p", { class: "note" }, "No other friends are online right now."), h("button", { class: "quiet", "data-key": "ci-ok", "data-first": !pals.length, onclick: () => l.close() }, "Done"))); }); },
};
Object.assign(MORE, {
  "crew-in"(code, m) { if (!/^[0-9a-f]{32}$/.test(m.id) || (crew.on && crew.on.id === m.id)) return; crew.invites.set(code, { id: m.id, n: Math.min(CREW, +m.n || 1) }); const names = (Array.isArray(m.names) ? m.names : []).map(clean).filter((x) => x && x !== nameOf(code)).slice(0, 7); notify("crew-" + code, code, `${nameOf(code)} invited you to a party`, names.length ? "With " + names.join(", ") : "Voice chat for up to eight", () => crew.join(code, m.id), "Join"); if (mode === "browse") { render(); if (!layers.length) openCrewInvite(code); } },
  "crew-ask"(code, m) { crew.admit(code, m); },
  "crew-no"(code, m) { if (crew.asking !== code) return; crew.asking = ""; crew.invites.delete(code); crew.show(); toast({ full: "That party is full", closed: "That party is only for people who are invited" }[m.why] || "That party is over", true); render(); },
  "crew-ok"(code, m) {
    if (crew.asking !== code || !/^[0-9a-f]{32}$/.test(m.id) || !m.roster || !m.roster[me.pk]) return;
    crew.asking = ""; crew.invites.delete(code); unnotify("crew-" + code); crew.begin(m.id, {}, m.open !== false); if (m.tag) crew.on.tag = clean(m.tag);
    for (const [pk, r] of Object.entries(m.roster).slice(0, 64)) if (/^[0-9a-f]{64}$/.test(pk) && r && !nameProblem(r.name)) crew.on.roster.set(pk, { name: r.name, slot: +r.slot || 1, at: +r.at || 1, v: +r.v || 1, gone: !!r.gone });
    crew.hear(); crew.show(); crew.tend(); toast(`You are in the party with ${crew.list().filter(([pk]) => pk !== me.pk).map(([, r]) => r.name).join(", ")}`); if (mode === "browse" && !layers.length) crew.panel(); crew.show();
  },
});
function openCrewInvite(code) {
  const i = crew.invites.get(code); if (!i) return;
  openLayer((l) => h("div", { class: "panel small" }, h("section", {}, h("div", { class: "with" }, face(code, nameOf(code), true, "big"), h("h3", {}, `${nameOf(code)} invited you to a party`)), h("p", { class: "note", style: "margin-top:12px" }, "You can talk while you play, browse, or do nothing at all."),
    h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "cj-yes", onclick: () => { l.close(); crew.join(code, i.id); } }, "Join"), h("button", { "data-key": "cj-no", onclick: () => { crew.invites.delete(code); unnotify("crew-" + code); l.close(); render(); } }, "Not now")))));
}
function drawCrew() { const b = $("#crewChip"); if (!b) return; b.hidden = !crew.on; if (crew.on) fill(b, svg(crew.muted ? ICON.hushed : ICON.mic), h("span", {}, `Party ${crew.size()}`)); }
$("#crewChip").addEventListener("click", () => crew.panel());
const crewNames = () => { const l = crew.list().filter(([pk]) => !A || pk !== A.pk).map(([, r]) => r.name); return !l.length ? "Only you so far" : l.length < 3 ? "With " + l.join(" and ") : `With ${l[0]}, ${l[1]} and ${l.length - 2} more`; };
// One button for both ways of talking.
const micSwitch = () => (crew.on ? crew.mute() : voice.mute());
