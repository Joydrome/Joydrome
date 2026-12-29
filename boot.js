"use strict";
/* Starts Joydrome in a browser: the service worker first, then the engine room,
   and then the same interface as on Windows. window.JOY is what that interface
   uses in place of the things only a computer has. */
(() => {
  const $ = (s) => document.querySelector(s), note = (t, bad) => { const e = $("#bootNote"); if (e) { e.textContent = t; $("#boot").classList.toggle("bad", !!bad); } }, stop = (t) => { note(t, true); throw new Error(t); };
  const real = window.fetch.bind(window), MINE = /^\/(api|rom|art|saves|states|bios|wallpaper|appicon|clips|dares|ra)(\/|$)/, calls = new Map(); let W = null, n = 0, ready = false, heard = []; const JOY = window.JOY = { web: true, listener: null };
  const post = (m) => new Promise((ok) => { m.id = ++n; calls.set(m.id, ok); W.postMessage(m); });
  const mine = async (q) => (await post(q)).r;
  // The interface's own requests go straight to the engine room.
  window.fetch = async (to, o = {}) => {
    const u = new URL(typeof to === "string" ? to : to.url, location.href); if (u.origin !== location.origin || !MINE.test(u.pathname)) return real(to, o);
    const b = o.body === undefined || o.body === null ? null : o.body instanceof Blob ? o.body : typeof o.body === "string" ? new TextEncoder().encode(o.body) : new Uint8Array(o.body.buffer ? o.body.buffer.slice(o.body.byteOffset, o.body.byteOffset + o.body.byteLength) : o.body.slice(0));
    const r = await mine({ method: (o.method || "GET").toUpperCase(), url: u.pathname + u.search, headers: { "X-Joydrome": "1" }, body: b }); return new Response(r.status === 204 || r.status === 304 ? null : r.body, { status: r.status, headers: r.headers });
  };
  navigator.serviceWorker && navigator.serviceWorker.addEventListener("message", async (e) => { const q = e.data; if (!q || !q.joydrome) return; while (!W) await new Promise((k) => setTimeout(k, 60)); const r = await mine({ method: q.method, url: q.url, headers: q.headers, body: q.body }); e.ports[0].postMessage(r); });
  JOY.events = () => { const s = { onmessage: null, close() {} }; JOY.listener = s; setTimeout(() => { for (const d of heard.splice(0)) s.onmessage && s.onmessage({ data: d }); }, 0); return s; };
  JOY.pick = (kind) => new Promise((ok) => { const i = document.createElement("input"); i.type = "file"; i.multiple = kind === "game"; if (kind === "image") i.accept = "image/*"; i.style.cssText = "position:fixed;left:-99px;opacity:0"; document.body.append(i); i.onchange = async () => { const f = [...i.files]; i.remove(); ok(f.length ? await JOY.put(f) : null); }; i.oncancel = () => { i.remove(); ok(null); }; i.click(); });
  JOY.put = (files) => post({ put: files }); JOY.gone = (dir) => W.postMessage({ gone: dir }); JOY.quiet = () => post({ quiet: 1 });
  JOY.space = async () => { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, all: e.quota || 0, kept: await navigator.storage.persisted() }; } catch { return null; } };
  JOY.installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  JOY.kind = /iphone|ipod/i.test(navigator.userAgent) ? "iphone" : /ipad/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "ipad" : /android/i.test(navigator.userAgent) ? "android" : /macintosh/i.test(navigator.userAgent) ? "mac" : "other";
  if (JOY.kind === "android") { const l = $("link[rel=manifest]"); if (l) l.href = "manifest-full.webmanifest"; } // the same app, also without the status bar
  let prompt_ = null; window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt_ = e; JOY.canAsk = true; }); JOY.ask = async () => { if (!prompt_) return false; prompt_.prompt(); const r = await prompt_.userChoice; prompt_ = null; JOY.canAsk = false; return r.outcome === "accepted"; };
  const script = (src) => new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(new Error(src + " is missing")); document.body.append(s); });
  (async () => {
    if (!("serviceWorker" in navigator) || !window.WebAssembly || !window.indexedDB) stop("This browser is too old for Joydrome, or this is a private window. Use a normal window of Safari, Chrome or Edge.");
    // Two windows at once would write over each other's saves.
    if (navigator.locks) { const free = await new Promise((ok) => { navigator.locks.request("joydrome", { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : undefined; }); }); if (!free) { note("Joydrome is already open in another tab. Close that one, and this one starts by itself."); await new Promise((ok) => navigator.locks.request("joydrome", () => { ok(); return new Promise(() => {}); })); note("Starting"); } }
    note("Getting Joydrome ready. The first time takes a little longer");
    let reg; try { reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }); } catch (e) { stop("Joydrome could not set itself up in this browser. Private windows cannot run it. (" + e.message + ")"); }
    const settle = (w) => new Promise((ok) => { if (!w || w.state === "activated" || w.state === "redundant") return ok(); w.addEventListener("statechange", () => { if (w.state === "activated" || w.state === "redundant") ok(); }); });
    let turn = 0; try { turn = +sessionStorage.getItem("boot") || 0; } catch { /* fine */ } const again = () => { try { sessionStorage.setItem("boot", turn + 1); } catch { /* fine */ } location.reload(); return new Promise(() => {}); };
    if (reg.waiting && turn < 3) { reg.waiting.postMessage("now"); await Promise.race([settle(reg.waiting), new Promise((r) => setTimeout(r, 4000))]); await again(); } // a newer version came in while it was last open
    if (!navigator.serviceWorker.controller || !window.crossOriginIsolated) { await settle(reg.installing || reg.waiting || reg.active); if (turn < 3) await again(); if (!navigator.serviceWorker.controller) stop("Joydrome could not set itself up. Close this tab and open the page again."); }
    try { sessionStorage.removeItem("boot"); } catch { /* fine */ }
    JOY.fresh = () => !!reg.waiting;
    JOY.newest = async () => { try { const r = await fetch("sw.js?" + Date.now(), { cache: "no-store" }); return (/NAME = "joydrome-" \+ "([\d.]+)-/.exec(await r.text()) || [])[1] || ""; } catch { return ""; } };
    // "same", "off" (no connection), "new" (it is here and starts with the next reload) or "bad" (it could not be downloaded)
    let looking = null; JOY.look = (found) => looking || (looking = (async () => {
      if (reg.waiting) return "new"; const v = await JOY.newest(); if (!v) return "off"; if (v === S.version && !reg.installing) return "same"; if (found) found(v);
      for (let i = 0; i < 4; i++) { try { await reg.update(); } catch { /* the next try */ } for (let k = 0; k < 240; k++) { await new Promise((ok) => setTimeout(ok, 500)); if (reg.waiting) return "new"; if (!reg.installing && k > 5) break; } }
      return "bad";
    })().finally(() => { looking = null; }));
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch { /* it asks by itself later */ }
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* sounds follow the mute switch */ }
    W = new Worker("worker.js"); await new Promise((ok, bad) => { W.onerror = (e) => bad(new Error(e.message || "the engine could not be loaded")); W.onmessage = (e) => { const m = e.data; if (m.ready) return ok(); if (m.fail) { if (ready && window.toast) return toast(m.fail, true); return bad(new Error(m.fail)); } if (m.full) { if (ready && !JOY.told) { JOY.told = 1; toast(m.full === "full" ? "This device has no space left for Joydrome" : "This browser refused to store a file", true); } return; } if (m.event !== undefined) { const s = JOY.listener; if (s && s.onmessage) s.onmessage({ data: m.event }); else heard.push(m.event); return; } const f = calls.get(m.id); if (f) { calls.delete(m.id); f(m); } }; });
    document.documentElement.classList.add("web"); if (navigator.maxTouchPoints > 0 && (/iPhone|iPad|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1) || matchMedia("(pointer: coarse)").matches)) /* a laptop that also has a touch screen stays a computer */ document.documentElement.classList.add("hand");
    for (const s of window.JOY_SCRIPTS) await script(s); ready = true; window.dispatchEvent(new Event("DOMContentLoaded")); window.dispatchEvent(new Event("joyready"));
    const b = $("#boot"); b.classList.add("off"); setTimeout(() => b.remove(), 500);
  })().catch((e) => { console.error(e); note(e.message, true); });
})();
