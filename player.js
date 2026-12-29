"use strict";
// Runs one game. Lives in an iframe so that quitting a game throws away every
// bit of emulator memory. The main window drives it through window.PD.
(() => {
  const host = window.parent.PlayerHost;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* follows the mute switch */ }
  const HDR = { "X-Joydrome": "1" };
  const SCRIPTS = ["emulator.js", "nipplejs.js", "shaders.js", "storage.js", "gamepad.js", "GameManager.js", "compression.js"];
  const SAVE_ROOT = "/data/saves";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");

  const CORES = { ps1: "pcsx_rearmed", psp: "ppsspp", nds: "melonds", nes: "fceumm", snes: "snes9x", gb: "gambatte", gbc: "gambatte", gba: "mgba", gen: "genesis_plus_gx", sms: "genesis_plus_gx", gg: "genesis_plus_gx", a26: "stella2014", a78: "prosystem" };
  const BASE_OPTIONS = { nds: { melonds_touch_mode: "Mouse", melonds_threaded_renderer: "enabled" } };
  // Used when a game is too heavy for this computer: skip drawing some frames
  // so that the speed and the sound stay right.
  const EASE = { ps1: { pcsx_rearmed_frameskip_type: "auto" }, psp: { ppsspp_frameskip: "2", ppsspp_auto_frameskip: "enabled" }, nds: { melonds_audio_interpolation: "None" } };

  // Remembers what the emulator plays through, so that a friend watching over
  // the internet can hear it too. Nothing extra runs until someone joins.
  const speakers = new Set(), taps = new Map();
  // Phones keep sound off until somebody touches the screen, so every touch wakes it.
  const sounds = new Set();
  for (const k of ["AudioContext", "webkitAudioContext"]) if (window[k]) { const Real = window[k]; window[k] = class extends Real { constructor(...a) { const ready = host.sound && host.sound(); if (ready) { lent(ready); sounds.add(ready); return ready; } super(...a); sounds.add(this); } }; }
  // Safari starts sound only during a tap, and an engine waits for its sound. So the menu makes it ready during the
  // tap that starts the game, and lends it. What plays through it has to be heard by friends too.
  function lent(ctx) {
    const P = window.parent;
    P.joyTap = (n) => { if (n.context !== ctx) return; speakers.add(n); if (taps.has(ctx)) P.joyConnect.call(n, taps.get(ctx)); };
  }
  const wake = () => { for (const c of sounds) if (c.state !== "running" && c.state !== "closed") c.resume().catch(() => {}); };
  for (const t of ["touchend", "pointerup", "click", "keydown"]) window.addEventListener(t, wake, true);
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination) {
      speakers.add(this);
      if (taps.has(this.context)) connect.call(this, taps.get(this.context));
    }
    return connect.call(this, to, ...rest);
  };

  // Steady frames. The emulator draws 60 times a second, but it asks to be
  // called on every refresh of the monitor and then waits by itself. On a 120,
  // 144 or 240 Hz monitor that makes some frames last much longer than others.
  // Here it is only called when a frame is due, on the closest refresh.
  const realFrame = window.requestAnimationFrame.bind(window), FRAME = 1000 / 60;
  const waiting = new Map();
  let afterFrame = null;
  let gaps = [], frameId = 0, due = 0, lastTick = 0, refresh = FRAME, ticking = false, steady = true;
  window.requestAnimationFrame = (fn) => {
    waiting.set(++frameId, fn);
    if (!ticking) { ticking = true; realFrame(tick); }
    return frameId;
  };
  window.cancelAnimationFrame = (id) => waiting.delete(id);
  function tick(now) {
    const gap = now - lastTick; lastTick = now;
    // The monitor's real speed shows in the shorter gaps. Longer ones are only
    // frames that took a while to make.
    if (gap > 1 && gaps.push(gap) === 60) { gaps.sort((a, b) => a - b); refresh = gaps[15]; gaps = []; }
    const fast = steady && refresh < FRAME * 0.9; // a monitor close to 60 Hz needs no help
    if (!fast || now >= due - refresh / 2) {
      due = now - due > 100 ? now + FRAME : due + FRAME;
      if (gm && window.PD.mp && !paused) try { window.PD.mp.before(1); } catch (e) { console.error(e); }
      const run = [...waiting.values()];
      waiting.clear();
      for (const fn of run) try { fn(now); } catch (e) { if (e !== "unwind") console.error(e); }
      if (afterFrame) { const f = afterFrame; afterFrame = null; f(); }
    }
    if (waiting.size) realFrame(tick); else ticking = false;
  }

  let ejs, gm, info, prefs, volume = 0.8, paused = false, dead = false;
  const saveSeen = new Map(), saveStat = new Map();

  const loadScript = (src) => new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => bad(new Error("Missing part of the player: " + src));
    document.head.appendChild(s);
  });

  function download(url, onBytes) {
    return new Promise((ok, bad) => {
      const x = new XMLHttpRequest();
      x.open("GET", url); x.responseType = "arraybuffer";
      x.onprogress = (e) => onBytes && onBytes(e.loaded);
      x.onload = () => (x.status === 200 ? ok(x.response) : bad(new Error("Could not read " + url)));
      x.onerror = () => bad(new Error("Could not read " + url));
      x.send();
    });
  }

  function pickBios() {
    const list = info.bios || [];
    if (info.system !== "ps1" || !list.length || prefs.bios === "none") return null;
    if (list.includes(prefs.bios)) return prefs.bios;
    const want = { US: /(5501|7001|1001|7003|101)/, EU: /(5502|7502|1002|7002|102)/, JP: /(5500|7000|1000|7500|100)/ }[info.region || "US"];
    return list.find((n) => want.test(n)) || list[0];
  }

  // ---- memory cards: the files on disk are the real copy ----

  function walk(dir, out = []) {
    for (const n of gm.FS.readdir(dir)) {
      if (n === "." || n === "..") continue;
      const p = dir + "/" + n, st = gm.FS.stat(p);
      if (gm.FS.isDir(st.mode)) walk(p, out);
      else out.push(p);
    }
    return out;
  }
  function fingerprint(u8) { // FNV-1a over the whole file
    let h = 0x811c9dc5;
    for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 0x01000193);
    return u8.length + ":" + (h >>> 0);
  }
  let flushing = Promise.resolve();
  function flushSaves() {
    return (flushing = flushing.then(async () => {
      if (!gm || dead) return;
      if (info.system !== "psp" && ejs.started) { try { gm.functions.saveSaveFiles(); } catch (e) { console.warn(e); } }
      for (const p of walk(SAVE_ROOT)) {
        const st = gm.FS.stat(p), stamp = st.size + ":" + Number(st.mtime);
        if (saveStat.get(p) === stamp) continue; // untouched since last time
        saveStat.set(p, stamp);
        const data = gm.FS.readFile(p), mark = fingerprint(data);
        if (!data.length || saveSeen.get(p) === mark) continue;
        const rel = p.slice(SAVE_ROOT.length + 1);
        const res = await fetch(`/saves/${info.system}/${encodePath(rel)}`, { method: "PUT", headers: HDR, body: data });
        if (!res.ok) saveStat.delete(p);
        if (!res.ok) throw new Error("Your memory card could not be written to disk.");
        saveSeen.set(p, mark);
      }
    }).catch((e) => host.warn(e.message)));
  }

  // ---- start ----

  async function start(opts) {
    prefs = opts.prefs; volume = prefs.volume;
    const res = await fetch("/api/play/" + opts.id);
    info = await res.json();
    if (!res.ok) throw new Error(info.error);

    const disk = [];
    for (const rel of info.saves) disk.push([rel, new Uint8Array(await download(`/saves/${info.system}/${encodePath(rel)}`))]);

    for (const s of SCRIPTS) await loadScript("ejs/src/" + s);

    // Keep the emulator offline, and read the controller ourselves.
    EmulatorJS.prototype.checkForUpdates = () => {};
    GamepadHandler.prototype.loop = function () {};
    EmulatorJS.prototype.setupDisksMenu = function () {}; // Joydrome has its own disc menu
    EmulatorJS.prototype.startGameError = function (m) {
      this.failedToStart = true;
      host.failed(m === "Outdated graphics driver" || !document.createElement("canvas").getContext("webgl2")
        ? "This browser cannot use 3D graphics, which every game here needs."
        : "The emulator could not start this game. (" + m + ")");
    };

    const total = Math.max(info.size, 1);
    let loaded = 0;
    const origDownload = EmulatorJS.prototype.downloadFile;
    EmulatorJS.prototype.downloadFile = async function (path, cb, abs, o) {
      if (path === info.url && o.method === "GET") {
        host.progress("Loading game", loaded / total);
        try {
          const data = await download(info.url, (n) => host.progress("Loading game", (loaded + n) / total));
          host.progress("Starting", 1);
          return { data, headers: { "content-length": data.byteLength } };
        } catch { return -1; }
      }
      return origDownload.call(this, path, cb, abs, o);
    };

    const GM = EJS_GameManager.prototype;
    // Saves live in memory while playing and on disk for real; see flushSaves.
    GM.mountFileSystems = async function () { this.mkdir("/data"); this.mkdir(SAVE_ROOT); };
    const origCfg = GM.getRetroArchCfg;
    GM.getRetroArchCfg = function () {
      let c = origCfg.call(this).replace("video_smooth = false", "video_smooth = " + (prefs.filter !== "sharp")).replace("fastforward_ratio = 3.0", "fastforward_ratio = 4.0").replace("audio_latency = 64", "audio_latency = 96") + "menu_enable_widgets = \"false\"\nvideo_font_enable = \"false\"\n";
      if (info.system === "ps1") {
        // The pad type is read from a remap file. 517 is the core's DualShock,
        // 1 the original digital pad.
        const dev = prefs.ps1Pad === "digital" ? 1 : 517, dir = "/home/web_user/retroarch/userdata/remaps";
        this.writeFile(dir + "/PCSX-ReARMed/PCSX-ReARMed.rmp", `input_libretro_device_p1 = "${dev}"\ninput_libretro_device_p2 = "${dev}"\n`);
        c += `input_remapping_directory = "${dir}"\nauto_remaps_enable = "true"\n`;
      }
      return c;
    };
    GM.loadExternalFiles = async function () {
      for (const f of info.extra) {
        const data = await download(f.url, (n) => host.progress("Loading game", (loaded + n) / total));
        loaded += data.byteLength;
        this.FS.writeFile("/" + f.name, new Uint8Array(data));
      }
    };

    const bios = pickBios();
    const config = {
      gameUrl: info.url, dataPath: "ejs/", system: CORES[info.system],
      gameName: info.slug, startOnLoad: true, threads: info.system === "psp" || (info.system === "nds" && typeof SharedArrayBuffer !== "undefined"), cacheLimit: 1, volume,
      disableLocalStorage: true, disableDatabases: true, noAutoFocus: true, defaultControllers: { 0: {}, 1: {}, 2: {}, 3: {} },
      biosUrl: bios ? "/bios/" + encodeURIComponent(bios) : undefined,
      defaultOptions: Object.assign({}, BASE_OPTIONS[info.system], (prefs.core || {})[info.system]), shaders: {},
    };
    host.progress("Getting the player ready", 0);
    ejs = window.EJS_emulator = new EmulatorJS("#game", config);

    ejs.on("saveDatabaseLoaded", (FS) => {
      gm = ejs.gameManager;
      ejs.functions.exit = []; // the frame is thrown away on quit, so there is nothing to tidy up
      // Hand large buffers to the virtual disk instead of copying them, or a
      // 1.5 GB game would need 3 GB of memory.
      const write = FS.writeFile;
      FS.writeFile = (p, d, o) => write.call(FS, p, d, d.length > 16e6 ? Object.assign({ canOwn: true }, o) : o);
      for (const [rel, data] of disk) {
        const p = SAVE_ROOT + "/" + rel;
        gm.writeFile(p, data);
        saveSeen.set(p, fingerprint(data));
      }
    });
    ejs.on("start", async () => {
      gm = ejs.gameManager;
      ejs.enableMouseLock = false;
      if (info.system === "nds") startStylus();
      setPicture(prefs);
      setVolume(volume);
      if (opts.state) {
        const r = await fetch(opts.state);
        if (r.ok) {
          const data = new Uint8Array(await r.arrayBuffer());
          for (let i = 0; i < 400 && gm.getFrameNum() < 20; i++) await sleep(25);
          gm.loadState(data);
        } else host.warn("That save state could not be read, so the game started from the beginning.");
      }
      host.started(info, gm.getDiskCount());
      setInterval(() => { if (!paused) flushSaves(); }, 20000);
      setInterval(watchSpeed, 2000);
    });
  }

  // ---- is it running at full speed? ----
  const speed = { last: 0, at: 0, now: 1, slow: 0, eased: false, sum: 0, n: 0, low: 1 };
  function watchSpeed() {
    const f = gm.getFrameNum(), t = performance.now();
    const part = (f - speed.last) / ((t - speed.at) / FRAME), skip = !speed.at || paused || document.hidden || t - speed.at > 2600 || fastOn;
    speed.last = f; speed.at = t;
    if (skip) return;
    speed.now = Math.min(1, part); speed.sum += speed.now; speed.n++; speed.low = Math.min(speed.low, speed.now);
    speed.slow = part < 0.93 ? speed.slow + 1 : 0;
    if (speed.slow < 4) return;
    speed.slow = 0;
    if (!speed.eased && prefs.autoEase !== false) {
      speed.eased = true;
      for (const [k, v] of Object.entries(EASE[info.system] || {})) gm.setVariable(k, v);
      host.slow(false);
    } else host.slow(true);
  }
  let fastOn = false, cardName = "";
  function stats() {
    if (!cardName) try {
      const g = document.createElement("canvas").getContext("webgl2"), x = g.getExtension("WEBGL_debug_renderer_info");
      cardName = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER));
      const lose = g.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    } catch { cardName = "unknown"; }
    return { now: speed.now, average: speed.n ? speed.sum / speed.n : 1, low: speed.low, hz: Math.round(1000 / refresh), card: cardName, eased: speed.eased };
  }

  // ---- controls used by the main window ----

  function setVolume(v) { volume = v; if (ejs && ejs.started) ejs.setVolume(paused ? 0 : v); }
  function setPicture(p) {
    document.getElementById("scan").classList.toggle("on", p.filter === "crt");
  }
  function setPaused(p) {
    if (!ejs || !ejs.started || p === paused || (p && window.PD.mp)) return;
    paused = p;
    setVolume(volume);
    gm.toggleMainLoop(p ? 0 : 1);
  }
  // A small JPEG of the current picture, for the save slots.
  function thumbnail() {
    return new Promise((done) => {
      const timer = setTimeout(() => { console.warn("no thumbnail in time"); done(null); }, 1200);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        try {
          const src = ejs.canvas, c = document.createElement("canvas");
          c.width = 480; c.height = Math.max(1, Math.round(480 * src.height / src.width));
          c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
          c.toBlob((b) => { clearTimeout(timer); done(b); }, "image/jpeg", 0.82);
        } catch { clearTimeout(timer); done(null); }
      }));
    });
  }
  async function saveState(slot, thumb) {
    const data = gm.getState();
    const put = (name, b) => fetch(`/states/${info.id}/${name}`, { method: "PUT", headers: HDR, body: b });
    const r = await put(slot + ".state", data);
    if (!r.ok) throw new Error((await r.json()).error);
    if (thumb) await put(slot + ".jpg", thumb);
    else await fetch(`/states/${info.id}/${slot}.jpg`, { method: "DELETE", headers: HDR });
  }
  async function loadState(slot) {
    const r = await fetch(`/states/${info.id}/${slot}.state`);
    if (!r.ok) throw new Error("That slot could not be read.");
    const data = new Uint8Array(await r.arrayBuffer());
    setPaused(false);
    await sleep(50);
    gm.loadState(data);
  }
  function coreOptions() {
    return (gm.getCoreOptions() || "").split("\n").map((line) => {
      const [name, vals] = line.split("; ");
      if (!vals) return null;
      const list = vals.split("|").map((v) => v.replace("(Default) ", ""));
      const [key, def] = name.split("|");
      return list.length > 1 ? { key, def: def || list[0], values: [...new Set(list)] } : null;
    }).filter(Boolean);
  }

  // ---- DS touch screen: the mouse works directly, and the right stick moves a
  // stylus that R2 or R3 presses down ----
  const pen = { x: 0.5, y: 0.75, vx: 0, vy: 0, down: false, shown: 0 };
  function startStylus() {
    document.body.style.cursor = "crosshair";
    const dot = document.getElementById("pen");
    // The engine moves its stylus by steps of a mouse. So it is pushed into the corner first, and from there every
    // place on the lower screen is a known number of steps away.
    const at = { x: 0, y: 0, lost: 0 }, tell = (type, dx, dy, b) => {
      const e = new Event(type, { bubbles: false, cancelable: true }); Object.assign(e, { screenX: 0, screenY: 0, clientX: 0, clientY: 0, pageX: 0, pageY: 0, offsetX: 0, offsetY: 0, movementX: dx, movementY: dy, button: 0, buttons: b, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false }); ejs.canvas.dispatchEvent(e);
    };
    for (const k of ["mousedown", "mousemove", "mouseup"]) ejs.canvas.addEventListener(k, (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
    const follow = (now) => { // once a frame; answers whether the stylus is where it should be
      if (!at.lost || now - at.lost > 30000 && !pen.was) { tell("mousemove", -9999, -9999, 0); at.x = at.y = 0; at.lost = now; return false; }
      const x = Math.round(pen.x * 255), y = Math.max(0, Math.min(191, Math.round((pen.y - 0.5) * 384))); if (x === at.x && y === at.y) return true;
      tell("mousemove", x - at.x, y - at.y, pen.was ? 1 : 0); at.x = x; at.y = y; return false;
    };
    for (const k of ["mousedown", "mousemove", "mouseup"]) window.addEventListener(k, (e) => { // the mouse, on the lower screen
      if (!e.isTrusted || (k !== "mousedown" && !pen.mouse)) return; const r = ejs.canvas.getBoundingClientRect(), A = aspect(), w = Math.min(r.width, r.height * A), hh = w / A, x = (e.clientX - r.left - (r.width - w) / 2) / w, y = (e.clientY - r.top - (r.height - hh) / 2) / hh;
      if (k === "mousedown" && (e.button || x < 0 || x > 1 || y < 0.5 || y > 1)) return; pen.mouse = k !== "mouseup"; window.PD.pen(x, Math.max(0.501, y), pen.mouse); }, true);
    let last = performance.now();
    (function step(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const moving = pen.vx || pen.vy;
      if (moving) {
        const k = innerHeight / innerWidth;
        pen.x = Math.min(0.999, Math.max(0, pen.x + pen.vx * dt * 0.7 * k)); pen.y = Math.min(0.999, Math.max(0.501, pen.y + pen.vy * dt * 0.7));
      }
      if (moving || pen.moved || pen.down !== pen.was) pen.shown = now + 2500;
      pen.moved = false; const there = follow(now);
      if (pen.down && !pen.was) { if (there) { pen.was = true; tell("mousedown", 0, 0, 1); } } else if (!pen.down && pen.was) { pen.was = false; tell("mouseup", 0, 0, 0); }
      dot.hidden = now > pen.shown;
      dot.className = pen.down ? "down" : "";
      { const A = aspect(), w = Math.min(innerWidth, innerHeight * A), hh = w / A; dot.style.left = (innerWidth - w) / 2 + pen.x * w + "px"; dot.style.top = (innerHeight - hh) / 2 + pen.y * hh + "px"; }
      requestAnimationFrame(step);
    })(last);
  }
  /* What the online play in together.js needs from an engine: a look into the
     PlayStation's memory, where our own games keep a block for it, and the whole
     game as one piece. The same questions as in corehost.c. */
  let box = -1;
  const heap = () => ejs.Module ? ejs.Module.HEAPU8 : gm.Module.HEAPU8;
  function findBlock(magic) { // the running copy sits where the PlayStation's memory starts on a round address
    const h = heap(), hits = []; for (let i = h.indexOf(magic[0]); i >= 0; i = h.indexOf(magic[0], i + 1)) { let k = 1; while (k < 16 && h[i + k] === magic[k]) k++; if (k === 16) hits.push(i); }
    return hits;
  }
  const tile = {
    get frames() { return gm ? gm.getFrameNum() : 0; },
    async ask(kind, d) {
      if (kind === "X") { const hits = findBlock(d); tile.hits = hits; if (!hits.length) return "0"; box = hits[hits.length - 1]; if (hits.length > 1) { const a = hits.map((i) => heap().slice(i - 65536 > 0 ? i - 65536 : 0, i + 65536)); await sleep(300); const lively = hits.filter((i, n) => { const now = heap().subarray(i - 65536 > 0 ? i - 65536 : 0, i + 65536); return a[n].some((x, k) => x !== now[k]); }); if (lively.length) box = lively[0]; } return "1"; }
      if (kind === "J") { const v = new DataView(d.buffer, d.byteOffset), at = v.getUint32(0, true), n = v.getUint32(4, true); return heap().slice(box + at, box + at + n).buffer; }
      if (kind === "S") return new Uint8Array(gm.getState()).slice().buffer;
      if (kind === "L") { // it is there once the mark is gone, and nothing may run between that and what is written next
        const mark = 0xFFFFFFF7, here = () => new DataView(heap().buffer, box + 36, 4).getUint32(0, true) !== mark; new DataView(heap().buffer, box + 36, 4).setUint32(0, mark, true);
        gm.loadState(new Uint8Array(d)); tile.sync = here(); for (let i = 0; !here(); i++) { if (i > 240) return "0"; await new Promise((r) => { afterFrame = r; }); } return "1";
      }
    },
    say(kind, d) { if (kind === "P" && box >= 0) heap().set(d.subarray(4), box + new DataView(d.buffer, d.byteOffset).getUint32(0, true)); },
  };
  const mpPads = [{}, {}, {}, {}]; let mpDue = false;
  function mpInput(k, id, v) { if (!mpPads[k]) return; mpPads[k][id] = v; if (!mpDue) { mpDue = true; queueMicrotask(() => { mpDue = false; if (window.PD.mp) mpPads.forEach((x, i) => { if (Object.keys(x).length) window.PD.mp.local(i, x); }); }); } }
  function input(player, id, v) {
    if (window.PD.mp) return mpInput(player, id, v);
    if (!ejs || !ejs.started || paused) return;
    if (info.system === "nds") {
      const s = v / 32767;
      if (id === 20 || id === 21) { pen["h" + id] = s; pen.vx = (pen.h20 || 0) - (pen.h21 || 0); return; }
      if (id === 22 || id === 23) { pen["h" + id] = s; pen.vy = (pen.h22 || 0) - (pen.h23 || 0); return; }
      if (id === 13 || id === 15) { pen["h" + id] = v; pen.down = !!(pen.h13 || pen.h15); return; }
    }
    gm.functions.simulateInput(player, id, v);
  }
  // Width divided by height of the picture, without black bars.
  function aspect() {
    const a = Number(gm && gm.getVideoDimensions("aspect"));
    return a > 0.2 && a < 5 ? a : { ps1: 4 / 3, psp: 480 / 272, nds: 2 / 3, gba: 1.5, gb: 10 / 9, gbc: 10 / 9 }[info.system] || 4 / 3;
  }
  function stream() {
    const s = ejs.canvas.captureStream(60);
    for (const t of s.getVideoTracks()) t.contentHint = "motion";
    for (const node of speakers) if (!taps.has(node.context)) {
      taps.set(node.context, node.context.createMediaStreamDestination());
      for (const n of speakers) if (n.context === node.context) connect.call(n, taps.get(n.context));
    }
    for (const tap of taps.values()) for (const t of tap.stream.getAudioTracks()) s.addTrack(t.clone());
    return s;
  }

  window.PD = {
    tile, tiles: [], mp: null,
    start, setPaused, setVolume, setPicture, thumbnail, saveState, loadState, coreOptions, flushSaves,
    input, aspect, stream, wake,
    // A finger on the lower DS screen, in parts of the whole picture.
    pen: (x, y, down) => { if (down !== 0) { pen.x = Math.min(0.999, Math.max(0, x)); pen.y = Math.min(0.999, Math.max(0, y)); pen.moved = true; } pen.down = !!down; },
    setOption: (k, v) => gm.setVariable(k, v),
    reset: () => { setPaused(false); gm.restart(); },
    stats,
    cursor: (on) => { document.body.style.cursor = on && info && info.system === "nds" ? "crosshair" : "none"; },
    fast: (on) => { if (window.PD.mp) on = false; fastOn = on; gm.toggleFastForward(on ? 1 : 0); },
    disc: () => gm.getCurrentDisk(),
    setDisc: (n) => { setPaused(false); gm.setCurrentDisk(n); },
    frame: () => (gm ? gm.getFrameNum() : 0),
    quit: async () => { if (window.PD.mp) { window.PD.mp.close(); window.PD.mp = null; } await flushSaves(); dead = true; if (gm) gm.toggleMainLoop(0); speakers.clear(); taps.clear(); sounds.clear(); waiting.clear(); },
  };
  window.addEventListener("touchstart", () => { if (host.touch) host.touch(); }, { capture: true, passive: true });
  window.addEventListener("mousemove", (e) => { if (e.isTrusted) host.mouse(e.screenX, e.screenY); });
  for (const ev of ["keydown", "keyup"]) window.addEventListener(ev, (e) => host.key(e), true);
  let broke = false;
  window.addEventListener("error", (e) => {
    const m = typeof e.message === "string" ? e.message : ""; console.warn("player:", m || "a part of the engine stopped");
    if (!host.sound || broke || dead || !/RuntimeError|out of memory/i.test(m)) return; broke = true; // a picture that never comes helps nobody
    host.failed(/memory/i.test(m) ? "This device ran out of memory for this game." : info.system === "psp" ? "This browser cannot run the PSP engine yet. On a Mac, use Chrome or Edge." : "The engine stopped. Start the game again.");
  });
  host.ready(window.PD);
})();
