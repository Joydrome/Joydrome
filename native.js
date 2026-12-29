"use strict";
/* Plays games on the native engines. Each player's screen is a Tile: a canvas,
   a line to one engine process, and its sound. NativeGame groups one to four
   tiles and answers to the same calls as the in-browser player. */

const PICTURE = { sharp: 0, smooth: 1, clean: 2, crt: 3, scan: 4, lcd: 5, dots: 6 };
const GRADE = { natural: 0, vivid: 1, warm: 2, cool: 3, dream: 4, mono: 5, sepia: 6, neon: 7 };

const VERT = `#version 300 es
in vec2 p; out vec2 uv; uniform float flip; uniform vec4 cut;
void main() { vec2 q = cut.xy + vec2(p.x, 1. - p.y) * cut.zw; uv = vec2(q.x, flip > .5 ? 1. - q.y : q.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; out vec4 o;
uniform sampler2D t; uniform vec2 src, dst; uniform int style, grade, bgr;
vec3 px(vec2 q) { vec3 c = texture(t, q).rgb; return bgr == 1 ? c.bgr : c; }
vec3 texel(vec2 i) { return px((floor(i) + .5) / src); }
vec3 sharp(vec2 q) { // whole pixels, softened only where they meet
  vec2 s = max(vec2(1.), floor(dst / src)), x = q * src, i = floor(x), f = fract(x);
  vec2 r = .5 - .5 / s, c = f - .5;
  return px((i + (c - clamp(c, -r, r)) * s + .5) / src);
}
float near(vec3 a, vec3 b) { vec3 d = abs(a - b); return dot(d, vec3(.5, 1., .3)); }
vec3 clean(vec2 q) { // rounds off stair-steps along diagonal edges
  vec2 x = q * src, f = fract(x) - .5, d = vec2(f.x < 0. ? -1. : 1., f.y < 0. ? -1. : 1.);
  vec3 C = texel(x), H = texel(x + vec2(d.x, 0.)), V = texel(x + vec2(0., d.y)), D = texel(x + d), h = texel(x - vec2(d.x, 0.)), v = texel(x - vec2(0., d.y));
  f = abs(f);
  float edge = near(C, D) + near(C, h) + near(C, v), across = near(H, V) * 3.;
  vec3 b = sharp(q);
  if (near(H, V) < .12 && near(C, H) > .1 && edge * 1.05 >= across && near(C, D) > .06) { float k = 1. / max(1., dst.x / src.x); b = mix(b, mix(H, V, .5), smoothstep(-k, k, f.x + f.y - .72)); }
  return b;
}
vec2 bend(vec2 q) { q = q * 2. - 1.; q *= 1. + vec2(.018, .028) * (q.yx * q.yx); return q * .5 + .5; }
vec3 lin(vec3 c) { return c * c; }
vec3 crt(vec2 q, float curve) {
  if (curve > 0.) q = bend(q);
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return vec3(0.);
  float lines = src.y > 300. ? src.y * .5 : src.y; // high-resolution pictures get normal-sized lines
  float y = q.y * lines, f = fract(y) - .5;
  vec3 c = lin(px(vec2(q.x, q.y)));
  c = c * .7 + .15 * lin(px(q + vec2(.6 / src.x, 0.))) + .15 * lin(px(q - vec2(.6 / src.x, 0.)));
  float lum = dot(c, vec3(.3, .6, .1)), w = mix(.23, .42, sqrt(lum));
  c *= exp(-f * f / (2. * w * w)) * 1.28;
  if (curve > 0.) {
    float m = mod(gl_FragCoord.x, 3.);
    c *= mix(vec3(.82), vec3(1.18), vec3(m < 1., m >= 1. && m < 2., m >= 2.));
    vec3 g = vec3(0.); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) g += lin(px(q + vec2(i, j) * 2.2 / src)); c += g / 25. * .16;
    vec2 e = q * (1. - q); c *= pow(e.x * e.y * 16., .12);
  }
  return sqrt(max(c, 0.));
}
vec3 grid(vec2 q, float round_) {
  vec2 x = q * src, f = fract(x), k = src / dst; vec3 c = texel(x);
  if (k.x > .45) return px(q);
  if (round_ > 0.) { float d = length(f - .5); return c * mix(1.12, .12, smoothstep(.44 - k.x, .44 + k.x, d)); }
  float b = smoothstep(0., k.x * 1.4, min(f.x, 1. - f.x)) * smoothstep(0., k.y * 1.4, min(f.y, 1. - f.y));
  int s = int(f.x * 3.); vec3 sub = vec3(s == 0, s == 1, s == 2);
  return c * mix(.62, 1.06, b) * mix(vec3(1.), .86 + .42 * sub, .55);
}
void main() {
  vec3 c = style == 0 ? sharp(uv) : style == 1 ? px(uv) : style == 2 ? clean(uv) : style == 3 ? crt(uv, 1.) : style == 4 ? crt(uv, 0.) : style == 5 ? grid(uv, 0.) : grid(uv, 1.);
  float l = dot(c, vec3(.299, .587, .114));
  if (grade == 1) { c = mix(vec3(l), c, 1.32); c = mix(c, c * c * (3. - 2. * c), .35); }
  else if (grade == 2) c *= vec3(1.08, 1., .86);
  else if (grade == 3) c *= vec3(.9, 1., 1.12);
  else if (grade == 4) { vec3 g = vec3(0.); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) g += px(uv + vec2(i, j) * 2.5 / src); g /= 25.; c = 1. - (1. - c) * (1. - g * .38); c = mix(c, c * vec3(1.04, .98, 1.06), .7); }
  else if (grade == 5) c = vec3(l);
  else if (grade == 6) c = vec3(l) * vec3(1.12, .96, .76);
  else if (grade == 7) { vec3 d = abs(px(uv + vec2(1. / src.x, 0.)) - px(uv - vec2(1. / src.x, 0.))) + abs(px(uv + vec2(0., 1. / src.y)) - px(uv - vec2(0., 1. / src.y))); c = c * .35 + d * mix(vec3(.2, .9, 1.4), vec3(1.4, .3, 1.1), uv.y); }
  o = vec4(c, 1.);
}`;

