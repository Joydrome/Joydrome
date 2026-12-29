"use strict";
/* Finding things on this computer from inside Joydrome, following long tasks,
   the app icon, and the smoothness page. */

const jobCard = { el: null };
// Follows whatever the background program is busy with, in one message card.
async function followJob(finished) {
  if (jobCard.el) return jobCard.done.then(() => finished({})); // already being followed
  let over; jobCard.done = new Promise((r) => { over = r; });
  const card = jobCard.el = h("div", { class: "toast" });
  $("#toasts").append(card);
  let j;
  for (;;) {
    try { j = await api("/api/job"); } catch (e) { j = { error: e.message }; }
    if (!j.busy) break;
    card.textContent = j.name + (j.total ? ` ${Math.min(100, Math.round(j.done / j.total * 100))}%` : "");
    await new Promise((r) => setTimeout(r, 250));
  }
  card.remove(); jobCard.el = null; over();
  if (j.error) toast(j.error, true);
  await finished(j);
}
const addPaths = guard(async (paths) => {
  const before = new Set(S.games.map((g) => g.id));
  adding = true;
  try {
    await api("/api/add", { paths });
    await followJob(async () => {
      adopt(await api("/api/state"));
      const fresh = S.games.filter((g) => !before.has(g.id));
      if (fresh.length) announce(fresh);
      if (mode === "browse") showNew(fresh);
      checkWins();
      return fresh;
    });
  } finally { adding = false; }
});
const installEngine = guard(async (name) => {
  await api("/api/install/" + name, {});
  await followJob(async (j) => {
    adopt(await api("/api/state")); render();
    if (!j.error) toast(`${ENGINE[name]} is installed`);
  });
});
async function imageFrom(path) {
  const r = await fetch("/api/image?path=" + encodeURIComponent(path));
  if (!r.ok) throw new Error((await r.json()).error);
  return r.blob();
}

