"use strict";
/* Everything that moves behind and over the menus: living backgrounds drawn
   by the graphics card, particles, bursts when you move or press, the glow
   around a game, and the menu sounds. */

const SCENES = [["auto", "The console's own"], ["none", "None"], ["swell", "Swells"], ["silk", "Silk"], ["towers", "Glass towers"], ["blocks", "Spinning blocks"], ["core", "Reactor"], ["sweep", "Bright arcs"], ["paper", "Grid paper"],
  ["nebula", "Nebula"], ["tunnel", "Tunnel"], ["sunset", "Night drive"], ["aurora", "Aurora"], ["lava", "Lava"], ["water", "Underwater"], ["hexes", "Pulse"], ["storm", "Storm clouds"]];
const SCENE_ID = Object.fromEntries(SCENES.map(([k], i) => [k, i]));

const SCENE_SRC = `#version 300 es
precision highp float;
out vec4 o; uniform vec2 r; uniform float t, k; uniform vec3 a, b; uniform int s;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float v = 0., w = .5; for (int i = 0; i < 5; i++) { v += w * ns(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; w *= .5; } return v; }
mat2 rot(float x) { float c = cos(x), q = sin(x); return mat2(c, -q, q, c); }
vec3 swell(vec2 u, vec2 p) {
  vec3 c = mix(a * .10, a * .62 + b * .12, smoothstep(-.1, 1.1, u.y + .25 * u.x));
  for (int i = 0; i < 3; i++) {
    float f = float(i), y = .36 + .07 * f + .10 * sin(p.x * (1.3 + .3 * f) + t * (.22 + .07 * f) + f * 2.) + .035 * sin(p.x * 3.1 - t * .3 + f);
    float d = u.y - y;
    c += a * smoothstep(0., -.45, d) * smoothstep(-.8, -.0, d) * .30;
    c += (a + .5) * .5 * exp(-abs(d) * (150. - 40. * f)) * .55;
    c += a * exp(-abs(d) * 14.) * .16;
  }
  return c;
}
vec3 silk(vec2 u, vec2 p) {
  vec3 c = mix(vec3(.015, .015, .03), a * .34, pow(1. - u.y, 1.4)) + b * .05;
  for (int i = 0; i < 9; i++) {
    float f = float(i) / 9., y = .5 + .17 * sin(p.x * 1.1 + t * .2 + f * 1.5) * cos(p.x * .5 - t * .13 + f * 2.4) + (f - .5) * .20 * sin(p.x * .9 + t * .17);
    float d = abs(u.y - y);
    c += mix(a, vec3(1.), .35 + .3 * f) * (.0016 / (d + .0016) * .22 + .010 / (d + .05) * .12);
  }
  float g = pow(h1(floor(p * 90.)), 60.) * (.5 + .5 * sin(t * 2. + h1(floor(p * 90.) + 3.) * 40.));
  return c + g * .5 * exp(-abs(u.y - .5) * 5.);
}
float box(vec3 q, vec3 d, float w) { q = abs(q) - d; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - w; }
float field(vec3 q, out float id) {
  vec2 c = floor(q.xz / 1.6); id = h1(c); q.xz = mod(q.xz, 1.6) - .8;
  return box(q - vec3(0, -2.6 + id * 1.9 + .22 * sin(t * .5 + id * 30.), 0), vec3(.42, 1.6, .42), .05);
}
vec3 towers(vec2 p) {
  vec3 q = vec3(t * .25, 1.7, t * .42), d = normalize(vec3(p.x, p.y - .42, 1.25)); d.xz *= rot(.35 + .1 * sin(t * .07));
  vec3 c = vec3(0.); float z = 0., id = 0., glow = 0.;
  for (int i = 0; i < 46; i++) { float e = field(q + d * z, id); glow += .012 / (.06 + e * e * 6.); if (e < .01 || z > 15.) break; z += e * .72; }
  vec3 fog = mix(a * .10, a * .02, clamp(p.y + .6, 0., 1.));
  if (z < 15.) {
    vec3 w = q + d * z; float x; vec2 e = vec2(.01, 0.); float m = field(w, x);
    vec3 n = normalize(vec3(field(w + e.xyy, x) - m, field(w + e.yxy, x) - m, field(w + e.yyx, x) - m)); field(w, id);
    float rim = pow(1. - max(dot(-d, n), 0.), 2.5);
    c = mix(a, b, id) * (.10 + .32 * max(n.y, 0.) + .8 * rim) + a * .25 * smoothstep(.93, 1., id) * (1. + sin(t * 1.5 + id * 99.));
    c = mix(fog, c, exp(-z * z * .014));
  } else c = fog;
  return c + a * glow * .028 + b * .12 * exp(-length(p - vec2(.25, .30)) * 3.);
}
float solid(vec3 q, float w) { q.xy *= rot(t * .7 + w); q.yz *= rot(t * .5 + w * 2.); return w < 1.5 ? box(q, vec3(.42), .0) : w < 2.5 ? (abs(q.x) + abs(q.y) + abs(q.z) - .72) * .577 : max(abs(length(q.xz) - .45) - .14, abs(q.y) - .16); }
vec3 blocks(vec2 u, vec2 p) {
  vec2 g = floor(gl_FragCoord.xy), v = p;
  vec3 c = mix(a * .07 + b * .10, a * .34 + b * .05, u.y);
  c += .035 * step(.5, fract((v.x + v.y) * 4. + t * .08));
  for (int j = 0; j < 5; j++) {
    float f = float(j), w = mod(f, 3.) + 1.; vec3 q = vec3(0, 0, -2.6), d = normalize(vec3(v - vec2(-1.0 + .55 * f + .1 * sin(t * .3 + f), .26 * sin(f * 2.4 + t * .4)), 1.6)); float z = 0.;
    for (int i = 0; i < 20; i++) { float e = solid(q + d * z, w); if (e < .012 || z > 5.) break; z += e; }
    if (z < 4.) { vec3 y = q + d * z; vec2 e = vec2(.02, 0); vec3 n = normalize(vec3(solid(y + e.xyy, w) - solid(y - e.xyy, w), solid(y + e.yxy, w) - solid(y - e.yxy, w), solid(y + e.yyx, w) - solid(y - e.yyx, w))); c = mix(a, b, f / 5.) * (.25 + .6 * max(dot(n, normalize(vec3(.5, .8, -.6))), 0.)); }
  }
  float di = mod(g.x + 2. * mod(g.y, 2.) + 2. * floor(mod(g.x, 4.) / 2.), 4.) / 4.;
  return floor(c * 20. + di) / 20.;
}
vec3 core(vec2 p) {
  p -= vec2(.42, .0); float l = length(p), an = atan(p.y, p.x);
  float n = fb(vec2(an * 1.6 + t * .1, l * 5. - t * .7)), m = fb(p * 4. + t * .15);
  vec3 c = a * .07 * (1. - l * .4) + a * .035 * m;
  float ball = smoothstep(.335, .325, l);
  vec2 q = p / .33; float zz = sqrt(max(0., 1. - dot(q, q))); float veins = pow(1. - abs(fb(q * (2.4 - zz) + vec2(t * .12, -t * .09)) * 2. - 1.), 9.);
  c = mix(c, a * (.05 + .25 * pow(1. - zz, 2.)) + (a + .25) * veins * (.7 + .4 * sin(t * 1.3)) + vec3(.5) * pow(max(0., dot(normalize(vec3(q, zz)), normalize(vec3(-.5, .7, .6)))), 30.), ball);
  c += a * .055 / (abs(l - .335) + .045) * (.55 + .6 * n);
  for (int i = 0; i < 3; i++) { float f = float(i), R = .47 + .16 * f; float seg = smoothstep(.2, .25, abs(fract(an / 6.2832 * (3. + f * 2.) + t * (.05 - .035 * f)) - .5)); c += a * seg * smoothstep(.006, .0, abs(l - R)) * (.8 - .2 * f); }
  float hx = abs(sin(p.y * 60.)); return c + a * .02 * hx;
}
vec3 sweep(vec2 u, vec2 p) {
  vec3 c = mix(vec3(.80, .82, .84), vec3(.97), smoothstep(0., 1., u.y));
  for (int i = 0; i < 4; i++) { float f = float(i); vec2 z = p - vec2(-1.5 + .12 * sin(t * .13 + f), -.95 - .1 * f); float R = 1.15 + .33 * f + .05 * sin(t * .2 + f * 1.7), d = length(z) - R; c = mix(c, mix(c, mix(vec3(1.), a, .25 + .13 * f), .5), smoothstep(.20, .0, abs(d)) * .75); c -= .05 * smoothstep(.02, 0., abs(d - .16)); }
  return mix(c, a, .16 * smoothstep(.9, -.4, u.y + u.x * .5));
}
vec3 paper(vec2 u, vec2 p) {
  vec3 c = mix(vec3(.90, .92, .94), vec3(.80, .85, .90), 1. - u.y); vec2 g = fract(p * 16. + vec2(t * .1, 0.)); c -= .045 * step(.93, max(g.x, g.y));
  for (int i = 0; i < 12; i++) { float f = float(i), z = h1(vec2(f, 3.)); vec2 q = vec2(fract(h1(vec2(f, 1.)) + t * .012 * (.4 + z)) * 3.6 - 1.8, h1(vec2(f, 2.)) * 1.3 - .65); q = p - q; q *= rot(t * .1 * (z - .5) + f); float d = max(abs(q.x), abs(q.y)) - .06 - .13 * z; c = mix(c, mix(a, b, z), smoothstep(.004, 0., d) * .16 + smoothstep(.006, 0., abs(d)) * .4); }
  return c;
}
vec3 nebula(vec2 u, vec2 p) {
  vec2 q = p * 1.1 + vec2(t * .015, 0); float n = fb(q + fb(q * 1.7 + t * .03) * 1.2), m = fb(q * 1.5 + 7. - t * .02);
  vec3 c = vec3(.018, .016, .035) + a * pow(n, 2.6) * 1.25 + b * pow(m, 3.4) * 1.4;
  for (int i = 1; i < 4; i++) { float f = float(i); vec2 g = p * (14. * f) + t * .06 / f, id = floor(g); float e = h1(id + f); c += step(.965, e) * smoothstep(.12, 0., length(fract(g) - .5 - .3 * (vec2(h1(id + 9.), h1(id + 5.)) - .5))) * (.4 + .6 * sin(t * (1. + e * 3.) + e * 90.)); }
  return c;
}
vec3 tunnel(vec2 p) { p += .12 * vec2(sin(t * .3), cos(t * .23)); float l = length(p) + .001, an = atan(p.y, p.x) / 3.1416, z = .32 / l + t * .55; float g = smoothstep(.90, 1., abs(sin(z * 7.))) + smoothstep(.93, 1., abs(sin(an * 25.1327 + sin(z) * .6))); vec3 c = mix(a, b, .5 + .5 * sin(z * 1.4 + an * 3.1416)); return c * (.09 + g * .75) * smoothstep(0., .55, l) + a * .02 / (l + .06); }
vec3 sunset(vec2 u, vec2 p) {
  vec3 c; float y = p.y + .06;
  if (y > 0.) { c = mix(a * .55 + b * .12, vec3(.02, .015, .05), smoothstep(0., .5, y)); float l = length(p - vec2(0, .19)); float cut = step(.0, sin((p.y - .02) * 95.) + (p.y - .02) * 9.); c = mix(c, mix(b, a, smoothstep(.0, .4, p.y)) * 1.25, smoothstep(.232, .228, l) * cut); c += b * .06 / (abs(l - .23) + .12); c += step(.997, h1(floor(p * 160.))) * smoothstep(.1, .5, y); float hill = .055 + .07 * ns(vec2(p.x * 3., 1.)) * smoothstep(.15, .7, abs(p.x)); if (y < hill) c = a * .05 + b * .3 * smoothstep(.008, 0., hill - y); }
  else { float z = .14 / (-y + .004); vec2 g = vec2(p.x * z * 3.6, z * 1.8 + t * .9), w = fwidth(g); vec2 e = abs(fract(g - .5) - .5) / max(w, .001); c = vec3(.02, .01, .05) + mix(b, a, u.x) * (1. - min(min(e.x, e.y) * .7, 1.)) * exp(-z * .20) * 1.15 + b * .16 * exp(y * 16.); }
  return c;
}
vec3 aurora(vec2 u, vec2 p) { vec3 c = mix(vec3(.01, .02, .05), a * .05, u.y); for (int i = 0; i < 4; i++) { float f = float(i), x = p.x * (1. + .2 * f) + f * 3.; float y = .18 * sin(x * 1.3 + t * .16 + f) + .12 * fb(vec2(x * 2. + t * .1, f)) - .1 + .07 * f; float d = p.y - y; float ray = .35 + .65 * fb(vec2(x * 9. + t * .25, f * 7.)); c += mix(a, b, f / 3.) * smoothstep(0., .03, d) * exp(-d * 4.2) * ray * .5; } c += step(.9965, h1(floor(p * 150.))) * .7 * u.y; return c; }
vec3 lava(vec2 p) { float v = 0.; for (int i = 0; i < 8; i++) { float f = float(i); vec2 q = vec2(.95 * sin(t * (.11 + .03 * f) + f * 2.1), .5 * cos(t * (.17 + .02 * f) + f * 1.3)); v += .035 * (1. + .5 * sin(f)) / dot(p - q, p - q); } float e = smoothstep(.95, 1.05, v); vec3 c = mix(a * .10 + b * .03, mix(a, b, clamp((v - 1.) * .4, 0., 1.)), e); return c + a * .30 * smoothstep(.5, 1., v) * (1. - e) + .25 * smoothstep(1.6, 4., v); }
vec3 water(vec2 u, vec2 p) { vec2 q = p * 3.2; float v = 0.; for (int i = 0; i < 4; i++) { float f = float(i); q += vec2(sin(q.y * 1.4 + t * .5 + f), cos(q.x * 1.3 - t * .4 + f * 1.7)) * .55; v += pow(1. - abs(sin(q.x + q.y * .6 + f)), 6.); } vec3 c = mix(a * .08, a * .55 + b * .12, u.y); c += (a * .5 + .4) * v * .10 * smoothstep(-.4, .9, u.y); float ry = fb(vec2((p.x - p.y * .45) * 3. + t * .05, 1.)); return c + (a + .3) * .16 * smoothstep(.45, .8, ry) * u.y; }
vec3 hexes(vec2 p) { vec2 q = p * 9., s2 = vec2(1., 1.732), A = mod(q, s2) - s2 * .5, B = mod(q - s2 * .5, s2) - s2 * .5, g = dot(A, A) < dot(B, B) ? A : B, id = q - g; float d = max(abs(g.x), dot(abs(g), vec2(.5, .866))); float e = h1(floor(id * 3.) + .5), w = sin(length(id) * .7 - t * 1.2) * .5 + .5; vec3 c = mix(a, b, e) * (.05 + .26 * w * w * e); c += mix(a, vec3(1.), .25) * smoothstep(.455, .5, d) * (.07 + .5 * pow(w, 6.)); return c; }
vec3 storm(vec2 u, vec2 p) { vec2 q = p * 1.3 + vec2(t * .05, 0); float n = fb(q + vec2(fb(q + t * .06), fb(q + 4.)) * 1.6), l = fb(q * 2. - t * .04); vec3 c = mix(a * .06, a * .42 + .06, pow(n, 1.6)) + b * .14 * pow(l, 3.); float s2 = floor(t * .35), g = h1(vec2(s2, 7.)); c += (a * .4 + .3) * .5 * smoothstep(.72, 1., g) * exp(-pow(fract(t * .35) - .4, 2.) * 40.) * pow(n, 2.5) * exp(-length(p - vec2(g * 3. - 2.4, .2)) * 1.6); return c * (.5 + .7 * u.y); }
void main() {
  vec2 u = gl_FragCoord.xy / r, p = (gl_FragCoord.xy - .5 * r) / r.y;
  vec3 c = s == 2 ? swell(u, p) : s == 3 ? silk(u, p) : s == 4 ? towers(p) : s == 5 ? blocks(u, p) : s == 6 ? core(p) : s == 7 ? sweep(u, p) : s == 8 ? paper(u, p) : s == 9 ? nebula(u, p) : s == 10 ? tunnel(p) : s == 11 ? sunset(u, p) : s == 12 ? aurora(u, p) : s == 13 ? lava(p) : s == 14 ? water(u, p) : s == 15 ? hexes(p) : storm(u, p);
  bool pale = s == 7 || s == 8;
  if (!pale) { c *= mix(.45, 1.25, k); c *= 1. - .38 * dot(p, p); }
  o = vec4(c + (s == 5 ? 0. : (h1(gl_FragCoord.xy + t) - .5) / 128.), 1.);
}`;

