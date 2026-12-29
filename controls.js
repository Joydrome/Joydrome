"use strict";
/* Moving around with a controller: every button, list, slider, color and text
   box in Joydrome can be reached and used without a mouse or keyboard. */

const FOCUS = "button, input, select, a[href]";
const canFocus = (e) => !e.disabled && !e.hidden && e.tabIndex >= 0 && e.offsetParent !== null;
const scrollTo = (e) => e.scrollIntoView({ block: "nearest", inline: "nearest" });

function navigate(p, held, L, R, now) {
  const dir = Object.assign({}, held);
  if (Math.abs(L[0]) > 0.6 && Math.abs(L[0]) > Math.abs(L[1])) dir[L[0] < 0 ? "left" : "right"] = true;
  if (Math.abs(L[1]) > 0.6 && Math.abs(L[1]) >= Math.abs(L[0])) dir[L[1] < 0 ? "up" : "down"] = true;
  for (const d of DIRS) {
    p.lap ??= {};
    if (!dir[d]) { p.repeat[d] = 0; p.lap[d] = 0; continue; }
    if (!p.repeat[d]) { p.repeat[d] = now + 340; p.lap[d] = 1; move(d); continue; }
    if (now <= p.repeat[d]) continue;
    // A ring has no end, so holding a direction goes round once and stops there.
    const round = layers.length ? 0 : view === "consoles" ? DECK.length : document.body.dataset.layout === "ring" ? Math.max(1, current.length) : 0;
    if (round && p.lap[d] >= round) { if (p.lap[d] === round) { p.lap[d]++; p.stuck = now; } continue; }
    p.repeat[d] = now + 75; p.lap[d]++; move(d);
  }
  if (Math.abs(R[1]) > 0.1) scrollPane(R[1] * Math.abs(R[1]) * (now - (p.scrolled || now)) * 1.6);
  p.scrolled = now;

  // Held for much longer than anybody would: say what is going on, once.
  if (p.stuck && now - p.stuck > 5000) { const d = DIRS.find((x) => dir[x]); if (d && p.lap[d]) toast(`Your controller says ${d} is being held. If you are not holding it, turn the controller off and on.`, true); p.stuck = 0; }
  const hit = (k) => held[k] && !p.held[k], top = layers.at(-1);
  if (top && top.pad && top.pad(hit)) return; // the on-screen keyboard uses extra buttons
  if (hit("cross")) press();
  else if (hit("circle")) back();
  else for (const [b, a] of top ? [["l1", "prev"], ["r1", "next"]] : [["triangle", "game"], ["square", "add"], ["start", "settings"], ["select", "more"], ["r3", "find"], ["l2", "prev"], ["r2", "next"], ["l1", "prevc"], ["r1", "nextc"]]) if (hit(b)) menuDo(a);
}
// The same for a controller's buttons and for keys.
function menuDo(a) {
  const by = a.startsWith("next") ? 1 : -1; if (layers.length) { if (a === "prev" || a === "next") turnPage(by); return; } if (mode !== "browse") return;
  const it = view === "home" && here();
  if (a === "game") { if (it && it.game) openGameMenu(it.game); }
  else if (a === "add") openAdd();
  else if (a === "settings") openSettings();
  else if (a === "more") moreButtons();
  else if (a === "find") openFind();
  else if (a === "prev" || a === "next") { if (view === "home") { const i = CATS.findIndex(([x]) => x === cat) + by; setCat(CATS[(i + CATS.length) % CATS.length][0]); } }
  else if (view === "consoles") { // to the next maker's consoles
    const maker = (i) => (DECK[i] === "made" ? MADE : CONSOLES[DECK[i]] || {}).maker, n = DECK.length, turn_ = (i) => (i + by + n) % n;
    let i = deckAt; while (maker(i) === maker(deckAt)) i = turn_(i);
    if (by < 0) while (maker(turn_(i)) === maker(i)) i = turn_(i);
    deckTo(i);
  } else if (view === "home") openConsole(DECK[(DECK.indexOf(tab) + by + DECK.length) % DECK.length]);
}

