"use strict";
/* Art around the game: drawn for the size of the window, in the empty edges
   beside older games. All of it is Joydrome's own drawing. */

const BEZELS = [["auto", "The console's own"], ["none", "None"], ["tv", "Old television"], ["pocket", "Handheld"], ["arcade", "Arcade cabinet"], ["neon", "Neon lines"], ["stage", "Theater"], ["space", "Starfield"], ["bricks", "Pixel blocks"], ["wood", "Wooden shelf"]];
const OWN_BEZEL = { nes: "tv", snes: "tv", sms: "tv", gen: "arcade", a26: "wood", a78: "wood", gb: "pocket", gbc: "pocket", gba: "pocket", gg: "pocket" };
function bezelOf(sys) {
  let k = (prefs.bezelOf || {})[sys] || prefs.bezel;
  if (k === "auto") k = effectiveLook(sys).wall && effectiveLook(sys).around ? "none" : OWN_BEZEL[sys] || "none"; // your own wallpaper comes first
  return k;
}
function bezelChoice(sys) {
  if (!sys) return prefChoice("bezel", BEZELS);
  return choice("bz-" + sys, [["", "Same as everywhere"], ...BEZELS], (prefs.bezelOf || {})[sys] || "", (v) => { const b = Object.assign({}, prefs.bezelOf); if (v) b[sys] = v; else delete b[sys]; setPref("bezelOf", b); });
}

