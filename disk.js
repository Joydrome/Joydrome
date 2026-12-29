"use strict";
/* The disk of the browser version. Small files stay in memory, games stay where
   the browser put them, and everything is kept in this browser's own storage.
   Go sees it as an ordinary file system (globalThis.fs). */
const O = { O_RDONLY: 0, O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_EXCL: 128, O_TRUNC: 512, O_APPEND: 1024, O_DIRECTORY: 65536 };
const BIG = 1 << 18, PART = 1 << 23; // what is kept as a blob, and how much is written before it leaves memory
const oops = (code) => Object.assign(new Error(code), { code });
const norm = (p) => { const out = []; for (const s of p.split("/")) if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); return "/" + out.join("/"); };
const up = (p) => p.slice(0, p.lastIndexOf("/")) || "/", base = (p) => p.slice(p.lastIndexOf("/") + 1);

class Content { // what is in a file; two names can share it
  constructor(data, blob) { this.data = data || null; this.blob = blob || null; this.size = blob ? blob.size : data ? data.length : 0; this.id = 0; this.parts = null; this.tail = 0; }
  // For writing: finished parts, and a piece of memory at the end that grows.
  open() { if (this.parts) return; this.parts = []; this.head = 0; if (this.blob) { this.parts.push(this.blob); this.head = this.blob.size; this.buf = new Uint8Array(65536); this.tail = 0; } else { this.buf = new Uint8Array(Math.max(4096, this.size * 2)); if (this.data) this.buf.set(this.data); this.tail = this.size; } this.blob = this.data = null; this.id = 0; }
  put(b, at) {
    this.open(); const own = at - this.head; if (own < 0) { this.flat(); return this.put(b, at); }
    const end = own + b.length; if (end > this.buf.length) { const n = new Uint8Array(Math.max(end, Math.min(this.buf.length * 2, PART * 2))); n.set(this.buf.subarray(0, this.tail)); this.buf = n; }
    this.buf.set(b, own); this.tail = Math.max(this.tail, end); this.size = this.head + this.tail;
    if (this.tail >= PART) { this.parts.push(new Blob([this.buf.subarray(0, this.tail)])); this.head += this.tail; this.tail = 0; this.buf = new Uint8Array(PART + 65536); }
  }
  flat() { const all = new Blob([...this.parts, this.buf.subarray(0, this.tail)]); this.buf = new Uint8Array(new FileReaderSync().readAsArrayBuffer(all)); this.tail = this.buf.length; this.head = 0; this.parts = []; }
  done() { if (!this.parts) return; if (this.size > BIG) this.blob = new Blob([...this.parts, this.buf.subarray(0, this.tail)]); else this.data = this.parts.length ? new Uint8Array(new FileReaderSync().readAsArrayBuffer(new Blob([...this.parts, this.buf.subarray(0, this.tail)]))) : this.buf.slice(0, this.tail); this.parts = this.buf = null; }
  cut(n) { this.open(); if (this.head) this.flat(); if (n > this.buf.length) { const b = new Uint8Array(n); b.set(this.buf.subarray(0, this.tail)); this.buf = b; } if (n < this.tail) this.buf.fill(0, n, this.tail); this.tail = this.size = n; }
  read(at, n) { // a view of the bytes, read ahead so that a scan is not a thousand small visits to the disk
    if (at >= this.size) return new Uint8Array(0);
    n = Math.min(n, this.size - at); if (this.data) return this.data.subarray(at, at + n);
    if (this.parts) { if (at >= this.head) return this.buf.subarray(at - this.head, at - this.head + n); this.flat(); return this.buf.subarray(at, at + n); }
    const w = this.win; if (w && at >= w.at && at + n <= w.at + w.b.length) return w.b.subarray(at - w.at, at - w.at + n);
    const next = w && at === w.at + w.b.length || w && at > w.at && at < w.at + w.b.length, len = Math.max(n, next ? 4 << 20 : 65536);
    this.win = { at, b: new Uint8Array(new FileReaderSync().readAsArrayBuffer(this.blob.slice(at, at + len))) }; return this.win.b.subarray(0, n);
  }
  whole() { this.done(); return this.blob || this.data; }
}