function scrollPane(by) {
  const scope = layers.length ? layers.at(-1).el : $("#browse");
  const open = [...scope.querySelectorAll("section, .items, .info, .held .newsbox")].filter((e) => (!e.classList.contains("items") || document.body.dataset.layout === "grid") && e.scrollHeight > e.clientHeight + 2);
  const el = open.find((e) => e.contains(document.activeElement)) || open[0];
  if (el) el.scrollTop += by;
}
function turnPage(by) {
  const aside = $("aside", layers.at(-1).el);
  if (!aside) return;
  const b = [...aside.querySelectorAll("button[aria-pressed]")];
  if (b.length) { const n = b[(b.findIndex((x) => x.getAttribute("aria-pressed") === "true") + by + b.length) % b.length], key = n.dataset.key; n.click(); const f = document.querySelector(`[data-key="${CSS.escape(key)}"]`); if (f) { f.focus(); scrollTo(f); } }
}

function press() {
  const el = document.activeElement;
  if (!el || el === document.body || (layers.length && !layers.at(-1).el.contains(el))) return layers.length ? focusFirst() : focusGame();
  if (el.tagName === "SELECT") openList(el);
  else if (el.tagName === "INPUT" && el.type === "text" || el.type === "password" || el.type === "email") openKeyboard(el);
  else if (el.type === "range") { holdSlide(sliding === el ? null : el); chime("move"); }
  else { if (layers.length) chime("move"); el.click(); }
}
function focusFirst() {
  const el = layers.at(-1).el, f = $("[data-first]", el) || [...el.querySelectorAll(FOCUS)].find(canFocus);
  if (f) f.focus();
}
// A window that only asks for one thing, on the way to somewhere else.
const openStep = (build, onClose) => { const l = openLayer(build, onClose); l.step = true; return l; };
// Back closes what is open, the first time. In a game that means all of it:
// one press goes from anywhere in the menu straight back to the game. Only
// something that asks for a choice or a text closes by itself.
let hushed = false;
function back() {
  if (sliding) { const on = sliding.isConnected && sliding === document.activeElement; holdSlide(null); if (on) return chime("back"); }
  if (!layers.length) {
    if (view === "home" && !S.running) { view = "consoles"; chime("back"); render(); focusGame(); }
    return;
  }
  const top = layers.at(-1);
  if (top.locked) return;
  if (mode === "browse" || top.step) return top.close();
  for (let i = 0; i < 20 && layers.length && !layers.at(-1).locked; i++) { layers.at(-1).close(); hushed = true; }
  hushed = false;
}

function slide(el, by) {
  if (by > 0) el.stepUp(Math.max(1, Math.round((el.max - el.min) / el.step / 40))); else el.stepDown(Math.max(1, Math.round((el.max - el.min) / el.step / 40)));
  el.dispatchEvent(new Event("input", { bubbles: true }));
  clearTimeout(el.wait);
  el.wait = setTimeout(() => el.dispatchEvent(new Event("change", { bubbles: true })), 250);
}

