"use strict";
/* Looks: wallpaper, colors and moving effects for the main screen and for
   each console. A console follows the main screen until it gets its own. */

const LOOK = {
  own: false,        // consoles only: use these settings instead of the main screen's
  skin: "auto",      // the menu's layout and style
  scene: "auto", sceneSpeed: 0.4,
  color: "",         // empty means the console's usual color
  color2: "",        // empty means one that goes with it
  tint: 0.5, dim: 0.35, blur: 0, fit: "cover",
  effect: "auto", effectColor: "#ffffff", amount: 0.5, speed: 0.5, size: 0.5,
  frame: "#272934", corners: 14, framed: false, around: true,
};
// Each console's own menu style, background and particles.
const SKINS = {
  deck: ["Joydrome", "nebula", "web"], ps1: ["Memory card", "blocks", "none"], ps2: ["Glass", "towers", "dust", "#23b9ff"], ps3: ["Silk", "silk", "dust"],
  psp: ["Pocket", "swell", "none"], nds: ["Two screens", "paper", "none"], n3ds: ["Raised screens", "hexes", "bubbles", "#e0454f"], vita: ["Bubbles", "water", "bubbles", "#4f8dfd"], xbox: ["Reactor", "core", "embers"], x360: ["Blades", "sweep", "none"],
  nes: ["Cartridge shelf", "blocks", "none", "#5a5f6b"], snes: ["Four colors", "swell", "bubbles", "#5a45c9"], gb: ["Green screen", "none", "none"], gbc: ["See-through", "hexes", "dust", "#3fd0c0"], gba: ["Wide pocket", "aurora", "none", "#b06bff"],
  sms: ["Red grid", "none", "none"], gen: ["High definition", "tunnel", "none", "#d8362a"], atari: ["Wood grain", "sunset", "stars", "#d8432a"],
};
const SKIN_LAYOUT = { deck: "cross", ps1: "grid", ps2: "ring", ps3: "cross", psp: "cross", nds: "grid", n3ds: "cross", vita: "cross", xbox: "cross", x360: "cross", nes: "grid", snes: "cross", gb: "grid", gbc: "grid", gba: "cross", sms: "grid", gen: "cross", atari: "grid" };
const SHARED_SKIN = { gg: "sms", a26: "atari", a78: "atari" }; // consoles that borrow a style
const PRESETS = {
  "The console's own": { skin: "auto", scene: "auto", color: "", color2: "", tint: 0.5, effect: "auto", sceneSpeed: 0.4 },
  Ember: { scene: "lava", color: "#ff6a2b", color2: "#ffb02e", tint: 0.45, effect: "embers", effectColor: "#ff9a4d", amount: 0.7, speed: 0.45 },
  Reef: { scene: "water", color: "#1fb5b0", color2: "#3f7bff", tint: 0.55, effect: "bubbles", effectColor: "#b8fff5", amount: 0.55, speed: 0.4 },
  "Night drive": { scene: "sunset", color: "#ff3fa4", color2: "#23d5ff", tint: 0.6, effect: "stars", effectColor: "#ffffff", amount: 0.3, speed: 0.3 },
  Aurora: { scene: "aurora", color: "#38e6a0", color2: "#8a5cff", tint: 0.6, effect: "snow", effectColor: "#e6fff6", amount: 0.4, speed: 0.3 },
  Hyperspace: { scene: "tunnel", color: "#5a7dff", color2: "#ff5df0", tint: 0.45, effect: "warp", effectColor: "#cfe0ff", amount: 0.7, speed: 0.6 },
  Downpour: { scene: "storm", color: "#5577c9", color2: "#9fd0ff", tint: 0.5, effect: "rain", effectColor: "#b9cdf7", amount: 0.8, speed: 0.75 },
  Blossom: { scene: "swell", color: "#ff7fae", color2: "#ffd1e2", tint: 0.55, effect: "petals", effectColor: "#ffd6e6", amount: 0.7, speed: 0.4 },
  Harvest: { scene: "storm", color: "#d9812f", color2: "#7a2f1a", tint: 0.5, effect: "leaves", effectColor: "#ff9d3c", amount: 0.7, speed: 0.4 },
  Mainframe: { scene: "hexes", color: "#1fd66b", color2: "#0a7a5a", tint: 0.4, effect: "code", effectColor: "#6dffa8", amount: 0.7, speed: 0.5 },
  Party: { scene: "hexes", color: "#c04ad6", color2: "#ffb02e", tint: 0.6, effect: "confetti", effectColor: "#ffffff", amount: 0.8, speed: 0.5 },
  Midnight: { scene: "nebula", color: "#6a5cff", color2: "#1fa2ff", tint: 0.5, effect: "fireflies", effectColor: "#ffe9a8", amount: 0.7, speed: 0.4 },
  Plain: { scene: "none", color: "", color2: "", tint: 0.35, effect: "none" },
};

