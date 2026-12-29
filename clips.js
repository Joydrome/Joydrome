"use strict";
/* The last seconds of play, always ready to keep: the picture and sound are
   packed as you play and only the newest part is held in memory. Nothing
   reaches the disk until you ask for it. */

const reel = {
  on: false, video: [], audio: [], cfg: null, acfg: null, busy: false, n: 0,
  secs: () => +prefs.clipLen || 0,
  async start(game) {
    this.stop();
    if (!this.secs() || !game || !game.native || !window.VideoEncoder || (playing && this.gaveUp === playing.game.id)) return;
    const run = ++this.n, a = game.seen(), hw = await this.pick(a);
    if (run !== this.n || !hw || PD !== game || mode !== "play") return;
    this.game = game; this.cfg = null; this.acfg = null; this.video = []; this.audio = []; this.count = 0; this.t = 0; this.last = 0; this.shape = a;
    this.c = new OffscreenCanvas(hw.width, hw.height); this.g = this.c.getContext("2d", { alpha: false }); this.codec = hw.codec.startsWith("avc") ? "avc" : "vp9";
    const bad = (e) => { console.warn("clips:", e.message); if (run === this.n) this.stop(); };
    this.enc = new VideoEncoder({ error: bad, output: (chunk, meta) => { if (run !== this.n) return; if (meta && meta.decoderConfig) this.cfg = meta; this.video.push(chunk); this.trim(); } });
    this.enc.configure(hw);
    this.on = true;
    this.listen(run).catch((e) => console.warn("clip sound:", e.message));
  },
  async pick(a) {
    const size_ = (h_) => { const hh = Math.round(h_ / 2) * 2, w = Math.round((h_ * a) / 2) * 2; return { width: Math.min(1280, w), height: hh, bitrate: h_ > 600 ? 6e6 : 3e6, framerate: 30, latencyMode: "realtime" }; };
    for (const o of [{ codec: "avc1.4d4020", ...size_(720), hardwareAcceleration: "prefer-hardware" }, { codec: "avc1.42e01f", ...size_(480) }, { codec: "vp09.00.31.08", ...size_(480) }])
      try { if (o.codec.startsWith("avc")) o.avc = { format: "avc" }; if ((await VideoEncoder.isConfigSupported(o)).supported) return o; } catch { /* the next one */ }
    return null;
  },
  // One picture out of two. Time only moves while the game does.
  take(canvas) {
    const now = performance.now();
    if (this.last && now - this.last < 29) return;
    if (this.enc.encodeQueueSize > 3) return;
    if (Math.abs(this.game.seen() - this.shape) > 0.02) return void this.start(this.game); // the game changed its picture
    this.t += this.last ? Math.min(100, now - this.last) : 0; this.last = now;
    this.g.drawImage(canvas, 0, 0, this.c.width, this.c.height);
    const f = new VideoFrame(this.c, { timestamp: Math.round(this.t * 1000) });
    this.enc.encode(f, { keyFrame: this.count++ % 60 === 0 }); f.close();
  },
  async listen(run) {
    const t = this.game.tiles[0];
    if (!t.sound || !window.AudioEncoder || !window.MediaStreamTrackProcessor) return;
    const out = speaker.ctx.createMediaStreamDestination(); t.sound.connect(out);
    this.unhear = () => { try { t.sound.disconnect(out); } catch { /* gone already */ } };
    const rate = speaker.ctx.sampleRate, base = { numberOfChannels: 2, sampleRate: rate, bitrate: 128000 };
    let cfg = null;
    for (const codec of ["mp4a.40.2", "opus"]) try { if ((await AudioEncoder.isConfigSupported({ codec, ...base })).supported) { cfg = { codec, ...base }; break; } } catch { /* the next one */ }
    if (!cfg || run !== this.n) return;
    this.sound = cfg.codec === "opus" ? "opus" : "aac"; this.rate = rate;
    let at = 0;
    const enc = this.aenc = new AudioEncoder({ error: (e) => console.warn("clip sound:", e.message), output: (chunk, meta) => { if (run !== this.n) return; if (meta && meta.decoderConfig) this.acfg = meta; this.audio.push(chunk); } });
    enc.configure(cfg);
    const rd = this.reader = new MediaStreamTrackProcessor({ track: out.stream.getAudioTracks()[0] }).readable.getReader();
    for (;;) {
      const { value: d, done } = await rd.read();
      if (done || run !== this.n) { if (d) d.close(); break; }
      if (!this.last || this.game.paused || this.game.backing) { d.close(); at = 0; continue; }
      const now = this.t * 1000 - d.duration;
      if (!at || Math.abs(at - now) > 200000) at = Math.max(0, now); // keeps in step with the picture
      const ch = Math.min(2, d.numberOfChannels), buf = new Float32Array(d.numberOfFrames * 2);
      for (let c = 0; c < 2; c++) d.copyTo(buf.subarray(c * d.numberOfFrames, (c + 1) * d.numberOfFrames), { planeIndex: Math.min(c, ch - 1), format: "f32-planar" });
      const same_ = new AudioData({ format: "f32-planar", sampleRate: d.sampleRate, numberOfFrames: d.numberOfFrames, numberOfChannels: 2, timestamp: Math.round(at), data: buf });
      at += d.duration; d.close();
      if (enc.state === "configured") enc.encode(same_); same_.close();
    }
  },
  trim() {
    const from = this.t * 1000 - this.secs() * 1e6;
    let k = 0;
    for (let i = 1; i < this.video.length; i++) if (this.video[i].type === "key") { if (this.video[i].timestamp <= from) k = i; else break; }
    if (!k) return;
    this.video.splice(0, k); const t0 = this.video[0].timestamp;
    let j = 0; while (j < this.audio.length && this.audio[j].timestamp < t0) j++;
    this.audio.splice(0, j);
  },
  // Smooth play comes first: on a computer that cannot do both, clips stop for this game.
  tired() { if (!this.on) return; this.stop(); this.gaveUp = playing && playing.game.id; toast("Clips are off for this game, so it stays smooth. Screenshots still work."); },
  stop() {
    this.n++; this.on = false; this.video = []; this.audio = [];
    if (this.unhear) this.unhear(); this.unhear = null;
    if (this.reader) this.reader.cancel().catch(() => {}); this.reader = null;
    for (const e of [this.enc, this.aenc]) if (e && e.state !== "closed") try { e.close(); } catch { /* closing already */ }
    this.enc = this.aenc = null;
  },
  async save() {
    if (!this.on || !this.cfg || this.video.length < 10) return toast(playing && this.gaveUp === playing.game.id ? "Clips are off for this game: this computer needs everything for the game itself" : !this.secs() ? "Clips are off. Turn them on in Settings > While you play." : !window.VideoEncoder ? "This browser cannot make clips" : "There is nothing to keep yet. Play a few seconds first.", true);
    if (this.busy) return;
    this.busy = true; hud("clip", "Saving clip");
    try {
      const video = [...this.video], t0 = video[0].timestamp, audio = this.audio.filter((c) => c.timestamp >= t0 && c.timestamp <= video.at(-1).timestamp + 40000), len = (video.at(-1).timestamp - t0) / 1e6;
      const m = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), fastStart: "in-memory", firstTimestampBehavior: "cross-track-offset",
        video: { codec: this.codec, width: this.c.width, height: this.c.height, frameRate: 30 }, ...(audio.length && this.acfg ? { audio: { codec: this.sound, numberOfChannels: 2, sampleRate: this.rate } } : {}) });
      video.forEach((c, i) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); m.addVideoChunkRaw(d, c.type, c.timestamp, Math.max(1, video[i + 1] ? video[i + 1].timestamp - c.timestamp : 33333), i ? undefined : this.cfg); });
      if (audio.length && this.acfg) audio.forEach((c, i) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); m.addAudioChunkRaw(d, c.type, c.timestamp, c.duration || 20000, i ? undefined : this.acfg); });
      m.finalize();
      await keepClip(new Blob([m.target.buffer], { type: "video/mp4" }), { game: playing ? playing.game : this.game.g, len });
      toast(`Kept the last ${Math.round(len)} seconds. It is under Clips.`);
    } catch (e) { toast(e.message, true); } finally { this.busy = false; hud("clip", null); }
  },
};