const rgb = (x) => { const n = parseInt(x.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
// A second color that goes with the first: the same strength, further round the wheel.
function partner([r, g, b_], turn = 0.13) {
  const mx = Math.max(r, g, b_), mn = Math.min(r, g, b_), d = mx - mn, l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let hh = !d ? 0 : mx === r ? ((g - b_) / d + 6) % 6 : mx === g ? (b_ - r) / d + 2 : (r - g) / d + 4;
  hh = (hh / 6 + turn) % 1;
  const f = (n) => { const q = (n + hh * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(q - 3, 9 - q, 1)); };
  return [f(0), f(8), f(4)];
}

class Scene {
  constructor(canvas) { this.c = canvas; this.kind = "none"; this.a = [0.5, 0.5, 0.6]; this.want = this.a; this.t = 20 + Math.random() * 30; this.speed = 1; this.k = 0.5; this.last = 0; this.cost = 0; this.scale = 0; }
  start() {
    const g = this.g = this.c.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!g) return false;
    const sh = (type, src) => { const x = g.createShader(type); g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.warn("scene:", g.getShaderInfoLog(x)); return x; };
    const p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, "#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }")); g.attachShader(p, sh(g.FRAGMENT_SHADER, SCENE_SRC)); g.bindAttribLocation(p, 0, "p"); g.linkProgram(p); g.useProgram(p);
    this.u = Object.fromEntries(["r", "t", "k", "a", "b", "s"].map((n) => [n, g.getUniformLocation(p, n)]));
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const x = g.getExtension("WEBGL_debug_renderer_info"); this.soft = isSoftware(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER));
    return true;
  }
  set(kind, color, strength, speed, second) {
    const fresh = kind !== this.kind;
    this.kind = kind; this.want = rgb(color); this.second = second ? rgb(second) : null; this.k = strength; this.speed = 0.15 + speed * 1.7;
    this.c.hidden = kind === "none";
    if (fresh) { this.a = this.want; this.c.classList.remove("in"); void this.c.offsetWidth; this.c.classList.add("in"); this.still = false; }
    if (kind !== "none" && !this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame((n) => this.step(n)); }
  }
  step(now) {
    if (this.kind === "none" || !this.c.isConnected) { this.on = false; return; }
    requestAnimationFrame((n) => this.step(n));
    const busy = this === mainScene ? mode !== "browse" || S.running || (HAND && show_.on) : false;
    if (document.hidden || busy || (calm.matches && this.still)) { this.last = now; return; }
    // Slow computers draw it smaller and less often, so menus stay quick.
    const low = prefs.detail === "low" || (prefs.detail !== "high" && (this.soft || this.scale < 0.4 && this.scale > 0));
    if (now - this.last < (low ? 48 : HAND ? (ring.busy ? 64 : 32) : layers.length && this === mainScene ? 30 : 12)) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    if (!low && !HAND && this.last && prefs.detail !== "high") { this.cost += (dt * 1000 - this.cost) * 0.04; if (this.cost > 27 && !layers.length) { this.scale = (this.scale || 0.75) * 0.75; this.cost = 16; } }
    this.last = now; this.t += dt * this.speed; this.still = true;
    if (!this.g && !this.start()) { this.kind = "none"; return; }
    for (let i = 0; i < 3; i++) this.a[i] += (this.want[i] - this.a[i]) * Math.min(1, dt * 5);
    const g = this.g, c = this.c, retro = this.kind === "blocks", w = c.clientWidth, hh = c.clientHeight;
    if (!w || !hh) return;
    const k = retro ? Math.min(1, 270 / hh) : low ? 0.3 : HAND ? 0.5 : (this.scale || 0.75), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(hh * k));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    c.style.imageRendering = retro ? "pixelated" : "auto";
    g.viewport(0, 0, W, H);
    g.uniform2f(this.u.r, W, H); g.uniform1f(this.u.t, this.t); g.uniform1f(this.u.k, this.k); g.uniform3fv(this.u.a, this.a); g.uniform3fv(this.u.b, this.second || partner(this.a)); g.uniform1i(this.u.s, SCENE_ID[this.kind]);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
}