let speaker = null;
async function openSpeaker() {
  if (!speaker) {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    speaker = { ctx, ready: ctx.audioWorklet.addModule("sound.js") };
  }
  await speaker.ready;
  if (speaker.ctx.state !== "running") speaker.ctx.resume().catch(() => {});
  return speaker.ctx;
}

class Tile {
  constructor(n, game) {
    this.n = n; this.game = game;
    this.canvas = h("canvas", { class: "screen" });
    this.dot = h("i", { class: "pen", hidden: true });
    this.el = h("div", { class: "tile", style: `--p:${PLAYER_COLORS[n - 1]}` }, this.canvas, this.dot, h("b", { class: "tag" }, "P" + n));
    this.pads = Array.from({ length: 4 }, () => new Int32Array(24));
    this.replies = []; this.flying = 0; this.frames = 0; this.steps = 0; this.asked = []; this.info = null; this.opts = [];
    this.pen = { x: 0.5, y: 0.75, vx: 0, vy: 0, down: false, mouse: false, shown: 0 };
    this.tick = new DataView(new ArrayBuffer(48));
    this.spent = 6000; this.last = null;
    this.startGL();
    this.canvas.addEventListener("pointerdown", (e) => { this.touch(e, true); this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener("pointermove", (e) => this.touch(e));
    this.canvas.addEventListener("pointerup", (e) => this.touch(e, false));
  }
  touch(e, down) {
    const r = this.canvas.getBoundingClientRect(), p = this.pen;
    p.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); p.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    if (down !== undefined) p.mouse = down;
  }
  startGL() {
    const g = this.gl = this.canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, desynchronized: false, powerPreference: "high-performance" });
    if (!g) throw new Error("This computer's graphics driver does not support WebGL 2.");
    const make = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error("shader: " + g.getShaderInfoLog(s)); return s; };
    const p = g.createProgram();
    g.attachShader(p, make(g.VERTEX_SHADER, VERT)); g.attachShader(p, make(g.FRAGMENT_SHADER, FRAG)); g.bindAttribLocation(p, 0, "p"); g.linkProgram(p); g.useProgram(p);
    this.u = Object.fromEntries(["cut", "flip", "src", "dst", "style", "grade", "bgr"].map((k) => [k, g.getUniformLocation(p, k)]));
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  }
  open(start) {
    return new Promise((ok, bad) => {
      const ws = this.ws = new WebSocket(`ws://${location.host}/native`);
      ws.binaryType = "arraybuffer";
      ws.onopen = () => ws.send(new TextEncoder().encode(JSON.stringify(start)));
      ws.onclose = () => { bad(new Error("The engine closed.")); this.lost(); };
      ws.onmessage = (e) => {
        const b = e.data, kind = new Uint8Array(b, 0, 1)[0];
        if (kind === 70) return this.frame(b); // F
        const text = () => new TextDecoder().decode(new Uint8Array(b, 1));
        if (kind === 105) { this.info = JSON.parse(text()); ok(this.info); } // i
        else if (kind === 101) { const m = text(); bad(new Error(m)); if (this.info) this.lost(m); } // e
        else if (kind === 109) this.game.note(this, text()); // m
        else if (kind === 114) { const v = new DataView(b, 1); this.game.rumble(this, v.getUint8(0), v.getUint16(1, true), v.getUint16(3, true)); } // r
        else if (kind === 97) achieved(this.game, JSON.parse(text())); // a
        else if (kind === 111) this.opts = JSON.parse(text()); // o
        else if (kind === 115 || kind === 107) { const f = this.replies.shift(); if (f) f(kind === 115 ? b.slice(1) : text()); } // s, k
      };
    });
  }
  lost(m) { if (!this.gone) { this.gone = true; for (const f of this.replies.splice(0)) f(null); this.game.lost(this, m); } }
  say(kind, data) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    const d = typeof data === "string" ? new TextEncoder().encode(data) : data ? new Uint8Array(data) : new Uint8Array(0), out = new Uint8Array(d.length + 1);
    out[0] = kind.charCodeAt(0); out.set(d, 1); this.ws.send(out);
    return true;
  }
  ask(kind, data) { return new Promise((ok) => { if (this.say(kind, data)) this.replies.push(ok); else ok(null); }); }

  // Asks the engine for the next frame, with the buttons held right now.
  next(frames, fast, back) {
    if (this.flying > 1 || this.gone) return false;
    const d = this.tick;
    d.setUint8(0, 84); d.setUint8(1, frames); d.setUint8(2, back ? 5 : fast ? 3 : 1);
    for (let p = 0; p < 4; p++) {
      const s = this.pads[p], at = 3 + p * 10;
      let bits = 0;
      for (let i = 0; i < 16; i++) if (s[i]) bits |= 1 << i;
      d.setUint16(at, bits, true);
      for (let i = 0; i < 4; i++) d.setInt16(at + 2 + i * 2, this.grab && !p && i > 1 ? 0 : s[16 + i * 2] - s[17 + i * 2], true);
    }
    const pen = this.pen;
    d.setInt16(43, Math.round((pen.x * 2 - 1) * 32767), true); d.setInt16(45, Math.round((pen.y * 2 - 1) * 32767), true); d.setUint8(47, pen.down || pen.mouse ? 1 : 0);
    this.ws.send(d.buffer.slice(0));
    this.flying++; this.asked.push(back ? 0 : frames);
    return true;
  }
  frame(b) {
    this.flying--;
    const d = new DataView(b), w = d.getUint16(1, true), hh = d.getUint16(3, true), fmt = d.getUint8(5), us = d.getUint32(9, true), n = d.getUint32(13, true);
    if (d.getUint8(6)) return this.game.ended();
    this.aspect = d.getFloat32(17, true); this.rate = d.getFloat32(21, true); this.fps = d.getFloat32(25, true);
    const did = this.asked.shift() ?? 1; this.left = d.getUint16(7, true);
    if (this.n === 1 && this.game.running && Math.abs(this.aspect - (this.laid || 0)) > 0.01) { this.laid = this.aspect; this.game.layout(); } // the game changed its shape
    this.frames++; this.steps += did; if (stats.on) stats.beat(this, b.byteLength);
    if (did) this.spent += (us / did - this.spent) * 0.05;
    if (n && this.sound) { const pcm = b.slice(29, 29 + n * 4); this.sound.port.postMessage({ pcm, rate: this.rate }, [pcm]); }
    if (w) { this.last = { w, h: hh, fmt, px: fmt === 0 || fmt === 3 ? new Uint16Array(b.slice(29 + n * 4)) : new Uint8Array(b, 29 + n * 4) }; this.upload(); findBars(this); this.draw(); this.drawn = (this.drawn || 0) + 1; if (this.n === 1) { if (this.game.glow) halo.draw(this.canvas, performance.now()); if (reel.on) reel.take(this.canvas); } }
  }
  upload() {
    const g = this.gl, { w, h: hh, fmt, px } = this.last;
    if (fmt === 3) for (let i = 0; i < px.length; i++) px[i] = (px[i] << 1) | 1; // 0RGB1555 to RGBA5551
    const [inner, form, type] = fmt === 0 ? [g.RGB565, g.RGB, g.UNSIGNED_SHORT_5_6_5] : fmt === 3 ? [g.RGB5_A1, g.RGBA, g.UNSIGNED_SHORT_5_5_5_1] : [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE];
    if (this.tw !== w || this.th !== hh || this.tf !== fmt) { g.texImage2D(g.TEXTURE_2D, 0, inner, w, hh, 0, form, type, px); this.tw = w; this.th = hh; this.tf = fmt; } else g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, w, hh, form, type, px);
  }
  draw() {
    const g = this.gl, l = this.last, c = this.canvas, k = Math.min(devicePixelRatio || 1, 2), W = Math.max(2, Math.round(c.clientWidth * k)), H = Math.max(2, Math.round(c.clientHeight * k));
    if (!l) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.viewport(0, 0, W, H);
    // Texture row 0 is the top line unless the picture came from the graphics card.
    const cut = this.cut || NO_CUT; g.uniform4f(this.u.cut, cut[0], cut[1], cut[2], cut[3]);
    g.uniform1f(this.u.flip, l.fmt === 2 ? 1 : 0); g.uniform2f(this.u.src, l.w, l.h); g.uniform2f(this.u.dst, W, H);
    g.uniform1i(this.u.style, PICTURE[prefs.filter] ?? 0); g.uniform1i(this.u.grade, GRADE[prefs.grade] ?? 0); g.uniform1i(this.u.bgr, l.fmt === 1 ? 1 : 0);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  async hear(quiet) {
    try {
      const ctx = await openSpeaker();
      this.sound = new AudioWorkletNode(ctx, "game-sound", { numberOfInputs: 0, outputChannelCount: [2] });
      this.gain = ctx.createGain(); this.sound.connect(this.gain); if (!quiet) this.gain.connect(ctx.destination);
    } catch (e) { console.warn("sound:", e); toast("Sound could not start", true); }
  }
  stylus(dt, now) {
    const p = this.pen, s = this.pads[0];
    const free = this.game.sys !== "vita" || this.grab; // a Vita needs its right stick, except while R2 is held
    p.vx = free ? (s[20] - s[21]) / 32767 : 0; p.vy = free ? (s[22] - s[23]) / 32767 : 0; p.down = !!(this.touchKey);
    if (this.grab) p.shown = now + 600;
    if (p.vx || p.vy) { const k = this.canvas.clientHeight / Math.max(1, this.canvas.clientWidth); p.x = Math.min(1, Math.max(0, p.x + p.vx * dt * 0.7 * k)); p.y = Math.min(1, Math.max(0, p.y + p.vy * dt * 0.7)); }
    if (p.vx || p.vy || p.down) p.shown = now + 2500;
    this.dot.hidden = now > p.shown;
    if (!this.dot.hidden) { const c = this.canvas; this.dot.style.left = c.offsetLeft + p.x * c.offsetWidth + "px"; this.dot.style.top = c.offsetTop + p.y * c.offsetHeight + "px"; this.dot.classList.toggle("down", p.down); }
  }
  close() { this.gone = true; this.say("Q"); if (this.sound) { this.sound.disconnect(); this.gain.disconnect(); } if (this.ws) this.ws.close(); const x = this.gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); this.el.remove(); }
}