// Walking past a slider never changes it. It is chosen first, then left and right move it, until it is chosen again or left.
let sliding = null, slideTold = false;
function holdSlide(el) { sliding = el; if (el) document.body.dataset.sliding = "1"; else delete document.body.dataset.sliding; }
function move(d) {
  if (!layers.length) return homeMove(d);
  const scope = layers.at(-1).el, cur = document.activeElement;
  if (!scope.contains(cur) || cur === document.body) return focusFirst();
  const side = d === "left" || d === "right", sign = d === "right" || d === "down" ? 1 : -1;
  if (sliding) { if (side && sliding === cur) return slide(cur, sign); holdSlide(null); }
  // The eye sits inside its password box.
  const eye = side && cur.parentElement.classList.contains("peek") && cur.parentElement.querySelector(d === "right" ? "button" : "input");
  if (eye && eye !== cur) { chime("move"); return eye.focus(); }
  const pane = cur.closest("aside, section") || scope;
  const all = [...pane.querySelectorAll(FOCUS)].filter(canFocus);
  const a = turn.box(cur);
  let best = null, cost = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const b = turn.box(e);
    if (side) {
      const ahead = sign > 0 ? b.left - a.right : a.left - b.right, mid = Math.abs((b.top + b.bottom - a.top - a.bottom) / 2);
      if (ahead < -4 || b.bottom <= a.top + 2 || b.top >= a.bottom - 2) continue; // only things on the same row
      if (ahead + mid < cost) { cost = ahead + mid; best = e; }
    } else {
      const ahead = sign > 0 ? b.top - a.bottom : a.top - b.bottom, off = Math.max(0, b.left - a.right, a.left - b.right), mid = Math.abs((b.left + b.right - a.left - a.right) / 2);
      if (ahead < -4) continue;
      if (ahead + off * 0.1 + mid * 0.05 < cost) { cost = ahead + off * 0.1 + mid * 0.05; best = e; }
    }
  }
  if (!best && side) {
    // Step between the list of pages and the page itself.
    if (d === "left" && pane.tagName === "SECTION") best = $("aside [aria-pressed=true]", scope) || $("aside button", scope);
    if (d === "right" && pane.tagName === "ASIDE") {
      if (cur.getAttribute("aria-pressed") === "false") { const key = cur.dataset.key; cur.click(); if (layers.at(-1).el !== scope) return; const c = scope.querySelector(`[data-key="${CSS.escape(key)}"]`); if (c) c.focus(); }
      best = [...$("section", scope).querySelectorAll(FOCUS)].find(canFocus);
    }
  }
  // Nothing straight ahead: take the next one in reading order, so nothing is out of reach.
  if (!best && !side) best = all[all.indexOf(cur) + sign];
  if (best) { if (best.type === "range" && !slideTold) { slideTold = true; toast(`Press ${label("cross")} to change a slider, then left and right`); } chime("move"); best.focus({ preventScroll: true }); scrollTo(best.closest(".field, li") || best); if (best === all[0]) pane.scrollTop = 0; }
  else if (!side) ($(".held .newsbox", scope) || pane).scrollBy({ top: sign * 120 });
}

/* ---------- choosing from a list ---------- */
function openList(sel) {
  const title = sel.closest(".field") ? $("span", sel.closest(".field")).firstChild.textContent : "Choose one";
  const opts = [...sel.options], at = sel.selectedIndex;
  openStep((layer) => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, title),
    h("div", { class: "menu" }, opts.map((o, i) => h("button", { class: i === at ? "main" : "", "data-first": i === at, "data-key": "li-" + i, onclick: () => {
      layer.close();
      const live = document.querySelector(`[data-key="${CSS.escape(sel.dataset.key)}"]`) || sel;
      live.selectedIndex = i; live.dispatchEvent(new Event("change", { bubbles: true }));
    } }, o.textContent))))));
}

/* ---------- colors ---------- */
const SWATCHES = ["#ffffff", "#c9cbd8", "#8587a8", "#4b4e66", "#272934", "#0e0f14", "#ff5d5d", "#ea6a70", "#c43d5c", "#e8743b", "#ffb27a", "#e6b455", "#ffe27a", "#9ccc52", "#45c19c", "#17805f", "#2fa8a0", "#a8f0e6", "#5fc4dc", "#7ea2ee", "#3d62d6", "#26336f", "#b79af0", "#7d4be0", "#c04ad6", "#f08bff", "#d58fc0", "#8a3a6b"];
function colorField(key, value, onlive, onset) {
  return h("button", { class: "swatch", "data-key": key, style: `background:${value}`, "aria-label": "Choose a color, now " + value, onclick: () => {
    const before = value;
    openStep((layer) => {
      const own = h("input", { type: "color", value, "data-key": "own", tabindex: "-1", "aria-label": "Any color", oninput: (e) => onlive(e.target.value), onchange: (e) => { layer.close(); onset(e.target.value); } });
      const code = h("input", { type: "text", "data-key": "hex", value, "aria-label": "Color code", spellcheck: "false", onchange: (e) => { const typed = e.target.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(typed)) { const v = "#" + typed.replace("#", ""); layer.close(); onset(v); } else toast("A color code looks like #45c19c", true); } });
      return h("div", { class: "panel small" }, h("section", {}, h("h3", {}, "Choose a color"),
        h("div", { class: "swatches" }, SWATCHES.map((c, i) => h("button", { class: "swatch", "data-key": "sw-" + i, "data-first": c === before || (!SWATCHES.includes(before) && !i), style: `background:${c}`, "aria-label": c, onfocus: () => onlive(c), onclick: () => { layer.close(); onset(c); } }))),
        field("Color code", null, code), field("Any other color", "Opens the mouse color picker", own),
        h("div", { class: "row", style: "margin-top:14px" }, h("button", { "data-key": "sw-back", onclick: () => layer.close() }, "Cancel"))));
    }, () => onlive(before));
  } });
}