/* ---------- particles ---------- */
const EFFECTS = [["none", "None"], ["dust", "Drifting dust"], ["stars", "Stars"], ["rain", "Rain"], ["snow", "Snow"], ["bubbles", "Bubbles"], ["embers", "Embers"], ["fireflies", "Fireflies"], ["confetti", "Confetti"], ["petals", "Petals"], ["leaves", "Autumn leaves"],
  ["sparks", "Spark fountain"], ["warp", "Hyperspace"], ["meteors", "Meteors"], ["orbit", "Orbiting swarm"], ["shapes", "Floating shapes"], ["pixels", "Rising pixels"], ["code", "Falling code"], ["web", "Constellation"], ["notes", "Hearts"], ["ribbons", "Ribbons"], ["grid", "Moving grid"]];
const HOW_MANY = { dust: 90, stars: 260, rain: 240, snow: 180, bubbles: 60, embers: 110, fireflies: 46, confetti: 120, petals: 70, leaves: 48, sparks: 130, warp: 260, meteors: 14, orbit: 170, shapes: 34, pixels: 100, code: 54, web: 64, notes: 40 };
const calm = matchMedia("(prefers-reduced-motion: reduce)"), TAU = Math.PI * 2;
const PARTY = ["#ff5d73", "#ffc93f", "#4fdc8b", "#3fa9ff", "#c77dff", "#ffffff"], GLYPHS = "0123456789ABCDEF<>[]{}+*=/#%";
function polygon(g, n, r, turn = 0) { g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(Math.cos(turn + (i / n) * TAU) * r, Math.sin(turn + (i / n) * TAU) * r); g.closePath(); }
function heart(g, r) { g.beginPath(); g.moveTo(0, r * 0.9); g.bezierCurveTo(-r * 1.5, -r * 0.2, -r * 0.8, -r * 1.2, 0, -r * 0.4); g.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.5, -r * 0.2, 0, r * 0.9); }