// Settings each engine starts with. The player's own choices win over these.
const NATIVE_OPTIONS = {
  ps1: { pcsx_rearmed_frameskip_type: "disabled", pcsx_rearmed_show_bios_bootlogo: "disabled", pcsx_rearmed_spu_interpolation: "gaussian", pcsx_rearmed_neon_enhancement_enable: "enabled" },
  psp: { ppsspp_internal_resolution: "960x544", ppsspp_texture_anisotropic_filtering: "4x", ppsspp_cpu_core: "JIT", ppsspp_skip_buffer_effects: "disabled", ppsspp_analog_deadzone: "0.0" },
  nds: { melonds_homebrew_sdcard: "disabled", melonds_dsi_sdcard: "disabled", melonds_boot_mode: "disabled", melonds_touch_mode: "touch", melonds_show_cursor: "disabled", melonds_threaded_renderer: "enabled", melonds_jit_enable: "enabled" },
};
Object.assign(NATIVE_OPTIONS, {
  ps2: { pcsx2_renderer: "Vulkan", pcsx2_upscale_multiplier: "2x", pcsx2_shared_memory_cards: "disabled", pcsx2_fastboot: "enabled" },
  ps3: { rpcs3_show_ppu_compilation_hint: "enabled", rpcs3_show_shader_compilation_hint: "enabled" },
  xbox: { xemu_renderer: "vulkan", xemu_surface_scale: "2", xemu_skip_boot_anim: "enabled" },
  x360: { xenia_graphics_api: "vulkan", xenia_break_on_unimplemented_instructions: "disabled" },
});
Object.assign(NATIVE_OPTIONS, {
  // The stylus is Joydrome's own, so the right stick is only a C-stick to the engine.
  n3ds: { citra_analog_function: "c_stick", citra_frontend_layout: "off", citra_use_disk_shader_cache: "enabled", citra_input_type: "static_noise" },
  vita: { vita3k_backend_renderer: "Vulkan", vita3k_compile_overlay: "disabled", vita3k_front_camera: "color", vita3k_back_camera: "color" },
});
const PENS = { nds: 1, n3ds: 1, vita: 1 }; // consoles with a touch screen
Object.assign(NATIVE_OPTIONS, {
  nes: { fceumm_aspect: "4:3" }, snes: { snes9x_aspect: "4:3" },
  gb: { gambatte_gb_colorization: "internal", gambatte_gb_internal_palette: "GB - DMG" }, gbc: {}, gba: { mgba_skip_bios: "ON" },
  sms: {}, gg: {}, gen: {}, a26: {}, a78: {},
});
// How often a moment is kept for rewinding, in frames. Newer consoles are too big for it.
const REWINDS = { nes: 2, snes: 2, gb: 2, gbc: 2, gba: 2, sms: 2, gg: 2, gen: 2, a26: 2, a78: 2, ps1: 4 };
const NATIVE_EASE = { ps1: { pcsx_rearmed_neon_enhancement_enable: "disabled", pcsx_rearmed_frameskip_type: "auto" }, psp: { ppsspp_internal_resolution: "480x272", ppsspp_frameskip: "1", ppsspp_auto_frameskip: "enabled" }, nds: {} };