/* ---------- the file browser ---------- */
const lastDir = {};
const TITLES = { game: "Add games", image: "Choose a picture", folder: "Choose a folder", program: "Choose the program", console: "Choose the console file" };
// In a browser there are no folders to walk through: the device's own file picker does it.
async function addPicked(got) {
  if (!got) return; const cue = got.paths.some((p) => /\.cue$/i.test(p)), paths = cue ? got.paths.filter((p) => !/\.(bin|img)$/i.test(p)) : got.paths; // a cue brings its tracks
  try { await addPaths(paths); } finally { JOY.gone(got.dir); }
}
async function pickHere(kind, onpick) {
  const got = await JOY.pick(kind); if (!got) return;
  if (kind === "game") return addPicked(got); try { await onpick(got.paths[0]); } finally { setTimeout(() => JOY.gone(got.dir), 60000); }
}
function openBrowser(kind, onpick, startAt) {
  if (WEB) { pickHere(kind, onpick); return; }
  let at = null;
  const go = guard(async (path, focus) => {
    at = await api(`/api/browse?kind=${kind}&path=${encodeURIComponent(path || "")}`);
    lastDir[kind] = at.path;
    layer.render();
    $("section", layer.el).scrollTop = 0;
    const el = (focus && [...layer.el.querySelectorAll("[data-path]")].find((e) => e.dataset.path === focus)) || $(".files button", layer.el) || $("aside button", layer.el);
    if (el) { el.focus({ preventScroll: true }); scrollTo(el); }
  });
  const layer = openStep((l) => {
    if (!at) return h("div", { class: "panel" }, h("aside", {}, h("h2", {}, TITLES[kind])), h("section", {}, h("p", { class: "note" }, "Opening")));
    const found = at.entries.filter((e) => e.system && !e.have && !e.dir);
    const row = (e, i) => {
      const what = e.dir ? (e.system ? `${SHORT[e.system]} game folder` : "Folder") : [e.have ? "Already added" : e.system ? SHORT[e.system] + " game" : /\.(zip)$/i.test(e.name) ? "Zip file" : kind === "game" ? "Console not known yet" : "", size(e.size)].filter(Boolean).join(", ");
      const run = () => {
        if (e.dir && e.system) return useFolder(e.path);
        if (e.dir) return go(e.path);
        if (kind === "game") return e.have ? toast("That game is already in Joydrome") : addPaths([e.path]).then(() => go(at.path, e.path));
        l.close(); onpick(e.path);
      };
      return h("button", { "data-key": "e-" + i, "data-path": e.path, "data-sys": e.system || undefined, class: e.have ? "have" : "", onclick: run },
        h("span", { class: "thumb" }, kind === "image" && !e.dir ? h("img", { loading: "lazy", alt: "", src: "/api/image?path=" + encodeURIComponent(e.path) }) : e.system ? consoleFace(e.system) : svg(e.dir ? FOLDER : FILE)),
        h("span", {}, h("strong", {}, e.title || e.name), h("small", {}, (e.title ? e.name + ", " : "") + what)));
    };
    return h("div", { class: "panel" },
      h("aside", {}, h("h2", {}, TITLES[kind]), h("h5", {}, "Places"),
        at.places.map((p, i) => h("button", { "data-key": "pl-" + i, "aria-pressed": String(p.path === at.path), onclick: () => go(p.path) }, p.name)),
        h("button", { class: "end", "data-key": "br-done", onclick: () => l.close() }, kind === "game" ? "Done" : "Cancel")),
      h("section", {},
        h("p", { class: "where" }, at.path),
        h("div", { class: "row", style: "margin-bottom:12px" },
          at.parent && h("button", { "data-key": "br-up", onclick: () => go(at.parent, at.path) }, "Up one folder"),
          kind === "folder" && h("button", { class: "main", "data-key": "br-use", onclick: () => { l.close(); onpick(at.path); } }, "Use this folder"),
          kind === "game" && found.length > 1 && h("button", { class: "main", "data-key": "br-all", onclick: () => addPaths(found.map((e) => e.path)).then(() => go(at.path)) }, `Add all ${found.length} games`),
          kind === "game" && found.length > 1 && h("button", { "data-key": "br-here", onclick: () => useFolder(at.path) }, "Use them where they are")),
        at.entries.length ? h("div", { class: "files" + (kind === "image" ? " pictures" : "") }, at.entries.map(row))
          : h("p", { class: "note" }, kind === "game" ? "No games or folders here." : "Nothing to choose here.")));
  });
  const useFolder = guard(async (path) => {
    const had = new Set(S.games.map((g) => g.id));
    adopt(await api("/api/folders", { add: path })); layer.close(); showNew(S.games.filter((g) => !had.has(g.id)));
    toast(`${S.games.length} games in the library. That folder is now watched for new ones.`); checkWins();
  });
  go(startAt || lastDir[kind]);
}
const FOLDER = '<path d="M5 12h14l4 5h20v22H5z"/>', FILE = '<path d="M12 5h16l9 9v29H12zM28 5v9h9"/>';

/* ---------- app icon ---------- */
const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];
let draft = { img: null, shape: "rounded", zoom: 1, x: 0, y: 0, back: "#1d1e26", ring: 0, ringColor: "#eceaf2" };
function paintIcon(size_) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), n = size_, d = draft;
  c.width = c.height = n;
  const r = d.shape === "circle" ? n / 2 : d.shape === "rounded" ? n * 0.22 : 0;
  g.beginPath(); g.roundRect(0, 0, n, n, r); g.clip();
  g.fillStyle = d.back; g.fillRect(0, 0, n, n);
  if (d.img) {
    const k = Math.max(n / d.img.width, n / d.img.height) * d.zoom, w = d.img.width * k, hh = d.img.height * k;
    g.imageSmoothingQuality = "high";
    g.drawImage(d.img, (n - w) / 2 + d.x * n / 2, (n - hh) / 2 + d.y * n / 2, w, hh);
  }
  if (d.ring) { const w = d.ring * n; g.lineWidth = w * 2; g.strokeStyle = d.ringColor; g.beginPath(); g.roundRect(0, 0, n, n, r); g.stroke(); }
  return c;
}
const toPng = (c) => new Promise((ok) => c.toBlob((b) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(b); }, "image/png"));
const refreshLogo = () => { const u = "/appicon?v=" + Date.now(); $("#logo").src = u; $("link[rel=icon]").href = u; };