class Fx {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext("2d"); this.look = {}; this.bits = []; this.on = false; this.t = 0; }
  set(look) {
    const L = this.look, changed = look.effect !== L.effect || look.amount !== L.amount;
    if (look.effectColor !== L.effectColor) this.dot = null;
    this.look = look;
    if (changed) this.bits = [];
    if (look.effect === "none") { this.on = false; this.g.clearRect(0, 0, this.c.width, this.c.height); return; }
    if (!this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame((n) => this.step(n)); }
  }
  size() {
    const w = this.c.clientWidth, hh = this.c.clientHeight;
    if (this.c.width !== w || this.c.height !== hh) { this.c.width = w; this.c.height = hh; this.bits = []; }
    return w > 0 && hh > 0;
  }
  make(w, hh) {
    const n = Math.round((HOW_MANY[this.look.effect] || 0) * this.look.amount * Math.min(1.6, (w * hh) / 900000 + 0.35));
    this.bits = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * 0.75, p: Math.random() * TAU, c: PARTY[(Math.random() * PARTY.length) | 0], life: Math.random() }));
  }
  step(now) {
    if (!this.on || !this.c.isConnected) { this.on = false; return; }
    requestAnimationFrame((n) => this.step(n));
    if (HAND && now - this.last < (ring.busy ? 64 : 30)) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    // While a game covers the menus, only the effects made for playing run.
    const seen = this === mainFx ? mode === "browse" && !S.running : this === stageFx ? mode === "play" && !layers.length : true;
    if (!document.hidden && seen && this.size()) this.draw(calm.matches ? 0 : dt * (0.25 + this.look.speed * 1.5));
  }
  spot(x, y, r) { // a soft glowing dot, drawn once and then stamped
    if (!this.dot) {
      const d = this.dot = document.createElement("canvas"), g = d.getContext("2d"), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      d.width = d.height = 64;
      const c = this.look.effectColor; f.addColorStop(0, "#ffffff"); f.addColorStop(0.18, c); f.addColorStop(0.45, c + "55"); f.addColorStop(1, c + "00");
      g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    }
    this.g.drawImage(this.dot, x - r, y - r, r * 2, r * 2);
  }
  draw(dt) {
    const { g, c, look } = this, w = c.width, hh = c.height, e = look.effect, big = 0.5 + (look.size ?? 0.5), t = this.t += dt;
    g.clearRect(0, 0, w, hh);
    g.fillStyle = g.strokeStyle = look.effectColor;
    if (e === "ribbons") {
      const n = 2 + Math.round(look.amount * 5);
      g.lineWidth = Math.max(8, hh * 0.05) * big;
      for (let i = 0; i < n; i++) { g.globalAlpha = 0.05 + 0.05 * (i % 3); g.beginPath(); for (let x = -20; x <= w + 20; x += 24) g.lineTo(x, hh * (0.25 + 0.5 * (i / n)) + Math.sin(x / w * 5 + t * (0.4 + i * 0.09) + i * 1.7) * hh * 0.14); g.stroke(); }
      return;
    }
    if (e === "grid") {
      const top = hh * 0.58, lines = 8 + Math.round(look.amount * 18);
      g.lineWidth = 1.5 * big;
      for (let i = 0; i < lines; i++) { const d = ((i + t * 1.2) % lines) / lines, y = top + (hh - top) * d * d; g.globalAlpha = 0.4 * d; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.globalAlpha = 0.16; g.beginPath();
      for (let i = -lines; i <= lines; i++) { g.moveTo(w / 2 + i * w / lines * 0.22, top); g.lineTo(w / 2 + i * w / lines * 1.6, hh); }
      g.stroke();
      return;
    }
    if (!this.bits.length) this.make(w, hh);
    if (e === "web") {
      const far = Math.min(w, hh) * 0.2;
      for (const b of this.bits) { b.x += Math.cos(b.p) * dt * 0.02 * b.z; b.y += Math.sin(b.p) * dt * 0.03 * b.z; if (b.x < -0.03 || b.x > 1.03) b.p = Math.PI - b.p, b.x = Math.min(1.03, Math.max(-0.03, b.x)); if (b.y < -0.03 || b.y > 1.03) b.p = -b.p, b.y = Math.min(1.03, Math.max(-0.03, b.y)); }
      g.lineWidth = big;
      for (let i = 0; i < this.bits.length; i++) {
        const A_ = this.bits[i], x = A_.x * w, y = A_.y * hh;
        g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, 1.2 + 1.6 * A_.z * big, 0, TAU); g.fill();
        for (let j = i + 1; j < this.bits.length; j++) { const B = this.bits[j], d = Math.hypot(B.x * w - x, B.y * hh - y); if (d < far) { g.globalAlpha = 0.35 * (1 - d / far); g.beginPath(); g.moveTo(x, y); g.lineTo(B.x * w, B.y * hh); g.stroke(); } }
      }
      return;
    }
    g.lineCap = "round";
    if (e === "code") g.font = `${Math.round(13 + 8 * big)}px "Share Tech Mono", monospace`;
    for (const b of this.bits) {
      const { z, p } = b, x = b.x * w, y = b.y * hh;
      if (e === "rain") { b.y += dt * z * 1.5; b.x -= dt * z * 0.16; const len = (10 + 26 * z) * big; g.globalAlpha = 0.14 + 0.3 * z; g.lineWidth = z * 1.7 * big; g.beginPath(); g.moveTo(x, y); g.lineTo(x + len * 0.12, y - len); g.stroke(); }
      else if (e === "stars") { b.x -= dt * z * 0.012; g.globalAlpha = (0.25 + 0.55 * z) * (0.65 + 0.35 * Math.sin(t * 2.2 * z + p)); g.beginPath(); g.arc(x, y, z * 1.7 * big, 0, TAU); g.fill(); }
      else if (e === "bubbles") { b.y -= dt * z * 0.12; const r = (4 + 18 * z * z) * big, X = x + Math.sin(t + p) * 0.008 * w; g.globalAlpha = 0.14 + 0.3 * z; g.lineWidth = 1.6; g.beginPath(); g.arc(X, y, r, 0, TAU); g.stroke(); g.beginPath(); g.arc(X, y, r * 0.68, 3.5, 4.4); g.stroke(); }
      else if (e === "snow") { b.y += dt * z * 0.14; b.x += Math.sin(t + p) * dt * 0.02; g.globalAlpha = 0.3 + 0.55 * z; g.beginPath(); g.arc(x, y, (1 + 2.6 * z) * big, 0, TAU); g.fill(); }
      else if (e === "embers") { b.y -= dt * z * 0.16; b.x += Math.sin(t * 1.3 + p) * dt * 0.05; g.globalAlpha = Math.min(1, b.y * 1.6) * (0.55 + 0.45 * Math.sin(t * 9 * z + p)); this.spot(x, y, (3 + 8 * z) * big); }
      else if (e === "fireflies") { b.x += Math.cos(p + t * 0.7 * z) * dt * 0.05; b.y += Math.sin(p * 1.7 + t * 0.9 * z) * dt * 0.06; g.globalAlpha = Math.pow(0.5 + 0.5 * Math.sin(t * 1.6 * z + p), 3); this.spot(x, y, (7 + 13 * z) * big); }
      else if (e === "confetti") { b.y += dt * (0.10 + 0.16 * z); b.x += Math.sin(t * 1.4 + p) * dt * 0.04; const s = (5 + 7 * z) * big; g.save(); g.translate(x, y); g.rotate(p + t * 2 * z); g.scale(1, Math.cos(t * 5 * z + p)); g.globalAlpha = 0.9; g.fillStyle = b.c; g.fillRect(-s / 2, -s / 4, s, s / 2); g.restore(); }
      else if (e === "petals" || e === "leaves") { b.y += dt * (0.05 + 0.07 * z); b.x += dt * (0.02 + 0.05 * Math.sin(t * 0.8 + p)); const s = (6 + 9 * z) * big * (e === "leaves" ? 1.4 : 1); g.save(); g.translate(x, y); g.rotate(p + Math.sin(t * 1.1 + p) * 1.6); g.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * 0.9 * z + p))); g.globalAlpha = 0.35 + 0.5 * z; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.8, -s * 0.2, 0, s); g.quadraticCurveTo(-s * 0.8, -s * 0.2, 0, -s); g.fill(); if (e === "leaves") { g.globalAlpha *= 0.6; g.strokeStyle = "#0008"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s * 1.2); g.stroke(); } g.restore(); }
      else if (e === "sparks") { b.life += dt * (0.35 + 0.4 * z); if (b.life > 1) { b.life = 0; b.p = Math.random() * TAU; } const L = b.life, vx = Math.cos(p) * 0.34 * z, X = (0.5 + vx * L) * w, Y = (1.02 - (1.5 * L - 1.45 * L * L) * (0.5 + 0.55 * z)) * hh; g.globalAlpha = 1 - L; g.lineWidth = 1.8 * big; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - vx * w * 0.03, Y + (1.5 - 2.9 * L) * 0.02 * hh); g.stroke(); this.spot(X, Y, 5 * big); }
      else if (e === "warp") { b.life += dt * (0.18 + 0.5 * z) * (0.3 + b.life); if (b.life > 1) { b.life = 0.02; b.p = Math.random() * TAU; } const R = Math.hypot(w, hh) * 0.55, a0 = b.life * b.life * R, a1 = a0 * (0.86 - 0.08 * z); g.globalAlpha = Math.min(1, b.life * 1.6); g.lineWidth = (0.4 + 2 * b.life * z) * big; g.beginPath(); g.moveTo(w / 2 + Math.cos(p) * a0, hh / 2 + Math.sin(p) * a0); g.lineTo(w / 2 + Math.cos(p) * a1, hh / 2 + Math.sin(p) * a1); g.stroke(); }
      else if (e === "meteors") { b.life += dt * (0.10 + 0.22 * z); if (b.life > 1) { b.life = 0; b.x = Math.random() * 1.2; b.y = Math.random() * 0.5 - 0.1; } if (b.life < 0.4) { const L = b.life / 0.4, X = x - L * w * 0.45, Y = y + L * hh * 0.5, len = (60 + 110 * z) * big, f = g.createLinearGradient(X, Y, X + len, Y - len * 0.7); f.addColorStop(0, look.effectColor); f.addColorStop(1, look.effectColor + "00"); g.strokeStyle = f; g.globalAlpha = Math.sin(L * Math.PI); g.lineWidth = 2.2 * big; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + len, Y - len * 0.7); g.stroke(); this.spot(X, Y, 7 * big); } }
      else if (e === "orbit") { b.p += dt * (0.25 + 0.5 * (1 - z)); const R = Math.min(w, hh) * (0.16 + 0.42 * z), X = w / 2 + Math.cos(p) * R * 1.35, Y = hh / 2 + Math.sin(p) * R * 0.42 + Math.cos(p) * R * 0.25; g.globalAlpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(p)); this.spot(X, Y, (2.5 + 4 * (0.5 + 0.5 * Math.sin(p))) * big); }
      else if (e === "shapes" || e === "notes") { b.y -= dt * z * 0.05; b.x += Math.sin(t * 0.4 + p) * dt * 0.02; const s = (9 + 20 * z) * big; g.save(); g.translate(x, y); g.globalAlpha = 0.16 + 0.34 * z; g.lineWidth = 2.4 * big; if (e === "notes") { g.rotate(Math.sin(t + p) * 0.3); heart(g, s * 0.7); g.fill(); } else { g.rotate(p + t * 0.3 * (z - 0.6)); const n = (p * 10 | 0) % 4; if (n === 3) { g.beginPath(); g.arc(0, 0, s * 0.8, 0, TAU); } else polygon(g, [3, 4, 6][n], s); g.stroke(); } g.restore(); }
      else if (e === "pixels") { b.y -= dt * z * 0.11; const s = Math.round((3 + 9 * z) * big), q = s; g.globalAlpha = Math.max(0, Math.min(1, b.y * 1.3)) * (0.2 + 0.6 * z); g.fillRect(Math.round(x / q) * q, Math.round(y / q) * q, s, s); }
      else if (e === "code") { b.y += dt * (0.12 + 0.3 * z); const s = 13 + 8 * big, X = Math.round(x / s) * s; for (let i = 0; i < 12; i++) { g.globalAlpha = (1 - i / 12) * (0.25 + 0.6 * z); g.fillText(GLYPHS[(((y / s | 0) - i) * 7 + (p * 31 | 0) + GLYPHS.length * 40) % GLYPHS.length], X, Math.round(y / s - i) * s); } if (b.y > 1.5) { b.y = -0.1; b.x = Math.random(); } continue; }
      else { b.x += Math.cos(p + t * 0.3) * dt * 0.025; b.y -= dt * z * 0.035; g.globalAlpha = (0.2 + 0.45 * z) * (0.7 + 0.3 * Math.sin(t * 1.4 + p)); g.beginPath(); g.arc(x, y, (1 + 2 * z) * big, 0, TAU); g.fill(); }
      if (e === "sparks" || e === "warp" || e === "meteors" || e === "orbit") continue;
      if (b.y > 1.08) { b.y = -0.06; b.x = Math.random() * 1.1; } else if (b.y < -0.08) { b.y = 1.06; b.x = Math.random(); }
      if (b.x < -0.06) b.x = 1.06; else if (b.x > 1.12) b.x = -0.05;
    }
  }
}
const mainFx = new Fx($("#fx")), stageFx = new Fx($("#stageFx")), mainScene = new Scene($("#scene"));