class NativeGame {
  constructor(game, opts) {
    this.g = game; this.opts = opts; this.sys = game.system; this.tiles = []; this.paused = false; this.over = false; this.fastOn = false; this.vol = prefs.volume;
    this.acc = 0; this.gaps = []; this.refresh = 1000 / 60; this.lastT = 0; this.speed = { sum: 0, n: 0, low: 1, now: 1, slow: 0, eased: false, at: 0, from: 0 };
    this.native = true;
  }
  async start(state) {
    const { players = 1, split = "", link = false } = this.opts, own = split === "own" ? players : 1;
    const room = own > 1 ? crypto.randomUUID() : "";
    const box = $("#native");
    box.replaceChildren(); box.hidden = false; box.dataset.tiles = own; $("#frame").hidden = true;
    for (let i = 1; i <= own; i++) { const t = new Tile(i, this); this.tiles.push(t); box.append(t.el); }
    this.special = playing.special; this.tally = 0;
    const solo = own === 1, try_ = !!this.special, back = solo && !this.g.made && prefs.rewind && !try_ && !this.lan ? REWINDS[this.sys] || 0 : 0;
    this.back = back > 0; this.backing = false;
    const starter = (this.opts.who || [ME])[0] || ME;
    const net = await onlineFor(this.sys, starter.kind === "acc" ? starter.acc.pk : starter.kind === "guest" ? "guest" : "", nameFor(starter));
    const options = Object.assign({}, NATIVE_OPTIONS[this.sys], tierOptions(this.sys, own), net.options, prefs.core[this.sys]);
    this.tier = tierFor(this.sys);
    if (this.sys === "xbox" && lanGame(this.g)) { await lanPlug(); this.lan = true; options.xemu_network_backend = "udp"; }
    const devices = this.sys === "ps1" ? Array(4).fill(prefs.ps1Pad === "digital" ? 1 : 517) : [1, 1, 1, 1];
    if (this.sys === "psp" && codesOn(this.g.id).length) options.ppsspp_cheats = "enabled";
    if (this.sys === "ps1") {
      options.pcsx_rearmed_bios = prefs.bios === "none" ? "HLE" : "auto";
      if (this.g.made || (split === "shared" && players > 2)) options.pcsx_rearmed_multitap = "port 1"; // our own games let up to four people drop in
    }
    if (split === "shared" && players > 2) { // the adapter each console had for more controllers
      if (this.sys === "nes") devices[2] = devices[3] = 513; else if (this.sys === "snes") devices[1] = 257; else if (this.sys === "gen") devices[0] = 1793;
    }
    const cable = link && (this.sys === "gb" || this.sys === "gbc") ? 20000 + Math.floor(Math.random() * 20000) : 0;
    this.tv = this.sys === "vita" && split === "shared" && players > 1; if (this.tv) options.vita3k_pstv_mode = "enabled";
    if (this.sys === "ps2" && players > 2) options.pcsx2_multitap = "port 1";
    const who = this.opts.who || [ME], whose = (p) => (p ? (p.kind === "acc" ? p.acc.pk : p.kind === "guest" ? "guest" : "") : "");
    this.as = whose(who[0]); // whose saves and save states this game uses
    const slot2 = (!split || split === "shared") && who[1] && who[1] !== who[0] && who[1].kind !== "guest" ? (who[1].kind === "acc" ? who[1].acc.pk : A ? A.pk : "") : "";
    if (own > 1 && this.sys === "psp") options.ppsspp_internal_resolution = own > 2 ? "480x272" : options.ppsspp_internal_resolution;
    for (const t of this.tiles) {
      const o = Object.assign({}, options);
      if (link && this.sys === "psp") Object.assign(o, { ppsspp_enable_wlan: "enabled", ppsspp_change_pro_ad_hoc_server_address: "localhost", ppsspp_enable_builtin_pro_ad_hoc_server: t.n === 1 ? "enabled" : "disabled" });
      if (cable) { Object.assign(o, { gambatte_show_gb_link_settings: "enabled", gambatte_gb_link_mode: t.n === 1 ? "Network Server" : "Network Client", gambatte_gb_link_network_port: String(cable) }); "127000000001".split("").forEach((d, i) => { o["gambatte_gb_link_network_server_ip_" + (i + 1)] = d; }); }
      await t.open({ id: this.g.id, room, player: t.n, players, link: link && this.sys === "nds", nick: who[t.n - 1] && who[t.n - 1].kind !== "guest" ? nameFor(who[t.n - 1]) : "Player" + t.n, options: o, devices, ps3: net.ps3, tag: net.tag, as: t.n === 1 ? this.as : whose(who[t.n - 1]).replace("guest", ""), card2: slot2,
        rewind: back, ahead: solo && quicker(this.sys) ? 1 : 0, ra: solo && prefs.ra && !lanGame(this.g), try: try_, keep: solo && !try_ && hasStates(this.sys) });
      if (t.n === 1) await t.hear();
    }
    if (prefs.allSound) for (const t of this.tiles) if (!t.sound) await t.hear();
    this.setVolume(this.vol);
    this.tiles[0].say("G");
    this.layout();
    requestAnimationFrame((n) => this.pump(n));
    for (let i = 0; i < 200 && !this.tiles[0].frames; i++) await new Promise((r) => setTimeout(r, 25));
    if (state && !(await this.restore(state))) toast("That save state was made by an older engine and cannot be opened here. The game started normally, and your memory card saves are fine.", true);
    if (this.special && this.special.ready) await this.special.ready(this);
    this.saver = setInterval(() => { if (!this.paused) this.flushSaves(); }, 20000);
    this.watcher = setInterval(() => this.watch(), 2000);
  }
  async restore(url) {
    if (this.mp) { toast("Not while playing online", true); return true; }
    const r = await fetch(url);
    if (!r.ok) return false;
    const data = await r.arrayBuffer();
    for (let i = 0; i < 60 && this.tiles[0].frames < 12; i++) await new Promise((s) => setTimeout(s, 30));
    return (await this.tiles[0].ask("L", data)) === "1";
  }
  // Called on every refresh of the monitor. Frames are tied to refreshes when
  // the two speeds nearly match, which is what makes motion look even.
  pump(now) {
    if (this.over) return;
    requestAnimationFrame((n) => this.pump(n));
    const gap = now - this.lastT; this.lastT = now;
    if (gap > 1 && this.gaps.push(gap) === 60) { // the monitor's own rhythm is in the short gaps; long ones are refreshes that were missed
      this.gaps.sort((a, b) => a - b); this.refresh = this.gaps[6];
      const missed = this.gaps.filter((g) => g > this.refresh * 1.5).length / 60; this.gaps = [];
      this.rough = missed > 0.3 && reel.on && !this.paused && !document.hidden ? (this.rough || 0) + 1 : 0;
      if (this.rough > 3) { this.rough = 0; reel.tired(); }
    }
    if (this.paused || !this.tiles[0].info) return;
    const fps = this.tiles[0].fps || this.tiles[0].info.fps, dt = Math.min(gap, 100);
    let step = (fps * this.refresh) / 1000;
    const k = Math.round(1 / step);
    if (k >= 1 && Math.abs(step * k - 1) < 0.03) step = 1 / k;
    this.acc = Math.min(3, this.acc + step * Math.max(1, Math.round(dt / this.refresh)));
    // Never ahead of real time by more than a few frames.
    this.real = (this.real || 0) + (dt / 1000) * fps; this.sent ??= this.real; this.real += (this.sent - this.real) * 0.003;
    if (this.fastOn || this.backing) this.sent = this.real;
    if (this.sent - this.real > 4) this.acc = Math.min(this.acc, 0.5);
    if (PENS[this.sys]) for (const t of this.tiles) t.stylus(dt / 1000, now);
    if (this.acc < 0.999) return;
    const due = Math.floor(this.acc + 0.001); this.acc -= due; this.sent += due;
    // A picture that is late to arrive must not slow the game down. As long as
    // the engine has time to spare, the next request makes up for it.
    const room = this.tiles.every((t) => t.spent * fps < 450000), most = room ? 3 : 2;
    let late = false;
    if (this.mp) { const n = this.tiles[0].flying > 1 ? 0 : Math.min(most, due); if (n) this.mp.before(n); }
    for (const t of this.tiles) if (!t.next(this.fastOn ? 4 : Math.min(most, due), this.fastOn, this.backing)) late = true;
    if (this.backing) return;
    if (late && room && !this.fastOn) { this.acc = Math.min(3, this.acc + due); this.sent -= due; }
  }
  watch() {
    const t = this.tiles[0], s = this.speed, now = performance.now();
    const part = (t.steps - s.from) / (((now - s.at) / 1000) * (t.fps || 60)), skip = !s.at || this.paused || this.fastOn || this.wasBack || document.hidden || now - s.at > 2700;
    s.from = t.steps; s.at = now; this.wasBack = this.backing;
    if (skip) return;
    s.now = Math.min(1, part); s.sum += s.now; s.n++; s.low = Math.min(s.low, s.now);
    s.slow = part < 0.93 ? s.slow + 1 : 0;
    if (s.slow < 4) return;
    s.slow = 0;
    if (!s.eased && prefs.autoEase) { s.eased = true; for (const x of this.tiles) for (const [k, v] of Object.entries(NATIVE_EASE[this.sys] || {})) x.say("O", k + " " + v); gameIsSlow(false); } else { gameIsSlow(true); lighter(this); }
  }
  lost(tile, m) {
    if (this.over) return;
    if (tile.n > 1) return toast(`Player ${tile.n}'s screen stopped`, true);
    if (this.running) PlayerHost.failed(m || "The game closed unexpectedly. Your memory card is safe.");
  }
  ended() { if (!this.over) PlayerHost.failed(this.said && performance.now() - this.said.at < 8000 ? this.said.m : "The game closed itself."); } // the engine usually said why
layout() {
    const n = this.tiles.length, a = this.aspect(), box = $("#native");
    let best = [0, 1];
    for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), size_ = Math.min(turn.W() / cols / a, turn.H() / rows); if (size_ > best[0] + 1) best = [size_, cols]; }
    box.style.gridTemplateColumns = `repeat(${best[1]}, minmax(0, 1fr))`; box.style.gridTemplateRows = `repeat(${Math.ceil(n / best[1])}, minmax(0, 1fr))`;
    const room = drawBezel(this.sys, a, n === 1 && fitFor(this.sys) === "shape"); box.style.inset = room ? room.map((x) => x + "px").join(" ") : "";
    for (const t of this.tiles) shapeTile(t, n === 1 ? fitFor(this.sys) : "shape", a);
    requestAnimationFrame(() => { for (const t of this.tiles) t.draw(); });
  }

  note(tile, m) { m = m.replace(/^\[[^\]]*\]\s*/, "").replace(/RetroArch/g, "Joydrome"); this.said = { m, at: performance.now() }; if (this.running) toast(m); else PlayerHost.progress(m, 0); }
  // Shakes the controllers of whoever is playing as that player.
  rumble(tile, port, strong, weak) {
    if (!prefs.rumble || this.paused) return;
    const seat = this.tiles.length > 1 ? tile.n - 1 : port, live = gamepads().filter((g) => g && pads.has(g.index));
    live.forEach((gp) => {
      const v = gp.vibrationActuator;
      if (!v || seatOf("pad" + gp.index, padNo(gp.index) - 1) !== seat) return;
      if (strong || weak) v.playEffect("dual-rumble", { duration: 1500, strongMagnitude: strong / 65535, weakMagnitude: weak / 65535 }).catch(() => {}); else if (v.reset) v.reset().catch(() => {});
    });
  }

  // ---- the same calls the in-browser player answers ----
  aspect() { const a = this.tiles[0].aspect || (this.tiles[0].info && this.tiles[0].info.aspect); return a > 0.2 && a < 5 ? a : { ps1: 4 / 3, psp: 480 / 272, nds: 2 / 3, n3ds: 5 / 6, vita: 960 / 544, ps2: 4 / 3, xbox: 4 / 3, nes: 4 / 3, snes: 4 / 3, gb: 10 / 9, gbc: 10 / 9, gba: 3 / 2, gg: 10 / 9, sms: 4 / 3, gen: 4 / 3, a26: 4 / 3, a78: 4 / 3 }[this.sys] || 16 / 9; }
  seen() { const c = this.tiles[0].cut, a = this.aspect(); return c ? a * (c[2] / c[3]) : a; } // the shape of what is shown
  input(player, id, v) {
    const own = this.tiles.length > 1, t = own ? this.tiles[player] : this.tiles[0];
    if (!t) return;
    if (this.mp) return this.mpInput(player, id, v);
    const p = own ? 0 : player;
    if (this.sys === "nds" && (id === 13 || id === 15)) { t.touchKeys = Object.assign(t.touchKeys || {}, { [id]: v }); t.touchKey = t.touchKeys[13] || t.touchKeys[15]; return; }
    if (!p && id === 15 && !this.tv && (this.sys === "n3ds" || this.sys === "vita")) { t.touchKey = v; return; }
    if (!p && id === 13 && this.sys === "vita" && !this.tv) { t.grab = !!v; return; }
    t.pads[p][id] = v;
  }
  mpInput(k, id, v) { const s = (this.mpPads ||= [{}, {}, {}, {}])[k]; if (s) { s[id] = v; if (!this.mpDue) { this.mpDue = true; queueMicrotask(() => { this.mpDue = false; if (this.mp) this.mpPads.forEach((x, i) => { if (Object.keys(x).length) this.mp.local(i, x); }); }); } } }
  setPaused(p) { if (this.mp && p) return; if (p === this.paused) return; this.paused = p; this.acc = 0; for (const t of this.tiles) if (p && t.sound) t.sound.port.postMessage({ stop: true }); }
  setVolume(v) { this.vol = v; for (const t of this.tiles) if (t.gain) t.gain.gain.value = v * v * (this.tiles.length > 1 && prefs.allSound ? 0.6 : 1); }
  setPicture() { for (const t of this.tiles) t.draw(); }
  cursor(on) { for (const t of this.tiles) t.canvas.style.cursor = on && PENS[this.sys] ? "crosshair" : "none"; }
  thumbnail() {
    return new Promise((done) => {
      const t = this.tiles[0], c = document.createElement("canvas");
      t.draw(); // drawn and copied in one go, before the browser clears it
      c.width = 480; c.height = Math.round(480 / this.seen());
      c.getContext("2d").drawImage(t.canvas, 0, 0, c.width, c.height);
      c.toBlob(done, "image/jpeg", 0.85);
    });
  }
  async saveState(slot, thumb) {
    const data = await this.tiles[0].ask("S");
    if (!data || !data.byteLength) throw new Error("This game cannot be saved at this exact moment. Try again in a second.");
    await api(`/states/${this.g.id}/${slot}.state?as=${this.as}`, new Blob([data]), "PUT");
    if (thumb) await api(`/states/${this.g.id}/${slot}.jpg?as=${this.as}`, thumb, "PUT");
  }
  async loadState(slot) {
    this.setPaused(false);
    if (!(await this.restore(`/states/${this.g.id}/${slot}.state?as=${this.as}`))) throw new Error("That save state was made by an older engine and cannot be opened here.");
  }
  coreOptions() { return this.tiles[0].opts.map((o) => ({ key: o.key, name: o.name, info: o.info, def: o.def, values: o.values })); }
  setOption(k, v) { for (const t of this.tiles) t.say("O", k + " " + v); const o = this.tiles[0].opts.find((x) => x.key === k); if (o) o.val = v; }
  async flushSaves() { for (const t of this.tiles) if ((await t.ask("W")) === "0") toast("Your memory card could not be written to disk. Check that the drive has space.", true); }
  reset() { this.setPaused(false); for (const t of this.tiles) t.say("R"); }
  fast(on) { this.fastOn = on && !this.mp; }
  rewind(on) { // true if this game can go back
    if (!this.back) return false;
    if (this.mp) on = false; this.backing = on; if (on) this.wasBack = true; this.acc = 0;
    if (on) for (const t of this.tiles) if (t.sound) t.sound.port.postMessage({ stop: true });
    return true;
  }
  cheats(list) { this.tiles[0].say("C", list.join("\n")); }
  shotNow() { const t = this.tiles[0]; t.draw(); return new Promise((done) => t.canvas.toBlob(done, "image/jpeg", 0.93)); }
  clock() { const t = this.tiles[0]; return t.steps / (t.fps || 60); } // seconds of play, however fast this computer is
  async moment() { const d = await this.tiles[0].ask("S"); return d && d.byteLength ? d : null; }
  async goTo(data) { return (await this.tiles[0].ask("L", data)) === "1"; }
  disc() { return this.tiles[0].info.disc; }
  setDisc(n) { this.setPaused(false); this.tiles[0].say("D", new Uint8Array([n]).buffer); }
  frame() { return this.tiles[0].frames; }
  stats() {
    const s = this.speed, t = this.tiles[0], g = t.gl, x = g.getExtension("WEBGL_debug_renderer_info");
    return { now: s.now, average: s.n ? s.sum / s.n : 1, low: s.low, hz: Math.round(1000 / this.refresh), card: t.info.card || String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)), eased: s.eased, native: t.info.core + " " + t.info.version, work: t.spent / 1000 };
  }
  // The picture and sound of one screen, for a friend.
  async stream(n = 1) {
    const t = this.tiles[n - 1] || this.tiles[0], src = t, s = t.canvas.captureStream(60);
    if (!t.sound) await t.hear(true); // only the friend hears this screen
    for (const v of s.getVideoTracks()) v.contentHint = "motion";
    if (src.gain) { const out = speaker.ctx.createMediaStreamDestination(); src.sound.connect(out); for (const a of out.stream.getAudioTracks()) s.addTrack(a); }
    return s;
  }
  async quit() { await this.flushSaves(); this.close(); }
  close() { if (this.mp) this.mp.close(); this.over = true; clearInterval(this.saver); clearInterval(this.watcher); for (const t of this.tiles) t.close(); const b = $("#native"); b.hidden = true; b.style.inset = ""; b.replaceChildren(); $("#bezel").hidden = true; $("#frame").hidden = false; }
}