function iconPage() {
  const view_ = h("div", { class: "iconview" }), show = () => view_.replaceChildren(...(draft.img ? [256, 64, 32].map((n) => { const c = paintIcon(n); c.style.width = (n === 256 ? 160 : n) + "px"; return c; }) : [h("img", { src: $("#logo").src, alt: "Current icon", width: 160 })]));
  show();
  const range = (k, min, max, step) => h("input", { type: "range", min, max, step, value: draft[k], "data-key": "i-" + k, oninput: (e) => { draft[k] = +e.target.value; show(); } });
  const color = (k) => colorField("i-" + k, draft[k], (v) => { draft[k] = v; show(); }, (v) => { draft[k] = v; render(); });
  const save = guard(async () => {
    const sizes = {};
    for (const n of ICON_SIZES) sizes[n] = await toPng(paintIcon(n));
    await api("/api/icon", { sizes }, "PUT"); refreshLogo();
    toast("Your new icon is on the desktop");
  });
  return [h("h3", {}, "App icon"),
    h("p", { class: "note" }, "Used for the desktop shortcut, the window and the corner of this screen."),
    view_,
    h("div", { class: "row" }, h("button", { class: draft.img ? "" : "main", "data-key": "i-pick", onclick: () => openBrowser("image", guard(async (path) => { draft.img = await createImageBitmap(await imageFrom(path)); Object.assign(draft, { zoom: 1, x: 0, y: 0 }); render(); })) }, draft.img ? "Use a different picture" : "Choose a picture"),
      draft.img && h("button", { class: "main", "data-key": "i-save", onclick: save }, "Save icon")),
    draft.img && [
      field("Shape", null, choice("i-shape", [["rounded", "Rounded"], ["circle", "Circle"], ["square", "Square"]], draft.shape, (v) => { draft.shape = v; render(); })),
      field("Zoom", null, range("zoom", 0.4, 4, 0.05)), field("Move sideways", null, range("x", -1, 1, 0.02)), field("Move up and down", null, range("y", -1, 1, 0.02)),
      field("Border", null, range("ring", 0, 0.12, 0.005)), field("Border color", null, color("ringColor")), field("Background", "Shows around small or see-through pictures", color("back")),
    ],
    h("h4", {}, "Desktop shortcut"),
    h("div", { class: "row" }, h("button", { "data-key": "i-short", onclick: guard(async () => { await api("/api/shortcut", {}); toast("Joydrome is on your desktop"); }) }, "Put Joydrome on the desktop"),
      h("button", { "data-key": "i-reset", onclick: guard(async () => { await api("/api/icon", {}, "DELETE"); draft.img = null; refreshLogo(); render(); toast("The original icon is back"); }) }, "Use the original icon"))].flat();
}