/* ---------- a burst from what you just picked ---------- */
const REACTIONS = [["sparks", "Sparks"], ["ripple", "Ripples"], ["pixels", "Pixels"], ["shapes", "Shapes"], ["hearts", "Hearts"], ["none", "Nothing"]];
const pop = { c: $("#pop"), bits: [], on: false };
function burst(el, strong) {
  const kind = prefs.reactive || "sparks";
  if (kind === "none" || calm.matches || !el || mode !== "browse") return;
  const r = el.getBoundingClientRect(), col = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#ffffff", n = kind === "ripple" ? 1 : strong ? 26 : 7;
  if (!r.width || pop.bits.length > 260) return;
  const x = strong ? r.left + r.width / 2 : r.left + Math.min(r.width / 2, 60), y = r.top + r.height / 2;
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (strong ? 160 : 70) + Math.random() * (strong ? 330 : 110); pop.bits.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, a, s: 2 + Math.random() * 5, life: 0, end: strong ? 0.75 : 0.45, col: Math.random() < 0.3 ? "#ffffff" : col, w: r.width, h: r.height, strong }); }
  if (!pop.on) { pop.on = true; pop.last = performance.now(); pop.c.hidden = false; requestAnimationFrame(popStep); }
}
function popStep(now) {
  const { c } = pop, g = c.getContext("2d"), dt = Math.min(0.05, (now - pop.last) / 1000);
  pop.last = now;
  if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; }
  g.clearRect(0, 0, c.width, c.height);
  pop.bits = pop.bits.filter((b) => (b.life += dt) < b.end);
  for (const b of pop.bits) {
    const L = b.life / b.end;
    b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - dt * 3; b.vy = b.vy * (1 - dt * 3) + 160 * dt;
    g.globalAlpha = 1 - L; g.fillStyle = g.strokeStyle = b.col; g.lineWidth = 2;
    if (b.kind === "ripple") { const k = L * (b.strong ? 60 : 24); g.globalAlpha = (1 - L) * 0.8; g.lineWidth = 3 * (1 - L) + 0.5; g.beginPath(); g.roundRect(b.x - b.w / 2 - k, b.y - b.h / 2 - k, b.w + k * 2, b.h + k * 2, 14 + k); if (!b.strong) { b.x += (0) ; } b.vx = b.vy = 0; g.stroke(); }
    else if (b.kind === "pixels") { const s = Math.round(b.s * 1.6); g.fillRect(Math.round(b.x / s) * s, Math.round(b.y / s) * s, s, s); }
    else if (b.kind === "shapes") { g.save(); g.translate(b.x, b.y); g.rotate(b.a + L * 3); polygon(g, 3 + (b.a * 7 | 0) % 3, b.s * 1.8); g.stroke(); g.restore(); }
    else if (b.kind === "hearts") { g.save(); g.translate(b.x, b.y); heart(g, b.s * 1.5); g.fill(); g.restore(); }
    else { g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05); g.lineWidth = b.s * 0.5 * (1 - L); g.stroke(); }
  }
  if (pop.bits.length) requestAnimationFrame(popStep); else { pop.on = false; c.hidden = true; }
}

