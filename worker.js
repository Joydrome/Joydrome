"use strict";
/* Joydrome's engine room in the browser: the same program as on Windows,
   compiled for browsers, with disk.js as its disk. */
importScripts("disk.js", "wasm_exec.js");
let serve = null; const wait = [];
const say = (m, t) => postMessage(m, t || []);
globalThis.joydromeReady = (v) => { serve = globalThis.joydromeServe; globalThis.joydromeEvents((m) => say({ event: m })); say({ ready: v }); for (const f of wait.splice(0)) f(); };
let nIn = 0;
async function run(q) {
  if (!serve) await new Promise((r) => wait.push(r));
  let body = null; const h = Object.assign({}, q.headers);
  if (q.body instanceof Blob && q.body.size > 1 << 20) { const p = "/tmp/in-" + ++nIn; setFile(p, new Content(null, q.body)); h["X-Body"] = p; } else if (q.body) body = new Uint8Array(q.body instanceof Blob ? await q.body.arrayBuffer() : q.body);
  const r = await new Promise((ok) => serve(q.method, q.url, h, body, (status, headers, data) => ok({ status, headers, body: data })));
  if (r.headers["X-File"]) { const n = node(r.headers["X-File"]), w = n && n.c ? n.c.whole() : new Uint8Array(0); r.body = w instanceof Blob ? w : new Blob([w]); r.headers = { "Content-Type": "application/octet-stream", "Content-Length": String(r.body.size) }; }
  if (q.method !== "GET") try { await flush(); } catch { if (/^\/(saves|states|api\/(add|import|save))/.test(q.url)) { r.status = 507; r.headers = { "Content-Type": "application/json" }; r.body = new TextEncoder().encode(JSON.stringify({ error: sick === "full" ? "This device has no space left for Joydrome. Free some up, or remove a game." : "This browser refused to store the file. Private windows cannot keep games." })); } }
  return r;
}
onmessage = async (e) => {
  const m = e.data;
  if (m.put) { // files the player picked
    const dir = "/joydrome/tmp/pick" + ++nIn; mkdirs(dir); const paths = m.put.map((f) => { const p = dir + "/" + f.name.replace(/[\\/:*?"<>|]/g, "_"); setFile(p, new Content(null, f), f.lastModified || Date.now()); return p; }); return say({ id: m.id, paths, dir });
  }
  if (m.gone) { for (const p of [...nodes.keys()]) if (p.startsWith(m.gone + "/")) drop(p); if (nodes.has(m.gone)) drop(m.gone); return; }
  if (m.quiet) return flush().then(() => say({ id: m.id }), () => say({ id: m.id }));
  try { const r = await run(m), b = r.body; say({ id: m.id, r }, b instanceof Uint8Array ? [b.buffer] : []); } catch (x) { console.error(x); say({ id: m.id, r: { status: 500, headers: {}, body: null } }); }
};
setInterval(() => flush().catch(() => say({ full: sick })), 1500);
(async () => {
  try { await openDisk(); } catch (e) { return say({ fail: "This browser does not let Joydrome keep files. Private windows cannot, so open it in a normal one." }); }
  for (const d of ["/tmp", "/joydrome", "/joydrome/tmp"]) mkdirs(d);
  const go = new Go(), src = await fetch("joydrome.wasm.bin"); if (!src.ok) throw new Error("a part of it could not be loaded. Check the connection"); if (!self.DecompressionStream) throw new Error("this browser is too old. Update the device, or use a newer browser"); // packed with gzip
  const w = await WebAssembly.instantiate(await new Response(src.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), go.importObject);
  go.env = { HOME: "/joydrome", TMPDIR: "/tmp", TZ: "UTC" }; go.run(w.instance).then(() => say({ fail: "Joydrome's engine stopped. Close it and open it again." }));
})().catch((e) => say({ fail: "Joydrome could not start: " + e.message }));
