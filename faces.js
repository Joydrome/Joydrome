"use strict";
/* Profile pictures. Friends get yours straight from your computer. If you let
   people find you, a small card with your name and picture is also kept with
   the usernames, so someone looking you up can see it is really you. */

let faces = {};                 // key -> picture, saved as data/faces.json
const cards = new Map();        // key -> what someone's public card says, as last looked up
const PIC_MAX = 13000;          // characters; it has to fit in one message
const goodPic = (p) => (typeof p === "string" && p.length <= PIC_MAX * 1.2 && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : "");
const saveFaces = guard(() => api("/api/doc/faces", faces, "PUT"));
async function startFaces() { try { faces = await api("/api/doc/faces"); } catch { faces = {}; } }
const picOf = (code) => (A && code === A.pk ? N.pic || "" : faces[code] || (cards.get(code) || {}).pic || "");
// A round picture, or the first letter of the name.
function face(code, name, on, cls) {
  const p = goodPic(picOf(code));
  return h("span", { class: "face" + (on ? " on" : "") + (p ? " pic" : "") + (cls ? " " + cls : "") }, p ? h("img", { src: p, alt: "" }) : [...(name || "?")][0].toUpperCase());
}
async function shrinkPic(blob) {
  const img = await createImageBitmap(blob), side = Math.min(img.width, img.height), c = document.createElement("canvas"); if (!side) throw new Error("That picture cannot be used");
  for (const [size_, q] of [[176, 0.86], [160, 0.8], [144, 0.74], [128, 0.68], [96, 0.6]]) {
    c.width = c.height = size_; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.fillStyle = "#15161c"; g.fillRect(0, 0, size_, size_);
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2.6, side, side, 0, 0, size_, size_); // a little higher than the middle, where faces are
    const url = c.toDataURL("image/jpeg", q); if (url.length <= PIC_MAX) return url;
  }
  throw new Error("That picture cannot be made small enough");
}
async function setPic(url) { N.pic = url; await saveNets(); sharePic(); renderMe(); render(); if (A && N.find) publishCard().catch(() => {}); }
const pickPic = () => openBrowser("image", guard(async (path) => { await setPic(await shrinkPic(await imageFrom(path))); toast("Your friends see your new picture now"); }));
function sharePic(code) { for (const c of code ? [code] : friends().filter((f) => f.status === "friend" && f.live).map((f) => f.code)) tell(c, { t: "face", pic: N.pic || "" }); }
MORE.face = (code, m) => { const p = goodPic(m.pic); if ((faces[code] || "") === p) return; if (p) faces[code] = p; else delete faces[code]; saveFaces(); if (mode === "browse") render(); else for (const l of layers) l.render(); };

/* ---------- the public card ---------- */
const idTag = (kind, name) => `joydrome:${kind}:${simple_(name).replace(/ /g, "")}`;
async function publishCard() {
  if (!A) return;
  await reachable();
  const on = !!N.find, tags = [["d", "joydrome:card"], ["t", "playdeck"]];
  if (on) for (const [k, v] of [["psn", N.psn], ["xbl", N.xbl]]) if (v && simple_(v)) tags.push(["i", idTag(k, v)]);
  await post(signed(Keys.unhex(A.sk), KIND, tags, on ? JSON.stringify({ name: A.name, pic: N.pic || "", psn: N.psn || "", xbl: N.xbl || "", level: myLevel().level }) : "{}", nowS()));
}
function readCard(e) { try { const c = JSON.parse(e.content); if (!c.name || nameProblem(c.name)) return null; return { pk: e.pubkey, name: c.name, pic: goodPic(c.pic), psn: clean(c.psn).slice(0, 40), xbl: clean(c.xbl).slice(0, 40), level: Math.max(1, +c.level || 1) }; } catch { return null; } }
async function cardOf(pk) { const e = (await look({ kinds: [KIND], authors: [pk], "#d": ["joydrome:card"] }))[0], c = e && readCard(e); if (c) cards.set(pk, c); return c; }
// Everyone whose Joydrome, PlayStation or Xbox name this is. Only the Joydrome name is proved to belong to them.
async function searchPeople(text) {
  text = text.trim(); const out = new Map();
  const names = nameProblem(text) ? Promise.resolve([]) : claimsOf(text), key = simple_(text).replace(/ /g, "");
  const [own, others] = await Promise.all([names, key ? look({ kinds: [KIND], "#i": [idTag("psn", text), idTag("xbl", text)] }) : []]);
  if (own[0]) { const c = await cardOf(own[0].pk).catch(() => null); out.set(own[0].pk, Object.assign({ level: 0, pic: "", psn: "", xbl: "" }, c, { pk: own[0].pk, name: own[0].name, exact: own[0].name.toLowerCase() === text.toLowerCase() })); }
  const newest_ = new Set();
  for (const e of others) { if (newest_.has(e.pubkey) || out.has(e.pubkey)) continue; newest_.add(e.pubkey); const c = readCard(e); if (!c || out.size > 11) continue; const claim = (await claimsOf(c.name)).find((x) => x.pk === c.pk); if (claim) { cards.set(c.pk, c); out.set(c.pk, c); } }
  return [...out.values()].filter((p) => !A || p.pk !== A.pk);
}
function pictureRows() {
  const pic = goodPic(N.pic);
  return [h("h4", {}, "Your picture"), h("div", { class: "mypic" }, face(A.pk, A.name, true, "big"), h("div", {}, h("p", { class: "note" }, "Friends see it next to your name, in parties and in messages."), h("div", { class: "row" },
    h("button", { class: pic ? "" : "main", "data-key": "pf-pick", onclick: pickPic }, pic ? "Change picture" : "Choose a picture"), N.xboxPic && N.xboxPic !== N.pic && h("button", { "data-key": "pf-xbox", onclick: guard(() => setPic(N.xboxPic)) }, "Use my Xbox picture"), pic && h("button", { class: "quiet", "data-key": "pf-none", onclick: guard(() => setPic("")) }, "Remove")))),
    field("Let people find me", "Anyone who looks up your username, PlayStation name or gamertag in Joydrome sees your picture and those names. Off means they only see that the username exists.", h("input", { type: "checkbox", "data-key": "pf-find", checked: !!N.find, onchange: guard(async (e) => { N.find = e.target.checked; await saveNets(); await publishCard(); toast(N.find ? "People can find you now" : "Your card is taken down"); }) }))];
}