/* ---------- smoothness ---------- */
let lastStats = null;
const isSoftware = (card) => /swiftshader|basic render|llvmpipe|software/i.test(card || "");
function gameIsSlow(still) {
  if (!playing) return;
  const g = playing.game, opt = CONSOLES[g.system].option;
  if (!still) return toast("This game is heavy, so Joydrome is easing the picture to keep it at full speed");
  if (playing.told) return;
  playing.told = true;
  if (playing.split && playing.split.split === "own") return toast(`Running ${playing.split.players} games at once is a lot for this computer. Fewer screens will be smoother.`, true);
  toast(opt ? `${g.title} is too heavy for this window. ${ENGINE[opt]} can run it at full speed: open the menu, then Settings > Smoothness.` : "This game is running slower than it should. Open the menu, then Settings > Smoothness for help.", true);
}
function smoothPage() {
  const st = mode === "play" && PD ? (lastStats = Object.assign({ title: playing.game.title, system: playing.game.system }, PD.stats())) : lastStats;
  const pct = (n) => Math.round(n * 100) + "%";
  const engineRow = (sys) => {
    const opt = CONSOLES[sys].option, on = prefs[sys + "Engine"] === opt;
    return h("li", {}, h("span", {}, h("strong", {}, `${SHORT[sys]} in ${ENGINE[opt]}`), h("small", {}, on ? (S.engines[opt] ? "In use" : "Chosen, but not installed yet") : "In its own window. Friends and split screen need Joydrome's engine.")),
      h("div", { class: "row" }, !S.engines[opt] && S.canInstall && h("button", { "data-key": "sm-i-" + sys, onclick: () => installEngine(opt) }, "Install"),
        h("button", { class: on ? "" : "main", "data-key": "sm-" + sys, onclick: () => { setPref(sys + "Engine", on ? "builtin" : opt); toast(on ? `${SHORT[sys]} games run in this window again` : `${SHORT[sys]} games now open in ${ENGINE[opt]}`); } }, on ? "Use this window" : "Use it")));
  };
  return [h("h3", {}, "Smoothness"),
    st ? h("div", {}, h("p", { class: "note" }, `Last measured in ${st.title}.`),
      h("ul", { class: "people" },
        h("li", {}, h("span", {}, h("strong", {}, "Game speed"), h("small", {}, `${pct(st.average)} on average, ${pct(st.low)} at its slowest`)), h("strong", {}, st.average > 0.97 ? "Full speed" : st.average > 0.9 ? "Slightly slow" : "Too slow")),
        h("li", {}, h("span", {}, h("strong", {}, "Monitor"), h("small", {}, "Frames are lined up with your monitor")), h("strong", {}, st.hz + " Hz")),
        st.native && h("li", {}, h("span", {}, h("strong", {}, "Engine"), h("small", {}, st.native)), h("strong", {}, `${st.work.toFixed(1)} ms a frame`)),
        h("li", {}, h("span", {}, h("strong", {}, "Graphics"), h("small", {}, st.card)), h("strong", {}, isSoftware(st.card) ? "Problem" : "Good"))))
      : h("p", { class: "note" }, "Play a PS1, PSP or DS game for a minute, then come back here to see how it ran."),
    st && isSoftware(st.card) && h("p", { class: "note" }, "Your graphics card is not being used, which makes every game choppy. Install the newest driver from NVIDIA, AMD or Intel, restart the computer and open Joydrome again."),
    field("Ease heavy games by themselves", "Skips drawing some frames when a game falls behind, so speed and sound stay right", prefCheck("autoEase")),
    h("h4", {}, "Engines"),
    h("p", { class: "note" }, (S.native || []).length ? "PS1, PS2, PSP, Nintendo, Sega and Atari games run on real emulator engines built into Joydrome, the same ones RetroArch uses, straight on your processor and graphics card. You can still use a separate program if a game runs better there." : "Joydrome's engine folder is missing, so games use the slower built-in player. Extract the whole Joydrome zip again to bring it back."),
    h("ul", { class: "people" }, engineRow("psp"), engineRow("nds")),
    h("h4", {}, "If games still stutter"),
    h("ul", { class: "steps" }, h("li", {}, "On a laptop, plug in the charger. Windows slows the computer down on battery."), h("li", {}, "Use a cable instead of Bluetooth if button presses feel late."), h("li", {}, "Close other games, videos and browser windows."),
      h("li", {}, "PS2, PS3 and Xbox games need much more power than the older consoles. A graphics card with Vulkan makes the biggest difference."))];
}