/* ---------- the gallery ---------- */
let clips = [];
const loadClips = async () => { clips = await api("/api/clips"); if (mode === "browse" && cat === "clips") render(); };
async function keepClip(blob, { game, len, from }) {
  const q = new URLSearchParams({ type: blob.type, game: game.id || "", title: game.title || "", system: game.system || "", len: String(len || 0), from: from || "" });
  const c = await api("/api/clips?" + q, blob, "PUT");
  clips.unshift(Object.assign({}, c, { size: blob.size }));
  if (mode === "browse") render();
  return c;
}
async function snapshot() {
  if (!PD || !PD.native) return;
  try { flashScreen(); await keepClip(await PD.shotNow(), { game: playing.game }); toast("Screenshot kept. It is under Clips."); } catch (e) { toast(e.message, true); }
}
function flashScreen() { const f = h("i", { class: "flash" }); $("#stage").append(f); setTimeout(() => f.remove(), 260); }
const clipUrl = (c) => "/clips/" + encodeURIComponent(c.name);
const clipFace = (c) => (c.kind === "shot" ? h("img", { src: clipUrl(c), alt: "", loading: "lazy" }) : h("video", { src: clipUrl(c) + "#t=1", muted: true, preload: "metadata", tabindex: "-1" }));
const clipNote = (c) => [c.kind === "shot" ? "Screenshot" : `${Math.round(c.len || 0) || ""}${c.len ? " seconds" : "Clip"}`, c.from && "from " + c.from, when(c.time)].filter(Boolean).join(", ");
const clipOn = (c) => { const g = gameById(c.game); return g ? onTab(g) : tab === "all" || c.system === tab; };
function clipItems() {
  const list = clips.filter((c) => clipOn(c));
  if (!list.length) return [{ key: "cl-none", title: "No clips yet", sub: "Keep your best moments while you play", pic: () => svg(ICON.clips), run: () => openSettings("extras"),
    info: () => [h("h2", {}, "No clips yet"), h("p", {}, `While playing, hold ${hotName()} and press ${label("square")} to keep the last ${prefs.clipLen === "0" ? 30 : prefs.clipLen} seconds, or ${label("triangle")} for a screenshot. ${HAND ? "" : "On a keyboard, F9 and F8."}`), h("p", {}, "The pause menu has both too.")] }];
  return [...list.map((c) => ({ key: "cl-" + c.name, title: c.title || c.name, sub: clipNote(c), pic: () => clipFace(c), run: () => openClip(c),
    info: () => [clipFace(c), h("h2", {}, c.title || c.name), h("p", {}, clipNote(c) + ". " + size(c.size) + "."), h("button", { class: "main", tabindex: "-1", onclick: () => openClip(c) }, c.kind === "shot" ? "Look at it" : "Watch")] })),
  { key: "cl-dir", title: "Open the clips folder", sub: "They are normal video and picture files", pic: () => svg(ICON.games), run: guard(() => api("/api/open", { which: "clips" })), info: () => [h("h2", {}, "Clips folder"), h("p", {}, "Clips are MP4 videos and screenshots are JPG pictures, so you can post them anywhere.")] }];
}
function openClip(c) {
  let sure = false;
  const face = c.kind === "shot" ? h("img", { src: clipUrl(c), alt: "", onclick: () => HAND && layer.close() }) : h("video", { src: clipUrl(c), autoplay: true, loop: true, controls: true, playsinline: true, tabindex: "-1" });
  if (c.kind !== "shot") face.volume = prefs.volume;
  const box = h("div", { class: "watch entry" }, face); // stays the same piece while the buttons change
  const go = (by) => { const l = clips.filter((x) => clipOn(x)), n = l[l.indexOf(c) + by]; if (n) { layer.close(true); openClip(n); } };
  const layer = openLayer((l) => h("div", { class: "panel one clipview" }, HAND && h("button", { class: "shut_", "aria-label": "Close", onclick: () => l.close() }, svg("M12 12l24 24M36 12L12 36")), h("section", {}, h("h3", {}, c.title || c.name), h("p", { class: "note" }, clipNote(c)), box,
    h("div", { class: "row" }, h("button", { class: "main", "data-first": true, "data-key": "cv-ok", onclick: () => l.close() }, "Done"),
      c.kind !== "shot" && h("button", { "data-key": "cv-play", onclick: () => (face.paused ? face.play() : face.pause()) }, "Play or pause"),
      h("button", { "data-key": "cv-send", onclick: () => sendClip(c) }, "Send to a friend"),
      c.kind === "shot" && gameById(c.game) && h("button", { "data-key": "cv-cover", onclick: guard(async () => { adopt(await api("/api/cover/" + c.game, await (await fetch(clipUrl(c))).blob(), "PUT")); render(); toast("It is the cover now"); }) }, "Use as cover"),
      h("button", { "data-key": "cv-prev", onclick: () => go(-1) }, "Newer"), h("button", { "data-key": "cv-next", onclick: () => go(1) }, "Older"),
      h("button", { "data-key": "cv-del", onclick: guard(async () => { if (!sure) { sure = true; return l.render(); } if (face.src) { face.pause && face.pause(); face.removeAttribute("src"); face.load && face.load(); } await api(clipUrl(c), undefined, "DELETE"); clips = clips.filter((x) => x !== c); l.close(); render(); }) }, sure ? "Press again to delete" : "Delete")))),
  () => { if (face.pause) face.pause(); });
}
const onlinePals = () => friends().filter((f) => f.status === "friend" && f.live);
// A short list of friends who are online; calls back with the one chosen.
function pickFriend(title, fn) {
  const list = onlinePals();
  if (!list.length) return toast(friendCount() ? "None of your friends are online right now" : "Add a friend first, under Friends on the home menu", true);
  openLayer((l) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, title), h("div", { class: "menu" }, onlinePals().map((f, i) => h("button", { "data-key": "pf-" + f.code, "data-first": !i, onclick: () => { l.close(); fn(f.code); } }, f.name)), h("button", { class: "quiet", "data-key": "pf-no", onclick: () => l.close() }, "Back")))));
}
const sendClip = (c) => pickFriend("Send it to", guard(async (code) => { const b = await (await fetch(clipUrl(c))).blob(); await sendGift(code, { kind: "clip", type: b.type, title: c.title, system: c.system, game: c.game, len: c.len }, b); toast(`Sent to ${nameOf(code)}`); }));