/* ---------- menu sounds, made on the spot ---------- */
// wave, note for moving, note for choosing, length, softness
const VOICES = { deck: ["triangle", 660, [660, 990], 0.05], ps1: ["square", 420, [420, 630, 840], 0.04], ps2: ["sine", 880, [440, 660, 1320], 0.13], ps3: ["sine", 1320, [990, 1480], 0.05], psp: ["sine", 1180, [880, 1180], 0.045], nds: ["triangle", 1050, [780, 1050, 1570], 0.05], n3ds: ["triangle", 1175, [880, 1175, 1760], 0.05], vita: ["sine", 990, [740, 990, 1480], 0.06], xbox: ["sawtooth", 180, [140, 210, 420], 0.09], x360: ["triangle", 740, [520, 780], 0.06],
  nes: ["square", 784, [988, 1319], 0.05], snes: ["triangle", 880, [660, 880, 1320], 0.06], gb: ["square", 1048, [1048, 2096], 0.06], gbc: ["square", 1175, [784, 1175, 1568], 0.045], gba: ["triangle", 1320, [880, 1109, 1760], 0.06],
  sms: ["square", 523, [523, 784], 0.045], gen: ["sawtooth", 294, [294, 440, 587], 0.06], atari: ["square", 220, [220, 165, 330], 0.05] };