const screenName = (key) => (key === "home" ? "Main screen" : SYS[key]);
const lookOf = (key) => Object.assign({}, LOOK, prefs.looks[key]);
// What a screen really shows, and whose wallpaper it uses.
function effectiveLook(key) {
  const own = key === "home" || lookOf(key).own, whose = own && (S.wallpapers[key] ? key : lookOf(key).homeWall ? "home" : "");
  return Object.assign({}, own ? lookOf(key) : LOOK, { wall: whose && S.wallpapers[whose] ? `/wallpaper/${whose}?v=${S.wallpapers[whose]}` : "" });
}
function colorOf(key) {
  const own = lookOf(key);
  return (own.own && own.color) || (key === "made" ? MADE : CONSOLES[key]).color;
}

function paintWall(el, look) {
  el.style.backgroundImage = look.wall ? `linear-gradient(rgba(8,8,12,${look.dim}), rgba(8,8,12,${look.dim})), url("${look.wall}")` : "none";
  el.style.backgroundSize = look.fit === "tile" ? "auto" : look.fit;
  el.style.backgroundRepeat = look.fit === "tile" ? "repeat" : "no-repeat";
  el.style.filter = look.blur ? `blur(${look.blur}px)` : "";
  el.style.inset = look.blur ? `-${look.blur * 2}px` : "0";
}

const skinOf = (key, look) => (look.skin !== "auto" ? look.skin : ["home", "made", "web"].includes(key) ? "deck" : SHARED_SKIN[key] || key);
// A particle color that shows up on this background.
const pale = (scene) => scene === "sweep" || scene === "paper";
function settle(key, look) { // turns every "auto" into something real
  const skin = skinOf(key, look), base = (key === "made" || key === "web") && look.skin === "auto" ? ["", "aurora", "fireflies", "#3a6eb0"] : SKINS[skin], scene = look.scene === "auto" ? base[1] : look.scene;
  const color = key === "home" ? look.color || "#7d6bff" : lookOf(key).own ? colorOf(key) : look.color || colorOf(key);
  const auto = look.effect === "auto";
  return Object.assign({}, look, { skin, scene, color, color2: look.color2 || (!look.color && base[3]) || "", effect: auto ? base[2] : look.effect, effectColor: auto ? color : look.effectColor, amount: auto ? 0.4 : look.amount, speed: auto ? 0.35 : look.speed });
}
let peek = null; // the console highlighted on the first screen
function applyLook() {
  const root = document.documentElement.style, body = document.body;
  for (const k of ["made", ...ORDER]) root.setProperty("--c-" + k, colorOf(k));
  const inGame = playing && (mode === "play" || mode === "loading"), key = inGame ? playing.game.system : mode === "guest" && visiting ? visiting.system : view === "consoles" || tab === "all" ? "home" : tab;
  const look = settle(key, effectiveLook(key));
  body.dataset.skin = look.skin; body.dataset.layout = SKIN_LAYOUT[look.skin];
  let show = look;
  if (view === "consoles" && !inGame && peek && peek !== "all" && effectiveLook("home").scene === "auto" && !effectiveLook("home").color) show = settle(peek, effectiveLook(peek));
  root.setProperty("--accent", show.color);
  root.setProperty("--accent2", show.color2 || `rgb(${partner(rgb(show.color)).map((x) => Math.round(x * 255)).join(" ")})`);
  root.setProperty("--frame", look.frame); root.setProperty("--corners", look.corners + "px");
  body.classList.toggle("framed", look.framed); body.classList.toggle("has-wall", !!look.wall);
  body.classList.toggle("pale", !look.wall && pale(show.scene));
  paintWall($("#wall"), look);
  mainScene.set(look.wall ? "none" : show.scene, show.color, show.tint, show.sceneSpeed, show.color2);
  mainFx.set(show);
  stageFx.set(inGame && prefs.playFx ? Object.assign({}, look, look.effect === "none" ? { effect: "dust" } : {}) : { effect: "none" });
  stageFx.c.hidden = !(inGame && prefs.playFx);
}