/* ---------- files that go straight to a friend ---------- */
const GIFT_MAX = 128 * 1024 * 1024, coming = new Map();
async function sendGift(code, about, blob) {
  const l = live_.get(code);
  if (!l || !l.conn.open) throw new Error(`${nameOf(code)} is offline`);
  if (blob.size > GIFT_MAX) throw new Error("That is too big to send to a friend");
  const raw = new Uint8Array(await blob.arrayBuffer()), n = Math.max(1, Math.ceil(raw.length / 9000)), id = hexId();
  if (raw.length > 2e6) hud("gift", `Sending to ${nameOf(code)}`);
  try {
    send(l.conn, { t: "gift", id, n, size: raw.length, ...about });
    for (let i = 0; i < n; i++) {
      if (!l.conn.open) throw new Error(`${nameOf(code)} went offline before it arrived`);
      while (l.conn.dataChannel && l.conn.dataChannel.bufferedAmount > 1.5e6 && l.conn.open) await nap(20);
      send(l.conn, { t: "piece", id, i, data: b64(raw.subarray(i * 9000, (i + 1) * 9000)) });
      if (n > 300 && i % 100 === 0) hud("gift", `Sending to ${nameOf(code)} ${Math.round((i / n) * 100)}%`);
    }
  } finally { hud("gift", null); }
}
const hexId = () => [...random(8)].map((x) => x.toString(16).padStart(2, "0")).join("");
const dropGifts = (code) => { for (const k of [...coming.keys()]) if (k.startsWith(code)) coming.delete(k); };
const MORE = {
  gift(code, m) {
    const need = Number(m.n), many = [...coming.keys()].filter((k) => k.startsWith(code)).length;
    if (!(need > 0 && need <= GIFT_MAX / 9000 + 1) || !(m.size >= 0 && m.size <= GIFT_MAX) || need !== Math.max(1, Math.ceil(m.size / 9000)) || many > 3) return;
    const wanted = m.kind === "clip" ? prefs.gifts : (m.kind === "dare" || m.kind === "darepic") && dares.asked.has(clean(m.dare));
    if (wanted) coming.set(code + clean(m.id), { about: m, need, got: 0, parts: [] });
  },
  piece(code, m) {
    const k = code + clean(m.id), g = coming.get(k), i = Number(m.i);
    if (!g || !(i >= 0 && i < g.need) || g.parts[i] || typeof m.data !== "string" || m.data.length > 14000) return;
    g.parts[i] = unb64(m.data);
    if (++g.got < g.need) return;
    coming.delete(k);
    const blob = new Blob(g.parts, { type: g.about.type === "image/jpeg" ? "image/jpeg" : g.about.type === "video/mp4" ? "video/mp4" : "" }), a = g.about;
    if (a.kind === "clip") { if (!blob.type) return; keepClip(blob, { game: { id: clean(a.game).slice(0, 64), title: clean(a.title) || "Clip", system: CONSOLES[a.system] ? a.system : "" }, len: Number(a.len) || 0, from: nameOf(code) }).then((k) => notify("clip-" + k.name, code, `${nameOf(code)} sent you a ${blob.type === "video/mp4" ? "clip" : "screenshot"}`, clean(a.title), () => openClip(k), "Watch"), (e) => toast(e.message, true)); }
    else dares.arrived(code, a, blob);
  },
};