/* ---------- typing ---------- */
const LAYOUT = {
  abc: ["1234567890", "qwertyuiop", "asdfghjkl@", "zxcvbnm._-"],
  sym: ["1234567890", "!@#$%^&*()", "-_=+[]{}/\\", "'\":;,.?~<>"],
};
function openKeyboard(target) {
  const key = target.dataset.key, secret = !!target.dataset.secret;
  let text = target.value, caps = target.dataset.upper ? "lock" : false, sym = false, show = bared.has(key);
  const out = h("output", { class: "typed" });
  const draw = () => { out.textContent = (secret && !show ? "\u2022".repeat([...text].length) : text) + "\u2502"; out.scrollLeft = out.scrollWidth; };
  const type = (c) => { text += target.dataset.upper ? c.toUpperCase() : c; if (caps === "once") { caps = false; layer.render(); } draw(); };
  const erase = () => { text = [...text].slice(0, -1).join(""); draw(); };
  const done = () => {
    layer.close();
    const el = document.querySelector(`[data-key="${CSS.escape(key)}"]`) || target;
    el.value = text; el.focus();
    el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const layer = openStep(() => {
    const rows = LAYOUT[sym ? "sym" : "abc"];
    const b = (label_, k, fn, cls) => h("button", { class: cls || "", "data-key": "kb-" + k, onclick: fn }, label_);
    draw();
    return h("div", { class: "panel small keys" }, h("section", {},
      h("p", { class: "note" }, target.getAttribute("aria-label") || target.placeholder || "Type here"), out,
      rows.map((r, y) => h("div", { class: "keyrow" }, [...r].map((c, x) => { const v = caps && !sym ? c.toUpperCase() : c; const k = b(v, y + "-" + x, () => type(v)); if (y === 1 && !x) k.dataset.first = ""; return k; }))),
      h("div", { class: "keyrow" }, b(caps ? "abc" : "ABC", "caps", () => { caps = caps ? false : "lock"; layer.render(); }, "wide2"), b(sym ? "Letters" : "#+=", "sym", () => { sym = !sym; layer.render(); }, "wide2"),
        b("Space", "space", () => type(" "), "wide3"), b(".com", "com", () => type(".com"), "wide2"), b("Erase", "del", erase, "wide2")),
      h("div", { class: "row", style: "margin-top:14px" }, b("Done", "ok", done, "main"), secret && b(show ? "Hide" : "Show", "show", () => { show = !show; layer.render(); }), b("Cancel", "no", () => layer.close()))));
  });
  layer.hints = [[label("cross"), "Type"], [label("square"), "Erase"], [label("triangle"), "Space"], [label("l1"), "Capital"], [label("start"), "Done"], [label("circle"), "Cancel"]];
  layer.pad = (hit) => {
    if (hit("square")) erase(); else if (hit("triangle")) type(" "); else if (hit("start")) done();
    else if (hit("l1") || hit("r1")) { caps = caps ? false : "once"; layer.render(); } else return false;
    return true;
  };
  layer.keyboard = (e) => { // a real keyboard works here too
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key === "Enter") done(); else if (e.key === "Backspace") erase(); else if (e.key.length === 1) type(e.key); else return false;
    return true;
  };
  renderHint();
}