const nodes = new Map([["/", { dir: new Set(), m: Date.now() }]]), dirty = new Set(), fds = new Map(); let nextFd = 10, nextId = 1, db = null, sick = "";
const ENC = new TextDecoder(); let logLine = "";
const keep = (p) => p.startsWith("/joydrome/") && !/\/\.(tmp|incoming)-|^\/joydrome\/tmp(\/|$)/.test(p);
const mark = (p) => { if (keep(p)) dirty.add(p); };
const node = (p) => nodes.get(norm(p));
function mkdirs(p) { p = norm(p); if (nodes.has(p)) return; mkdirs(up(p)); nodes.set(p, { dir: new Set(), m: Date.now() }); nodes.get(up(p)).dir.add(base(p)); mark(p); }
function setFile(p, c, m) { p = norm(p); mkdirs(up(p)); nodes.set(p, { c, m: m || Date.now() }); nodes.get(up(p)).dir.add(base(p)); mark(p); }
function drop(p) { nodes.delete(p); const d = nodes.get(up(p)); if (d) d.dir.delete(base(p)); mark(p); }
class Stat {
  constructor(p, n) { this.dev = 1; this.ino = 0; this.nlink = 1; this.uid = this.gid = this.rdev = 0; this.blksize = 4096; this.mode = n.dir ? 0o40755 : 0o100644; this.size = n.dir ? 0 : n.c.size; this.blocks = Math.ceil(this.size / 512); this.atimeMs = this.mtimeMs = this.ctimeMs = n.m; this.d = !!n.dir; }
  isDirectory() { return this.d; }
}
const ops = {
  open(p, flags) {
    p = norm(p); let n = nodes.get(p); const write = flags & 3;
    if (!n) { if (!(flags & O.O_CREAT)) throw oops("ENOENT"); if (!nodes.get(up(p))) throw oops("ENOENT"); setFile(p, new Content(new Uint8Array(0))); n = nodes.get(p); }
    else if ((flags & O.O_CREAT) && (flags & O.O_EXCL)) throw oops("EEXIST"); else if (n.dir && write) throw oops("EISDIR");
    if (write && flags & O.O_TRUNC) { n.c = new Content(new Uint8Array(0)); n.m = Date.now(); mark(p); }
    fds.set(++nextFd, { p, n, pos: flags & O.O_APPEND ? n.c.size : 0, write, app: flags & O.O_APPEND }); return nextFd;
  },
  close(fd) { const f = fds.get(fd); if (!f) return; fds.delete(fd); if (f.write && f.wrote && f.n.c) f.n.c.done(); },
  fstat(fd) { const f = fds.get(fd); if (!f) throw oops("EBADF"); return new Stat(f.p, f.n); },
  stat(p) { const n = node(p); if (!n) throw oops("ENOENT"); return new Stat(p, n); }, lstat(p) { return ops.stat(p); },
  readdir(p) { const n = node(p); if (!n) throw oops("ENOENT"); if (!n.dir) throw oops("ENOTDIR"); return [...n.dir]; },
  mkdir(p) { p = norm(p); if (nodes.has(p)) throw oops("EEXIST"); if (!nodes.get(up(p))) throw oops("ENOENT"); mkdirs(p); },
  unlink(p) { p = norm(p); const n = nodes.get(p); if (!n) throw oops("ENOENT"); if (n.dir) throw oops("EPERM"); drop(p); },
  rmdir(p) { p = norm(p); const n = nodes.get(p); if (!n) throw oops("ENOENT"); if (!n.dir) throw oops("ENOTDIR"); if (n.dir.size) throw oops("ENOTEMPTY"); drop(p); },
  rename(a, b) {
    a = norm(a); b = norm(b); const n = nodes.get(a); if (!n) throw oops("ENOENT"); if (a === b) return; if (!nodes.get(up(b))) throw oops("ENOENT"); const t = nodes.get(b); if (t && t.dir) throw oops("EEXIST");
    if (n.dir) { const all = [...nodes].filter(([p]) => p.startsWith(a + "/")); drop(a); nodes.set(b, n); nodes.get(up(b)).dir.add(base(b)); mark(b); for (const [p, x] of all) { const q = b + p.slice(a.length); nodes.delete(p); mark(p); nodes.set(q, x); mark(q); } } else { drop(a); nodes.set(b, n); nodes.get(up(b)).dir.add(base(b)); mark(b); }
  },
  link(a, b) { const n = node(a); b = norm(b); if (!n) throw oops("ENOENT"); if (n.dir) throw oops("EPERM"); if (nodes.has(b)) throw oops("EEXIST"); setFile(b, n.c, n.m); },
  truncate(p, n) { const x = node(p); if (!x) throw oops("ENOENT"); x.c = copy(x.c); x.c.cut(n); x.c.done(); mark(norm(p)); }, ftruncate(fd, n) { const f = fds.get(fd); f.n.c.cut(n); f.wrote = true; mark(f.p); },
  utimes(p, a, m) { const n = node(p); if (!n) throw oops("ENOENT"); n.m = m * 1000; mark(norm(p)); },
  chmod() {}, fchmod() {}, chown() {}, fchown() {}, lchown() {}, fsync() {}, readlink() { throw oops("EINVAL"); }, symlink() { throw oops("ENOSYS"); },
};
const copy = (c) => { const n = new Content(c.data, c.blob); return n; };
globalThis.fs = { constants: O,
  writeSync(fd, b) { logLine += ENC.decode(b); const i = logLine.lastIndexOf("\n"); if (i >= 0) { console.log(logLine.slice(0, i)); logLine = logLine.slice(i + 1); } return b.length; },
  write(fd, buf, off, len, pos, cb) {
    if (fd < 3) return cb(null, this.writeSync(fd, buf.subarray(off, off + len)));
    const f = fds.get(fd); if (!f) return cb(oops("EBADF"));
    try { const at = pos === null ? (f.app ? f.n.c.size : f.pos) : pos; if (!f.wrote && f.n.c.id) f.n.c = copy(f.n.c); f.n.c.put(buf.subarray(off, off + len), at); f.wrote = true; f.n.m = Date.now(); if (pos === null) f.pos = at + len; mark(f.p); cb(null, len); } catch (e) { cb(oops("EIO")); }
  },
  read(fd, buf, off, len, pos, cb) {
    const f = fds.get(fd); if (!f) return cb(oops("EBADF")); if (f.n.dir) return cb(oops("EISDIR"));
    try { const at = pos === null ? f.pos : pos, b = f.n.c.read(at, len); buf.set(b, off); if (pos === null) f.pos = at + b.length; cb(null, b.length, buf); } catch (e) { console.error("read", f.p, e); cb(oops("EIO")); }
  },
};
for (const k in ops) globalThis.fs[k] = (...a) => { const cb = a.pop(); let r; try { r = ops[k](...a); } catch (e) { return cb(e.code ? e : oops("EIO")); } cb(null, r); };
globalThis.path = { resolve: (...a) => norm(a.join("/")) };
globalThis.process = { getuid: () => 1, getgid: () => 1, geteuid: () => 1, getegid: () => 1, getgroups() { throw oops("ENOSYS"); }, pid: 1, ppid: 1, umask: () => 18, cwd: () => "/joydrome", chdir() {} };
globalThis.crypto || (globalThis.crypto = self.crypto);