/* ---------- showcase: the arcade machine nobody is playing ---------- */
const show_ = {
  on: 0, timer: 0,
  start() {
    if (this.on || mode !== "browse" || S.running || layers.length) return;
    const reel_ = [...clips.filter((c) => c.kind !== "shot"), ...clips.filter((c) => c.kind === "shot")].slice(0, 60), games = S.games.filter((g) => g.system && (g.hasArt || S.states.some((s) => s.id === g.id && s.thumb)));
    if (!reel_.length && !games.length) return toast("Keep a clip or add covers first, then the showcase has something to show", true);
    this.on = Date.now(); this.list = reel_.length ? reel_ : []; this.games = games; this.at = Math.floor(Math.random() * 1000);
    const el = $("#show"); el.hidden = false; el.replaceChildren(); document.body.classList.add("showing"); usePad(true); this.next(); tunes.check();
  },
  next() {
    if (!this.on) return;
    clearTimeout(this.timer);
    const el = $("#show"), k = this.at++, c = this.list.length && (k % 4 < 3 || !this.games.length) ? this.list[k % this.list.length] : null, g = c ? gameById(c.game) : this.games[k % this.games.length];
    const s = !c && S.states.find((x) => x.id === g.id && x.thumb), src = c ? clipUrl(c) : s ? `/states/${s.id}/${s.slot}.jpg` : `/art/${g.id}?v=${g.artVersion}`;
    const face = c && c.kind !== "shot" ? h("video", { src, autoplay: true, playsinline: true }) : h("img", { src, alt: "", class: "drift" });
    const sys = c ? c.system : g.system, card = h("div", { class: "reelcard", "data-sys": sys }, face.cloneNode && h("div", { class: "haze", style: face.tagName === "IMG" ? `background-image:url("${src}")` : "" }), face,
      h("div", { class: "plate" }, h("small", {}, SYS[sys] || "Joydrome"), h("strong", {}, c ? c.title : g.title), h("span", {}, c && c.from ? `Played by ${c.from}` : fingers() ? "Tap anywhere to close" : "Press any button to play"),
        HAND && h("div", { class: "row" }, h("button", { class: "main", onclick: () => { show_.stop(); if (g) chooseGame(g); } }, "Play this"), h("button", { onclick: () => show_.next() }, "Next"), h("button", { onclick: () => show_.stop() }, "Close"))));
    if (face.tagName === "VIDEO") { face.volume = Math.min(1, prefs.volume * 0.5); face.onended = () => this.next(); face.onerror = () => { this.timer = setTimeout(() => this.next(), 600); }; }
    el.append(card); setTimeout(() => { while (el.children.length > 1) el.firstChild.remove(); }, 900);
    this.timer = setTimeout(() => this.next(), face.tagName === "VIDEO" ? 65000 : 9000);
  },
  stop() { if (!this.on) return; this.on = 0; clearTimeout(this.timer); lastInput = Date.now(); $("#show").hidden = true; $("#show").replaceChildren(); document.body.classList.remove("showing"); muteUntilReleased(); tunes.check(); focusGame(); },
};
setInterval(() => { const m = +prefs.showcase; if (m && prefsLoaded && !show_.on && mode === "browse" && !layers.length && !document.hidden && Date.now() - lastInput > m * 60000 && (clips.length || S.games.some((g) => g.hasArt))) show_.start(); if (show_.on && (mode !== "browse" || layers.length || S.running)) show_.stop(); }, 5000);
