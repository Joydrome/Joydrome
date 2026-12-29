"use strict";
/* Games are wide, on every phone and tablet. Where the device turns the screen by itself this does nothing.
   Where it does not (an iPhone in a browser, or with its rotation locked) the page is laid on its side instead,
   so holding the phone sideways shows the game the right way up. Everything asks here how large the screen is and
   where a finger touched, so nothing else has to know. */
const turn = {
  on: false, way: "left", // the side the top of the phone goes to
  W: () => (turn.on ? innerHeight : innerWidth), H: () => (turn.on ? innerWidth : innerHeight),
  xy: (t) => (!turn.on ? [t.clientX, t.clientY] : turn.way === "left" ? [t.clientY, innerWidth - t.clientX] : [innerHeight - t.clientY, t.clientX]),
  box(e) { // like getBoundingClientRect, but as the player sees it
    const r = e.getBoundingClientRect(); if (!turn.on) return r; const l = turn.way === "left", left = l ? r.top : innerHeight - r.bottom, top = l ? innerWidth - r.right : r.left;
    return { left, top, x: left, y: top, width: r.height, height: r.width, right: left + r.height, bottom: top + r.width };
  },
  probe: null,
  raw() { let p = turn.probe; if (!p) { p = turn.probe = document.createElement("div"); p.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"; document.documentElement.append(p); } const s = getComputedStyle(p); return ["Top", "Right", "Bottom", "Left"].map((k) => parseFloat(s["padding" + k]) || 0); },
  // the parts covered by the camera, the rounded corners and the bar: top, right, bottom, left
  edges() { const [t, r, b, l] = turn.raw(); return turn.way === "left" ? [r, b, l, t] : [l, t, r, b]; },
  // wide: a game is on the screen. Answers whether something changed.
  set(wide, way) {
    const on = !!wide && innerHeight > innerWidth, d = document.documentElement, key = on ? [innerWidth, innerHeight, way || turn.way].join() : ""; if (way) turn.way = way; if (key === turn.key) return false; turn.key = key; turn.on = on;
    if (!turn.css) { turn.css = document.createElement("style"); turn.css.textContent = "html.turned{overflow:hidden!important}html.turned>body{position:fixed!important;left:0!important;top:0!important;right:auto!important;bottom:auto!important;margin:0!important;width:var(--tw)!important;height:var(--th)!important;min-height:0!important;max-width:none!important;overflow:hidden!important;transform-origin:0 0!important;transform:var(--tt)!important}"; document.head.append(turn.css); }
    d.classList.toggle("turned", on);
    if (on) { const W = innerHeight, H = innerWidth, e = turn.edges(); d.style.setProperty("--tw", W + "px"); d.style.setProperty("--th", H + "px"); d.style.setProperty("--tt", turn.way === "left" ? `translateX(${H}px) rotate(90deg)` : `translateY(${W}px) rotate(-90deg)`); ["--t", "--r", "--b", "--l"].forEach((k, i) => d.style.setProperty(k, e[i] + "px")); }
    else for (const k of ["--t", "--r", "--b", "--l"]) d.style.removeProperty(k);
    return true;
  },
};