// Draws it and says how far the picture has to stay from each edge.
function drawBezel(sys, a, alone) {
  const el = $("#bezel"), kind = bezelOf(sys), W = turn.W(), H = turn.H();
  let w = Math.min(W, H * a), hh = w / a;
  const whole = prefs.bezelWhole;
  if (whole) { w *= 0.84; hh *= 0.84; }
  const x = (W - w) / 2, y = (H - hh) / 2;
  if (!alone || kind === "none" || (x < 24 && y < 24)) { el.hidden = true; el.dataset.key_ = ""; return null; }
  const key = [kind, W, H, a.toFixed(3), whole, colorOf(sys)].join();
  if (el.dataset.key_ !== key) { el.dataset.key_ = key; el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${ART[kind](x, y, w, hh, W, H, colorOf(sys))}</svg>`; }
  el.hidden = false;
  return whole ? [y, x, y, x] : [0, 0, 0, 0];
}

// Everything but the picture itself.
const hole = (x, y, w, hh, W, H, r = 0) => `M0 0H${W}V${H}H0Z M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + hh - r}Q${x + w} ${y + hh} ${x + w - r} ${y + hh}H${x + r}Q${x} ${y + hh} ${x} ${y + hh - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
const cut = (x, y, w, hh, W, H) => `<clipPath id="bzc"><path clip-rule="evenodd" d="${hole(x, y, w, hh, W, H)}"/></clipPath>`;
const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // the same drawing every time
const edgeShade = (x, y, w, hh) => `<rect x="${x - 7}" y="${y - 7}" width="${w + 14}" height="${hh + 14}" rx="12" fill="none" stroke="#000" stroke-width="14" opacity=".55"/><rect x="${x - 15}" y="${y - 15}" width="${w + 30}" height="${hh + 30}" rx="18" fill="none" stroke="#fff" stroke-width="1.500" opacity=".16"/>`;
const ART = {
  tv(x, y, w, hh, W, H) {
    const side = Math.max(0, x), k = Math.min(side * 0.3, H * 0.075), cx = x + w + side / 2, lx = side / 2, n = Math.floor(H * 0.42 / 15);
    let o = `<defs>${cut(x, y, w, hh, W, H)}<linearGradient id="bz1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4350"/><stop offset=".5" stop-color="#2c2831"/><stop offset="1" stop-color="#17151b"/></linearGradient><radialGradient id="bz2" cx=".35" cy=".3"><stop offset="0" stop-color="#d9d4df"/><stop offset=".55" stop-color="#7d7785"/><stop offset="1" stop-color="#3a363f"/></radialGradient></defs><g clip-path="url(#bzc)"><path fill="url(#bz1)" d="M0 0H${W}V${H}H0Z"/>${edgeShade(x, y, w, hh)}`;
    if (side > 60) {
      for (let i = 0; i < n; i++) o += `<rect x="${side * 0.2}" y="${H * 0.29 + i * 15}" width="${side * 0.56}" height="6" rx="3" fill="#0d0c10"/>`;
      for (const [i, cy] of [[0, H * 0.24], [1, H * 0.46]]) { const a = i ? 2.4 : -0.7; o += `<circle cx="${cx}" cy="${cy}" r="${k * 1.25}" fill="#131117"/><circle cx="${cx}" cy="${cy}" r="${k}" fill="url(#bz2)"/><path d="M${cx} ${cy}L${cx + Math.cos(a) * k * 0.85} ${cy + Math.sin(a) * k * 0.85}" stroke="#1a181d" stroke-width="${k * 0.18}" stroke-linecap="round"/>`; for (let t = 0; t < 12; t++) { const b = (t / 12) * TAU; o += `<circle cx="${cx + Math.cos(b) * k * 1.5}" cy="${cy + Math.sin(b) * k * 1.5}" r="1.800" fill="#a49cab"/>`; } }
      o += `<rect x="${cx - k * 0.9}" y="${H * 0.66}" width="${k * 1.8}" height="${k * 0.62}" rx="4" fill="#100f13" stroke="#57515e"/><circle cx="${cx}" cy="${H * 0.8}" r="6" fill="#ff5a52"/><circle cx="${cx}" cy="${H * 0.8}" r="14" fill="#ff5a52" opacity=".22"/>`;
      o += `<path d="M${lx - side * 0.3} ${H * 0.86}h${side * 0.6}" stroke="#5b5463" stroke-width="3" stroke-linecap="round"/>`;
    }
    return o + "</g>";
  },
  pocket(x, y, w, hh, W, H, col) {
    const side = x, k = Math.min(side * 0.62, H * 0.26), lx = side / 2, rx = W - side / 2, cy = H * 0.46, t = k / 3, r = k * 0.29;
    let o = `<defs>${cut(x, y, w, hh, W, H)}<linearGradient id="bz1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="color-mix(in srgb, ${col} 62%, #fff)"/><stop offset=".25" stop-color="color-mix(in srgb, ${col} 82%, #333)"/><stop offset="1" stop-color="color-mix(in srgb, ${col} 45%, #14131a)"/></linearGradient></defs><g clip-path="url(#bzc)"><path fill="url(#bz1)" d="M0 0H${W}V${H}H0Z"/><rect x="${x - Math.min(26, side * 0.16)}" y="${y - 30}" width="${w + Math.min(52, side * 0.32)}" height="${hh + 60}" rx="16" fill="#191820"/>${edgeShade(x, y, w, hh)}`;
    if (side > 60) {
      o += `<circle cx="${lx}" cy="${cy}" r="${k * 0.62}" fill="#000" opacity=".16"/><path d="M${lx - t / 2} ${cy - k / 2}h${t}v${t}h${t}v${t}h${-t}v${t}h${-t}v${-t}h${-t}v${-t}h${t}z" fill="#23222a" stroke="#000" stroke-opacity=".4" stroke-width="2" stroke-linejoin="round"/><circle cx="${lx}" cy="${cy}" r="${t * 0.26}" fill="#15141a"/>`;
      for (const [dx, dy] of [[0.27, -0.25], [-0.27, 0.25]]) o += `<circle cx="${rx + dx * k}" cy="${cy + dy * k + 4}" r="${r}" fill="#000" opacity=".28"/><circle cx="${rx + dx * k}" cy="${cy + dy * k}" r="${r}" fill="color-mix(in srgb, ${col} 30%, #2a2832)"/><path d="M${rx + dx * k - r * 0.6} ${cy + dy * k - r * 0.35}a${r * 0.8} ${r * 0.8} 0 0 1 ${r * 0.8} ${-r * 0.4}" stroke="#fff" stroke-opacity=".4" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      for (const cx of [lx, rx]) o += `<rect x="${cx - k * 0.24}" y="${H * 0.76}" width="${k * 0.48}" height="${k * 0.13}" rx="${k * 0.065}" fill="#23222a" transform="rotate(-24 ${cx} ${H * 0.76})"/>`;
      for (let i = 0; i < 5; i++) o += `<rect x="${rx - k * 0.42 + i * k * 0.2}" y="${H * 0.87}" width="${k * 0.07}" height="${H * 0.075}" rx="4" fill="#000" opacity=".35" transform="rotate(-20 ${rx} ${H * 0.9})"/>`;
      o += `<circle cx="${lx}" cy="${H * 0.16}" r="5" fill="#ff5a52"/><circle cx="${lx}" cy="${H * 0.16}" r="12" fill="#ff5a52" opacity=".25"/>`;
    }
    return o + "</g>";
  },
  arcade(x, y, w, hh, W, H, col) {
    let o = `<defs>${cut(x, y, w, hh, W, H)}<linearGradient id="bz1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1030"/><stop offset="1" stop-color="#08060f"/></linearGradient></defs><g clip-path="url(#bzc)"><path fill="url(#bz1)" d="M0 0H${W}V${H}H0Z"/>`;
    const cols = [col, "#ffd23f", "#ff3f8e", "#29d3ff"];
    for (let s = 0; s < 2; s++) { const m = (v) => (s ? W - v : v); for (let i = 0; i < 9; i++) { const o_ = i * H * 0.17 - H * 0.35; o += `<path d="M${m(0)} ${o_}L${m(x)} ${o_ + x * 0.9}V${o_ + x * 0.9 + H * 0.045}L${m(0)} ${o_ + H * 0.045}Z" fill="${cols[i % 4]}" opacity="${0.9 - (i % 3) * 0.2}"/>`; } o += `<rect x="${s ? W - 9 : 0}" y="0" width="9" height="${H}" fill="#e9e4f5" opacity=".85"/>`; if (x > 90) o += `<g transform="translate(${m(x / 2)} ${H * 0.5}) rotate(${s ? 12 : -12})"><path d="M0 ${-x * 0.34}L${x * 0.1} ${-x * 0.1}L${x * 0.34} 0L${x * 0.1} ${x * 0.1}L0 ${x * 0.34}L${-x * 0.1} ${x * 0.1}L${-x * 0.34} 0L${-x * 0.1} ${-x * 0.1}Z" fill="#fff" stroke="#12091f" stroke-width="6" stroke-linejoin="round"/><circle r="${x * 0.09}" fill="${col}"/></g>`; }
    return o + `<rect x="${x - 26}" y="${y - 26}" width="${w + 52}" height="${hh + 52}" rx="14" fill="#0b0a10"/>${edgeShade(x, y, w, hh)}</g>`;
  },
  neon(x, y, w, hh, W, H, col) {
    let o = `<defs>${cut(x, y, w, hh, W, H)}<filter id="bzg" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs><g clip-path="url(#bzc)"><path fill="#07060d" d="M0 0H${W}V${H}H0Z"/>`;
    for (let i = 1; i < 14; i++) o += `<path d="M0 ${(H / 14) * i}H${W}" stroke="${col}" stroke-opacity=".13"/>`;
    for (let i = 1; i < W / 56; i++) o += `<path d="M${i * 56} 0V${H}" stroke="${col}" stroke-opacity=".13"/>`;
    for (const [d, c, s] of [[14, col, 6], [34, "#ff3fa4", 3], [52, "#23d5ff", 3]]) { const q = `x="${x - d}" y="${y - d}" width="${w + d * 2}" height="${hh + d * 2}" rx="${d}" fill="none" stroke="${c}"`; o += `<rect ${q} stroke-width="${s * 3}" opacity=".6" filter="url(#bzg)"/><rect ${q} stroke-width="${s}"/>`; }
    return o + "</g>";
  },
  stage(x, y, w, hh, W, H, col) {
    let o = `<defs>${cut(x, y, w, hh, W, H)}<linearGradient id="bz1"><stop offset="0" stop-color="color-mix(in srgb, ${col} 40%, #000)"/><stop offset=".5" stop-color="color-mix(in srgb, ${col} 85%, #300)"/><stop offset="1" stop-color="color-mix(in srgb, ${col} 40%, #000)"/></linearGradient></defs><g clip-path="url(#bzc)"><path fill="#0c0708" d="M0 0H${W}V${H}H0Z"/>`;
    const n = 5; for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) { const f = x / n, a = s ? W - (i + 1) * f : i * f; o += `<path d="M${a} 0h${f + 1}V${H * (0.97 + (i % 2) * 0.03)}q${-f / 2} ${H * 0.03} ${-f - 1} 0Z" fill="url(#bz1)"/>`; }
    for (let i = 0; i < 9; i++) { const f = W / 9; o += `<path d="M${i * f} 0h${f}q${-f / 2} ${H * 0.15} ${-f} 0Z" fill="url(#bz1)" stroke="#f2c14e" stroke-width="4"/>`; }
    return o + `<rect x="${x - 16}" y="${y - 16}" width="${w + 32}" height="${hh + 32}" fill="none" stroke="#d9a53a" stroke-width="10"/><rect x="${x - 9}" y="${y - 9}" width="${w + 18}" height="${hh + 18}" fill="none" stroke="#6d4b12" stroke-width="4"/></g>`;
  },
  space(x, y, w, hh, W, H, col) {
    const d = dice(77); let o = `<defs>${cut(x, y, w, hh, W, H)}<radialGradient id="bz1" cx="0" cy=".2" r="1.200"><stop offset="0" stop-color="color-mix(in srgb, ${col} 45%, #0a0a20)"/><stop offset=".6" stop-color="#0a0a1c"/><stop offset="1" stop-color="#030308"/></radialGradient><radialGradient id="bz2" cx=".3" cy=".3"><stop offset="0" stop-color="#fff2d6"/><stop offset=".35" stop-color="${col}"/><stop offset="1" stop-color="#120d1f"/></radialGradient></defs><g clip-path="url(#bzc)"><path fill="url(#bz1)" d="M0 0H${W}V${H}H0Z"/>`;
    for (let i = 0; i < 190; i++) o += `<circle cx="${(d() * W).toFixed(1)}" cy="${(d() * H).toFixed(1)}" r="${(0.5 + d() * d() * 2.2).toFixed(2)}" fill="#fff" opacity="${(0.25 + d() * 0.75).toFixed(2)}"/>`;
    const r = Math.min(x * 0.34, H * 0.13); if (r > 14) o += `<circle cx="${W - x * 0.48}" cy="${H * 0.25}" r="${r}" fill="url(#bz2)"/><ellipse cx="${W - x * 0.48}" cy="${H * 0.25}" rx="${r * 1.45}" ry="${r * 0.3}" fill="none" stroke="#ffe3b0" stroke-width="4" opacity=".75" transform="rotate(-18 ${W - x * 0.48} ${H * 0.25})"/><circle cx="${x * 0.4}" cy="${H * 0.76}" r="${r * 0.5}" fill="url(#bz2)" opacity=".8"/>`;
    return o + edgeShade(x, y, w, hh) + "</g>";
  },
  bricks(x, y, w, hh, W, H, col) {
    const d = dice(41), u = Math.max(22, Math.round(H / 26)); let o = `<defs>${cut(x, y, w, hh, W, H)}</defs><g clip-path="url(#bzc)"><path fill="#0d0c13" d="M0 0H${W}V${H}H0Z"/>`;
    for (let j = 0; j * u < H; j++) for (let i = 0; i * u < W; i++) { const cx = i * u, cy = j * u; if (cx > x && cx + u < x + w && cy > y && cy + u < y + hh) continue; const far = Math.min(Math.abs(cx - x), Math.abs(cx + u - x - w)) / Math.max(1, x), p = Math.round(18 + d() * 52 * (0.35 + far)); o += `<rect x="${cx + 1}" y="${cy + 1}" width="${u - 2}" height="${u - 2}" fill="color-mix(in srgb, ${col} ${Math.min(90, p)}%, #15131f)"/><path d="M${cx + 1} ${cy + 3}h${u - 2}" stroke="#fff" stroke-opacity=".14" stroke-width="3"/>`; }
    return o + edgeShade(x, y, w, hh) + "</g>";
  },
  wood(x, y, w, hh, W, H) {
    const d = dice(19); let o = `<defs>${cut(x, y, w, hh, W, H)}<linearGradient id="bz1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5430"/><stop offset="1" stop-color="#4a2915"/></linearGradient></defs><g clip-path="url(#bzc)"><path fill="url(#bz1)" d="M0 0H${W}V${H}H0Z"/>`;
    for (let i = 0; i < H / 9; i++) { const yy = i * 9 + d() * 5, b = (d() - 0.5) * 26; o += `<path d="M0 ${yy.toFixed(1)}Q${W * 0.12} ${(yy + b).toFixed(1)} ${W * 0.25} ${yy.toFixed(1)}T${W * 0.5} ${yy.toFixed(1)}T${W * 0.75} ${yy.toFixed(1)}T${W} ${yy.toFixed(1)}" fill="none" stroke="${d() < 0.5 ? "#2f1809" : "#a86a3d"}" stroke-opacity="${(0.12 + d() * 0.3).toFixed(2)}" stroke-width="${(1 + d() * 2.5).toFixed(1)}"/>`; }
    if (x > 60) for (let i = 0; i < 4; i++) { const yy = H * 0.24 + i * H * 0.17, cx = W - x / 2, g = Math.min(x * 0.24, 44); o += `<rect x="${cx - g * 0.5}" y="${yy - g}" width="${g}" height="${g * 2}" rx="8" fill="#140c07"/><rect x="${cx - g * 0.26}" y="${yy - g * (i % 2 ? 0.05 : 0.8)}" width="${g * 0.52}" height="${g * 0.85}" rx="6" fill="#c9c3bb"/><rect x="${cx - g * 0.26}" y="${yy - g * (i % 2 ? 0.05 : 0.8)}" width="${g * 0.52}" height="6" rx="3" fill="#fff"/>`; }
    return o + `<rect x="${x - 24}" y="${y - 24}" width="${w + 48}" height="${hh + 48}" rx="14" fill="#15100c"/>${edgeShade(x, y, w, hh)}</g>`;
  },
};