let ear = null;
function chime(what) {
  const vol = prefs.uiSound ?? 0.35;
  if (!vol || mode === "play" || mode === "guest" && what !== "menu") return;
  try {
    ear ??= new AudioContext({ latencyHint: "interactive" });
    if (ear.state !== "running") { ear.resume().catch(() => {}); if (!navigator.userActivation || !navigator.userActivation.hasBeenActive) return; }
    const [wave, step, notes, len] = VOICES[prefs.soundPack] || VOICES[document.body.dataset.skin] || VOICES.deck, t = ear.currentTime;
    const list = what === "move" ? [step] : what === "back" ? [...notes].reverse().slice(-2) : what === "open" ? [...notes, notes.at(-1) * 1.5] : notes;
    list.forEach((f, i) => {
      const o = ear.createOscillator(), g = ear.createGain(), lp = ear.createBiquadFilter(), at = t + i * 0.055, L = what === "open" ? len * 5 : len * (what === "move" ? 1 : 1.8);
      o.type = wave; o.frequency.setValueAtTime(f, at); if (wave === "sawtooth") o.frequency.exponentialRampToValueAtTime(f * 0.6, at + L);
      lp.type = "lowpass"; lp.frequency.value = wave === "square" || wave === "sawtooth" ? 1700 : 6000;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol * (what === "move" ? 0.07 : 0.13), at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + L + 0.03);
      o.connect(lp).connect(g).connect(ear.destination); o.start(at); o.stop(at + L + 0.05);
    });
  } catch { /* no sound device */ }
}

/* ---------- light around the game ---------- */
// The game's own picture, very small and blurred, fills the empty edges.
const halo = {
  c: $("#glow"), last: 0,
  draw(canvas, now) { // blurred while tiny, so it costs next to nothing
    if (now - this.last < 66) return;
    this.last = now;
    const c = this.c, g = c.getContext("2d");
    if (c.width !== 48) { c.width = 48; c.height = 30; }
    g.filter = "blur(3px) saturate(1.5)"; g.globalAlpha = 0.3; g.drawImage(canvas, -3, -3, 54, 36);
  },
};