/* ---- keeping it ---- */
const ask = (r) => new Promise((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
async function openDisk() {
  const r = indexedDB.open("joydrome", 1); r.onupgradeneeded = () => { r.result.createObjectStore("files"); r.result.createObjectStore("blobs"); }; db = await ask(r);
  const t = db.transaction("files"), s = t.objectStore("files"), [keys, vals] = await Promise.all([ask(s.getAllKeys()), ask(s.getAll())]), byId = new Map(), need = [];
  keys.forEach((p, i) => { const v = vals[i]; if (v.dir) return mkdirs(p); let c; if (v.id) { c = byId.get(v.id); if (!c) { byId.set(v.id, c = new Content()); c.id = v.id; need.push(c); nextId = Math.max(nextId, v.id + 1); } } else c = new Content(v.d); setFile(p, c, v.m); });
  for (const p of keys) { const v = nodes.get(p); if (v && v.dir) v.m = vals[keys.indexOf(p)].m || v.m; }
  await Promise.all(need.map(async (c) => { const x = await unpiece(await ask(db.transaction("blobs").objectStore("blobs").get(c.id)), (k) => ask(db.transaction("blobs").objectStore("blobs").get(k))); if (x) { c.blob = x; c.size = x.size; } else c.data = new Uint8Array(0); })); dirty.clear();
}
let busy = null, again = false;
// Some windows (private ones above all) keep numbers but no files. Those get games in pieces.
let pieces = false; const PIECE = 16 << 20;
const unpiece = async (x, get) => { if (!x || x instanceof Blob) return x; if (x instanceof ArrayBuffer) return new Blob([x]); const l = []; for (let i = 0; i < x.n; i++) l.push(new Blob([await get(x.id + "/" + i)])); return new Blob(l); };
async function inPieces(c) { for (let i = 0; i * PIECE < c.size; i++) { const b = await c.blob.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer(); await ask(db.transaction("blobs", "readwrite").objectStore("blobs").put(b, c.id + "/" + i)); } }
function flush() { if (busy) { again = true; return busy.then(() => (again ? ((again = false), flush()) : undefined)); } if (!dirty.size) return Promise.resolve(); return (busy = save().finally(() => { busy = null; })); }
async function save() {
  const list = [...dirty]; dirty.clear(); const fresh = [];
  try {
    if (pieces) for (const p of list) { const n = nodes.get(p); if (n && n.c && n.c.blob && !n.c.parts && !n.c.id) { n.c.id = nextId++; n.c.new = true; fresh.push(n.c); await inPieces(n.c); } }
    const t = db.transaction(["files", "blobs"], "readwrite"), F = t.objectStore("files"), B = t.objectStore("blobs"), over = new Promise((ok, bad) => { t.oncomplete = ok; t.onabort = t.onerror = () => bad(t.error || new Error("aborted")); });
    for (const p of list) {
      const n = nodes.get(p); if (!n) { F.delete(p); continue; } if (n.dir) { F.put({ dir: 1, m: n.m }, p); continue; }
      if (n.c.parts) { dirty.add(p); continue; } // still being written
      if (n.c.blob) { if (n.c.new) { n.c.new = false; B.put({ id: n.c.id, n: Math.ceil(n.c.size / PIECE) }, n.c.id); } else if (!n.c.id) { n.c.id = nextId++; fresh.push(n.c); B.put(n.c.blob, n.c.id); } F.put({ id: n.c.id, m: n.m }, p); } else F.put({ d: n.c.data, m: n.m }, p);
    }
    await over; sick = ""; if (pieces) fresh.length = 0;
    // From here on the stored copy is used, so a big game does not stay in memory.
    for (const c of fresh) if (c.size > 4 << 20) { const x = await ask(db.transaction("blobs").objectStore("blobs").get(c.id)); if (x) { c.blob = x; c.win = null; } }
    const live = new Set(); for (const n of nodes.values()) if (n.c && n.c.id) live.add(n.c.id); const ids = await ask(db.transaction("blobs").objectStore("blobs").getAllKeys()), old = ids.filter((i) => !live.has(parseInt(i)));
    if (old.length) { const s = db.transaction("blobs", "readwrite").objectStore("blobs"); for (const i of old) s.delete(i); }
  } catch (e) { for (const c of fresh) { c.id = 0; c.new = false; } for (const p of list) dirty.add(p); console.warn("storage", e && e.name, e && e.message); if (!pieces && fresh.length && !(e && e.name === "QuotaExceededError")) { pieces = true; return save(); } sick = e && e.name === "QuotaExceededError" ? "full" : "failed"; console.error("storage", e); throw e; }
}