// Sizes the game. With "around the game" on, the wallpaper fills what would
// otherwise be black bars.
function frameGame() {
  const el = $("#frame"), sys = playing && playing.game.system;
  if (!sys) return;
  if (sys === "web") { paintWall($("#stageWall"), { wall: "" }); $("#glow").hidden = true; el.style.width = el.style.height = "100%"; return; } // it draws the whole window by itself
  const look = effectiveLook(sys), on = look.around && look.wall && fitFor(sys) === "shape" && bezelOf(sys) === "none";
  paintWall($("#stageWall"), on ? look : Object.assign({}, look, { wall: "" }));
  const lit = prefs.glow && !on && fitFor(sys) === "shape" && bezelOf(sys) === "none" && PD && PD.native && mode === "play" && PD.tiles.length === 1;
  $("#glow").hidden = !lit; if (PD && PD.native) { PD.glow = lit; PD.layout(); }
  el.style.position = ""; if (glassFrame(el)) return;
  if (!on || mode !== "play") { el.style.width = "100%"; el.style.height = "100%"; return; }
  const a = PD.aspect(), w = Math.min(turn.W(), turn.H() * a);
  el.style.width = Math.round(w) + "px"; el.style.height = Math.round(w / a) + "px";
}
window.addEventListener("resize", () => { if (playing) frameGame(); });

/* ---------- the Look page ---------- */
let editing = "home";
const pastPreview = { el: null, fx: null };

function setLook(key, change) {
  prefs.looks[key] = Object.assign({}, prefs.looks[key], change);
  setPref("looks", prefs.looks);
  if (playing) frameGame();
}
// Slides and color pickers update the preview while they move, and save on release.
function live(key, change) {
  prefs.looks[key] = Object.assign({}, prefs.looks[key], change);
  savePrefs(); applyLook(); paintPreview();
}
const pickWallpaper = () => openBrowser("image", guard(async (path) => {
  const key = editing, f = await imageFrom(path);
  adopt(await api("/api/wallpaper/" + key, f, "PUT"));
  if (key !== "home") prefs.looks[key] = Object.assign({}, prefs.looks[key], { own: true });
  setPref("looks", prefs.looks);
  toast("Wallpaper saved for " + screenName(key));
}));

function paintPreview() {
  const { el, fx, scene } = pastPreview;
  if (!el) return;
  const look = settle(editing, effectiveLook(editing));
  paintWall($(".wall", el), look);
  el.style.setProperty("--accent", look.color);
  el.style.borderColor = look.framed ? look.frame : "transparent"; el.style.borderRadius = (look.framed ? look.corners : 14) + "px";
  el.classList.toggle("pale", !look.wall && pale(look.scene));
  scene.set(look.wall ? "none" : look.scene, look.color, look.tint, look.sceneSpeed, look.color2);
  fx.set(look);
}

function lookPage() {
  const key = editing, l = lookOf(key), home = key === "home", can = home || l.own;
  if (!pastPreview.el) {
    const c = h("canvas", { class: "fx" }), s = h("canvas", { class: "fx" });
    pastPreview.el = h("div", { class: "preview" }, s, h("div", { class: "wall" }), c, h("div", { class: "sample" }));
    pastPreview.fx = new Fx(c); pastPreview.scene = new Scene(s);
  }
  $(".sample", pastPreview.el).replaceChildren(home ? svg(ICON.games) : consoleFace(key), h("strong", {}, screenName(key)));
  setTimeout(paintPreview, 0);
  const range = (k, min, max, step) => h("input", { type: "range", "data-key": "l-" + k, min, max, step, value: l[k], oninput: (e) => live(key, { [k]: +e.target.value }), onchange: (e) => setLook(key, { [k]: +e.target.value }) });
  const color = (k, fallback) => colorField("l-" + k, l[k] || fallback, (v) => live(key, { [k]: v }), (v) => setLook(key, { [k]: v }));
  const pick = (k, opts) => choice("l-" + k, opts, l[k], (v) => setLook(key, { [k]: v }));
  const check = (k) => h("input", { type: "checkbox", "data-key": "l-" + k, checked: l[k], onchange: (e) => setLook(key, { [k]: e.target.checked }) });
  const hasWall = !!S.wallpapers[key], now = settle(key, effectiveLook(key));
  return [
    h("h3", {}, "Look"),
    h("p", { class: "note" }, "Every console has a style of its own. Change any part of it here, for the main screen or for one console."),
    field("Change the look of", null, choice("l-which", [["home", "Main screen"], ["made", MADE.name], ...ORDER.map((t) => [t, SYS[t]])], key, (v) => { editing = v; layers.at(-1).render(); })),
    pastPreview.el,
    !home && field("Change this console's look", "Off means it keeps its usual style", h("input", { type: "checkbox", "data-key": "l-own", checked: l.own, onchange: (e) => setLook(key, { own: e.target.checked }) })),
    !home && key !== "made" && field("Size on the screen", null, fitChoice(key)),
    key !== "made" && field("Art around the game", home ? "On consoles whose picture leaves empty edges" : "Only for this console", bezelChoice(home ? "" : key)),
    can && [
      h("h4", {}, "Themes"),
      h("div", { class: "row themes" }, Object.entries(PRESETS).map(([name, p]) => h("button", { "data-key": "pre-" + name, style: p.color ? `--a:${p.color};--b:${p.color2}` : "", onclick: () => setLook(key, p) }, name))),
      h("h4", {}, "Menu"),
      field("Menu style", "The layout, letters and shapes", pick("skin", [["auto", home ? "Joydrome" : "Its own"], ...Object.entries(SKINS).map(([k, [n]]) => [k, n])])),
      field("Accent color", null, color("color", home ? "#7d6bff" : key === "made" ? MADE.color : CONSOLES[key].color)),
      h("h4", {}, "Background"),
      !hasWall && [field("Living background", null, pick("scene", SCENES)),
        now.scene !== "none" && [field("Second color", null, color("color2", now.color2 || now.color)), field("Brightness", null, range("tint", 0, 1, 0.05)), field("Speed", null, range("sceneSpeed", 0, 1, 0.05))]],
      h("div", { class: "row", style: "margin:12px 0" },
        h("button", { "data-key": "l-wall", onclick: pickWallpaper }, hasWall ? "Change picture" : "Use my own picture instead"),
        hasWall && h("button", { "data-key": "l-nowall", onclick: guard(async () => { adopt(await api("/api/wallpaper/" + key, undefined, "DELETE")); render(); toast("Wallpaper removed"); }) }, "Remove picture")),
      hasWall && [
        field("Fit", null, pick("fit", [["cover", "Fill the screen"], ["contain", "Show all of it"], ["tile", "Repeat"]])),
        field("Darken", "Keeps text easy to read", range("dim", 0, 0.9, 0.05)),
        field("Blur", null, range("blur", 0, 30, 1)),
        field("Show it around the game too", "Replaces the black bars beside the picture", check("around")),
      ],
      h("h4", {}, "Particles"),
      field("Particles", null, pick("effect", [["auto", "The style's own"], ...EFFECTS])),
      !["none", "auto"].includes(l.effect) && [field("Color", null, color("effectColor", "#ffffff")), field("Amount", null, range("amount", 0.1, 1, 0.05)), field("Size", null, range("size", 0, 1.5, 0.05)), field("Speed", null, range("speed", 0, 1, 0.05))],
      h("h4", {}, "Frame"),
      field("Frame around the menu", null, check("framed")),
      l.framed && [field("Frame color", null, color("frame", LOOK.frame)), field("Corner roundness", null, range("corners", 0, 40, 1))],
      h("div", { class: "row", style: "margin-top:20px" },
        h("button", { "data-key": "l-reset", onclick: () => { prefs.looks[key] = home ? {} : { own: true }; setPref("looks", prefs.looks); toast(screenName(key) + " is back to normal"); } }, "Reset this look"),
        home && h("button", { "data-key": "l-all", onclick: () => { for (const t of ORDER) prefs.looks[t] = Object.assign({}, prefs.looks.home, { own: true, skin: "auto", homeWall: true }); setPref("looks", prefs.looks); toast("Every console now uses this look"); } }, "Use on every console")),
    ],
    h("h4", {}, "Everywhere"),
    field("When you pick something", null, prefChoice("reactive", REACTIONS)),
    field("Menu sounds", null, slider("uiSound", 0, 1, 0.05)),
    field("Opening animation", "Plays when you open a console", prefCheck("intro")),
    field("Glow around the game", "Lights the edges with the game's own colors", prefCheck("glow")),
    field("Particles around the game", "Drawn in the empty edges, never over the picture", prefCheck("playFx")),
    field("Background quality", "Lower it if menus feel slow", prefChoice("detail", [["auto", "Automatic"], ["high", "High"], ["low", "Low"]])),
  ].flat(3);
}
