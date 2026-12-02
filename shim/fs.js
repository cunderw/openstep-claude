// fs.js: Node `fs` and `fs/promises` on top of qjs:os.
import { Buffer } from "buffer/index.js";
import { EventEmitter } from "events/events.js";
import { Readable, Writable } from "readable-stream/lib/ours/browser.js";
import * as nx from "nx";
import { os, std, sysError, readFileBytes, toU8, utf8Decode, writeAll } from "./core.js";

const S_IFMT = 0o170000, S_IFDIR = 0o040000, S_IFREG = 0o100000, S_IFLNK = 0o120000, S_IFIFO = 0o010000, S_IFSOCK = 0o140000, S_IFCHR = 0o020000, S_IFBLK = 0o060000;

export const constants = {
  F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1,
  O_RDONLY: os.O_RDONLY, O_WRONLY: os.O_WRONLY, O_RDWR: os.O_RDWR, O_CREAT: os.O_CREAT, O_EXCL: os.O_EXCL,
  O_TRUNC: os.O_TRUNC, O_APPEND: os.O_APPEND, O_NOCTTY: 0, O_NONBLOCK: 4, O_SYNC: 0, O_DIRECTORY: 0, O_NOFOLLOW: 0,
  S_IFMT, S_IFREG, S_IFDIR, S_IFCHR, S_IFBLK, S_IFIFO, S_IFLNK, S_IFSOCK,
  S_IRWXU: 0o700, S_IRUSR: 0o400, S_IWUSR: 0o200, S_IXUSR: 0o100, S_IRWXG: 0o70, S_IRWXO: 0o7,
  COPYFILE_EXCL: 1, COPYFILE_FICLONE: 2, COPYFILE_FICLONE_FORCE: 4, UV_FS_O_FILEMAP: 0,
};

const pathOf = p => (p instanceof URL || (p && typeof p === "object" && p.href && p.protocol === "file:") ? decodeURIComponent(new URL(p).pathname) : Buffer.isBuffer(p) ? p.toString() : String(p));

export class Stats {
  constructor(s) {
    Object.assign(this, {
      dev: s.dev, ino: s.ino, mode: s.mode, nlink: s.nlink, uid: s.uid, gid: s.gid, rdev: s.rdev, size: s.size,
      blksize: s.blksize ?? 4096, blocks: s.blocks ?? Math.ceil(s.size / 512),
      atimeMs: s.atime, mtimeMs: s.mtime, ctimeMs: s.ctime, birthtimeMs: s.birthtime ?? s.ctime,
    });
    this.atime = new Date(this.atimeMs); this.mtime = new Date(this.mtimeMs);
    this.ctime = new Date(this.ctimeMs); this.birthtime = new Date(this.birthtimeMs);
  }
  isFile() { return (this.mode & S_IFMT) === S_IFREG; }
  isDirectory() { return (this.mode & S_IFMT) === S_IFDIR; }
  isSymbolicLink() { return (this.mode & S_IFMT) === S_IFLNK; }
  isFIFO() { return (this.mode & S_IFMT) === S_IFIFO; }
  isSocket() { return (this.mode & S_IFMT) === S_IFSOCK; }
  isCharacterDevice() { return (this.mode & S_IFMT) === S_IFCHR; }
  isBlockDevice() { return (this.mode & S_IFMT) === S_IFBLK; }
}

class Dirent {
  constructor(name, dir, mode) { this.name = name; this.parentPath = dir; this.path = dir; this._mode = mode; }
  isFile() { return (this._mode & S_IFMT) === S_IFREG; }
  isDirectory() { return (this._mode & S_IFMT) === S_IFDIR; }
  isSymbolicLink() { return (this._mode & S_IFMT) === S_IFLNK; }
  isFIFO() { return (this._mode & S_IFMT) === S_IFIFO; }
  isSocket() { return (this._mode & S_IFMT) === S_IFSOCK; }
  isCharacterDevice() { return (this._mode & S_IFMT) === S_IFCHR; }
  isBlockDevice() { return (this._mode & S_IFMT) === S_IFBLK; }
}

const flagMap = { r: os.O_RDONLY, "r+": os.O_RDWR, rs: os.O_RDONLY, "rs+": os.O_RDWR,
  w: os.O_WRONLY | os.O_CREAT | os.O_TRUNC, wx: os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_EXCL,
  "w+": os.O_RDWR | os.O_CREAT | os.O_TRUNC, "wx+": os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_EXCL,
  a: os.O_WRONLY | os.O_CREAT | os.O_APPEND, ax: os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_EXCL,
  "a+": os.O_RDWR | os.O_CREAT | os.O_APPEND, "ax+": os.O_RDWR | os.O_CREAT | os.O_APPEND | os.O_EXCL, as: os.O_WRONLY | os.O_CREAT | os.O_APPEND };
const flagsOf = f => (typeof f === "number" ? f : flagMap[f ?? "r"] ?? os.O_RDONLY);
const encOf = o => (typeof o === "string" ? o : o && o.encoding) || null;

function decode(u8, enc) {
  if (!enc || enc === "buffer") return Buffer.from(u8.buffer, u8.byteOffset, u8.length);
  if (enc === "utf8" || enc === "utf-8") return utf8Decode(u8);
  return Buffer.from(u8.buffer, u8.byteOffset, u8.length).toString(enc);
}

// ---------- sync API ----------

export function statSync(p, o = {}) {
  p = pathOf(p);
  const [st, err] = os.stat(p);
  if (err) { if (o.throwIfNoEntry === false && err === 2) return undefined; throw sysError(err, "stat", p); }
  return new Stats(st);
}
export function lstatSync(p, o = {}) {
  p = pathOf(p);
  const [st, err] = os.lstat(p);
  if (err) { if (o.throwIfNoEntry === false && err === 2) return undefined; throw sysError(err, "lstat", p); }
  return new Stats(st);
}
export function fstatSync(fd) {
  const r = nxFstat(fd);
  return r;
}
// The path of each fd that openSync opened. fstat needs it on OPENSTEP, which has no /dev/fd.
const fdPaths = new Map();
function nxFstat(fd) {
  // qjs:os has no fstat. Use /dev/fd where it exists, else the path that openSync recorded,
  // else a regular-file guess. The size comes from lseek: the path can name another file now.
  let [st, err] = os.stat("/dev/fd/" + fd);
  if (err && fdPaths.has(fd)) [st, err] = os.stat(fdPaths.get(fd));
  if (err) st = { dev: 0, ino: 0, mode: S_IFREG | 0o644, nlink: 1, uid: 0, gid: 0, rdev: 0, size: 0, atime: 0, mtime: 0, ctime: 0 };
  if ((st.mode & S_IFMT) === S_IFREG) {
    const cur = os.seek(fd, 0, std.SEEK_CUR);
    if (cur >= 0) { const end = os.seek(fd, 0, std.SEEK_END); os.seek(fd, cur, std.SEEK_SET); if (end >= 0) st = { ...st, size: end }; }
  }
  return new Stats(st);
}
export function existsSync(p) { try { p = pathOf(p); } catch { return false; } return !os.stat(p)[1]; }
export function accessSync(p, mode = 0) { p = pathOf(p); const r = nx.access(p, mode); if (r < 0) throw sysError(-r, "access", p); }

export function readFileSync(p, o) {
  const enc = encOf(o);
  if (typeof p === "number") {
    const chunks = []; let total = 0;
    for (;;) { const b = new ArrayBuffer(65536); const n = os.read(p, b, 0, b.byteLength); if (n <= 0) break; chunks.push(new Uint8Array(b, 0, n)); total += n; }
    const u = new Uint8Array(total); let q = 0; for (const c of chunks) { u.set(c, q); q += c.length; }
    return decode(u, enc);
  }
  p = pathOf(p);
  const [st, se] = os.stat(p);
  if (!se && (st.mode & S_IFMT) === S_IFDIR) throw sysError(21, "read", undefined);
  const r = readFileBytes(p);
  if (r.err) throw sysError(r.err, "open", p);
  return decode(r.data, enc);
}

export function writeFileSync(p, data, o = {}) {
  const flag = typeof o === "object" && o.flag ? o.flag : "w";
  const mode = typeof o === "object" && o.mode !== undefined ? o.mode : 0o666;
  const enc = encOf(o) || "utf8";
  const bytes = typeof data === "string" ? (enc === "utf8" || enc === "utf-8" ? toU8(data) : Buffer.from(data, enc)) : toU8(data);
  if (typeof p === "number") { writeAll(p, bytes); return; }
  p = pathOf(p);
  const fd = os.open(p, flagsOf(flag), mode);
  if (fd < 0) throw sysError(-fd, "open", p);
  try { writeAll(fd, bytes); } finally { os.close(fd); }
}
export function appendFileSync(p, data, o = {}) {
  writeFileSync(p, data, { ...(typeof o === "string" ? { encoding: o } : o), flag: "a" });
}

// A tty opened with O_NONBLOCK (Ink drains /dev/tty this way at exit): OPENSTEP ignores the open
// flag on a tty, so each read blocked until a key press and /exit hung. Non-blocking mode is a
// property of the tty, shared with stdin and the shell, so readSync sets it only around each read.
const nonBlockTtys = new Set();
export function openSync(p, flags = "r", mode = 0o666) {
  p = pathOf(p);
  const fl = flagsOf(flags);
  const fd = os.open(p, fl, mode);
  if (fd < 0) throw sysError(-fd, "open", p);
  if (fl & 4 && os.isatty(fd)) nonBlockTtys.add(fd);
  fdPaths.set(fd, p);
  return fd;
}
export function closeSync(fd) { nonBlockTtys.delete(fd); fdPaths.delete(fd); os.close(fd); }
export function readSync(fd, buf, off = 0, len, pos) {
  if (typeof off === "object" && off !== null) ({ offset: off = 0, length: len, position: pos } = off);
  len ??= buf.byteLength - off;
  if (pos !== undefined && pos !== null) os.seek(fd, pos, std.SEEK_SET);
  let n;
  if (nonBlockTtys.has(fd)) {
    nx.setNonBlock(fd, true);
    try { n = os.read(fd, buf.buffer, buf.byteOffset + off, len); } finally { nx.setNonBlock(fd, false); }
  } else n = os.read(fd, buf.buffer, buf.byteOffset + off, len);
  if (n < 0) throw sysError(-n, "read");
  return n;
}
export function writeSync(fd, data, off, len, pos) {
  if (typeof data === "string") { const u = toU8(data); return writeAll(fd, u); }
  const u = toU8(data);
  off = typeof off === "number" ? off : 0;
  len = typeof len === "number" ? len : u.length - off;
  if (typeof pos === "number") os.seek(fd, pos, std.SEEK_SET);
  return writeAll(fd, u.subarray(off, off + len));
}
export function fsyncSync(fd) { nx.fsync(fd); }
export const fdatasyncSync = fsyncSync;
export function ftruncateSync(fd, len = 0) { const r = nx.ftruncate(fd, len); if (r < 0) throw sysError(-r, "ftruncate"); }
export function truncateSync(p, len = 0) { const fd = openSync(p, "r+"); try { ftruncateSync(fd, len); } finally { closeSync(fd); } }

export function readdirSync(p, o = {}) {
  p = pathOf(p);
  const [names, err] = os.readdir(p);
  if (err) throw sysError(err, "scandir", p);
  const list = names.filter(n => n !== "." && n !== "..").sort();
  if (o && o.withFileTypes) {
    const out = [];
    for (const n of list) {
      const [st] = os.lstat(p + "/" + n);
      out.push(new Dirent(n, p, st ? st.mode : 0));
      if (o.recursive && st && (st.mode & S_IFMT) === S_IFDIR) out.push(...readdirSync(p + "/" + n, o).map(d => d));
    }
    return out;
  }
  if (o && o.recursive) {
    const out = [];
    for (const n of list) {
      out.push(n);
      const [st] = os.lstat(p + "/" + n);
      if (st && (st.mode & S_IFMT) === S_IFDIR) out.push(...readdirSync(p + "/" + n, o).map(x => n + "/" + x));
    }
    return out;
  }
  return list;
}

export function mkdirSync(p, o = {}) {
  p = pathOf(p);
  const mode = typeof o === "number" ? o : o.mode ?? 0o777;
  if (typeof o === "object" && o.recursive) {
    const parts = p.split("/");
    let cur = p.startsWith("/") ? "" : ".";
    let first;
    for (const part of parts) {
      if (!part) continue;
      cur += "/" + part;
      const [st] = os.stat(cur);
      if (st) { if ((st.mode & S_IFMT) !== S_IFDIR) throw sysError(17, "mkdir", cur); continue; }
      const r = os.mkdir(cur, mode);
      if (r && r !== -17) throw sysError(-r, "mkdir", cur);
      first ??= cur;
    }
    return first;
  }
  const r = os.mkdir(p, mode);
  if (r) throw sysError(-r, "mkdir", p);
}

export function rmdirSync(p, o = {}) {
  p = pathOf(p);
  if (o.recursive) return rmSync(p, { recursive: true, force: true });
  const r = os.remove(p);
  if (r) throw sysError(-r, "rmdir", p);
}
export function unlinkSync(p) { p = pathOf(p); const r = os.remove(p); if (r) throw sysError(-r, "unlink", p); }
export function rmSync(p, o = {}) {
  p = pathOf(p);
  const [st, err] = os.lstat(p);
  if (err) { if (o.force) return; throw sysError(err, "rm", p); }
  if ((st.mode & S_IFMT) === S_IFDIR) {
    if (!o.recursive) throw Object.assign(sysError(21, "rm", p), { code: "ERR_FS_EISDIR" });
    for (const n of readdirSync(p)) rmSync(p + "/" + n, o);
  }
  const r = os.remove(p);
  if (r && !(o.force && r === -2)) throw sysError(-r, "rm", p);
}
export function renameSync(a, b) { a = pathOf(a); b = pathOf(b); const r = os.rename(a, b); if (r) throw sysError(-r, "rename", a, b); }
export function copyFileSync(a, b, mode = 0) {
  a = pathOf(a); b = pathOf(b);
  if (mode & 1 && existsSync(b)) throw sysError(17, "copyfile", a, b);
  const r = readFileBytes(a);
  if (r.err) throw sysError(r.err, "copyfile", a, b);
  const [st] = os.stat(a);
  writeFileSync(b, r.data, { mode: st ? st.mode & 0o777 : 0o666 });
}
export function cpSync(a, b, o = {}) {
  a = pathOf(a); b = pathOf(b);
  const st = statSync(a);
  if (st.isDirectory()) {
    if (!o.recursive) throw sysError(21, "cp", a);
    mkdirSync(b, { recursive: true });
    for (const n of readdirSync(a)) cpSync(a + "/" + n, b + "/" + n, o);
  } else copyFileSync(a, b);
}
export function symlinkSync(target, p) { target = pathOf(target); p = pathOf(p); const r = os.symlink(target, p); if (r) throw sysError(-r, "symlink", target, p); }
export function linkSync(a, b) { copyFileSync(a, b); }
export function readlinkSync(p, o) {
  p = pathOf(p);
  const [t, err] = os.readlink(p);
  if (err) throw sysError(err, "readlink", p);
  return encOf(o) === "buffer" ? Buffer.from(t) : t;
}
export function realpathSync(p) {
  p = pathOf(p);
  const [r, err] = os.realpath(p);
  if (err) throw sysError(err, "realpath", p);
  return r;
}
realpathSync.native = realpathSync;
export function chmodSync(p, mode) { p = pathOf(p); const r = nx.chmod(p, typeof mode === "string" ? parseInt(mode, 8) : mode); if (r < 0) throw sysError(-r, "chmod", p); }
export const lchmodSync = chmodSync;
export function fchmodSync() {}
export function chownSync() {}
export const lchownSync = chownSync, fchownSync = chownSync;
export function utimesSync(p, at, mt) {
  p = pathOf(p);
  const ms = v => (v instanceof Date ? v.getTime() : typeof v === "number" ? (v < 1e11 ? v * 1000 : v) : Date.now());
  const r = os.utimes(p, ms(at), ms(mt));
  if (r) throw sysError(-r, "utime", p);
}
export const lutimesSync = utimesSync;
export function futimesSync() {}
export function mkdtempSync(prefix) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  for (let i = 0; i < 100; i++) {
    let s = prefix;
    const rb = new Uint8Array(nx.randomBytes(6));
    for (const b of rb) s += chars[b % chars.length];
    if (!os.mkdir(s, 0o700)) return s;
  }
  throw sysError(17, "mkdtemp", prefix);
}
export function opendirSync(p) {
  const list = readdirSync(p, { withFileTypes: true });
  let i = 0;
  return { path: pathOf(p), readSync: () => list[i++] ?? null, read: async () => list[i++] ?? null, closeSync() {}, close: async () => {},
    async *[Symbol.asyncIterator]() { while (i < list.length) yield list[i++]; } };
}
export function statfsSync() { return { type: 0, bsize: 4096, blocks: 1e6, bfree: 5e5, bavail: 5e5, files: 1e5, ffree: 5e4 }; }

// ---------- watchers (polling) ----------

const watchers = new Map();
export function watchFile(p, o, listener) {
  if (typeof o === "function") { listener = o; o = {}; }
  p = pathOf(p);
  let prev = statSync(p, { throwIfNoEntry: false }) || new Stats({ mode: 0, size: 0, atime: 0, mtime: 0, ctime: 0 });
  const t = setInterval(() => {
    const cur = statSync(p, { throwIfNoEntry: false }) || new Stats({ mode: 0, size: 0, atime: 0, mtime: 0, ctime: 0 });
    if (cur.mtimeMs !== prev.mtimeMs || cur.size !== prev.size) { const old = prev; prev = cur; listener(cur, old); }
  }, (o && o.interval) || 5007);
  if (t.unref) t.unref();
  const list = watchers.get(p) || [];
  list.push({ t, listener });
  watchers.set(p, list);
  const w = new EventEmitter(); w.ref = () => w; w.unref = () => w; return w;
}
export function unwatchFile(p, listener) {
  p = pathOf(p);
  const list = watchers.get(p) || [];
  for (const x of list) if (!listener || x.listener === listener) clearInterval(x.t);
  watchers.set(p, listener ? list.filter(x => x.listener !== listener) : []);
}
export function watch(p, o, listener) {
  const w = new EventEmitter();
  w.close = () => {}; w.ref = () => w; w.unref = () => w;
  return w;
}

// ---------- streams ----------

export function createReadStream(p, o = {}) {
  if (typeof o === "string") o = { encoding: o };
  let fd = o.fd ?? null;
  let pos = o.start ?? 0;
  const end = o.end ?? Infinity;
  const path = p === null || p === undefined ? undefined : pathOf(p);
  const r = new Readable({
    highWaterMark: o.highWaterMark || 65536,
    read(size) {
      try {
        if (fd === null) fd = openSync(path, o.flags || "r");
        const want = Math.min(size || 65536, end - pos + 1);
        if (want <= 0) { this.push(null); return; }
        const b = Buffer.alloc(want);
        const n = readSync(fd, b, 0, want, pos);
        if (n === 0) this.push(null);
        else { pos += n; this.push(n < want ? b.subarray(0, n) : b); }
      } catch (e) { this.destroy(e); }
    },
    destroy(err, cb) { if (fd !== null && o.autoClose !== false) { try { closeSync(fd); } catch {} } cb(err); },
  });
  if (o.encoding) r.setEncoding(o.encoding);
  r.path = path;
  queueMicrotask(() => { try { if (fd === null) fd = openSync(path, o.flags || "r"); r.emit("open", fd); r.emit("ready"); } catch (e) { r.destroy(e); } });
  return r;
}

export function createWriteStream(p, o = {}) {
  if (typeof o === "string") o = { encoding: o };
  let fd = o.fd ?? null;
  const path = p === null || p === undefined ? undefined : pathOf(p);
  const open = () => { if (fd === null) fd = openSync(path, o.flags || "w", o.mode ?? 0o666); return fd; };
  const w = new Writable({
    write(chunk, enc, cb) { try { writeAll(open(), typeof chunk === "string" ? Buffer.from(chunk, enc) : chunk); w.bytesWritten += chunk.length; cb(); } catch (e) { cb(e); } },
    final(cb) { cb(); },
    destroy(err, cb) { if (fd !== null && o.autoClose !== false) { try { closeSync(fd); } catch {} fd = null; } cb(err); },
  });
  w.bytesWritten = 0;
  w.path = path;
  w.close = cb => { w.end(); if (cb) w.once("close", cb); };
  queueMicrotask(() => { try { open(); w.emit("open", fd); w.emit("ready"); } catch (e) { w.destroy(e); } });
  return w;
}

// ---------- callback API ----------

const cbify = fn => (...a) => {
  const cb = typeof a[a.length - 1] === "function" ? a.pop() : () => {};
  let r, e = null;
  try { r = fn(...a); } catch (x) { e = x; }
  setTimeout(() => (e ? cb(e) : cb(null, r)), 0);
};
export const readFile = cbify(readFileSync), writeFile = cbify(writeFileSync), appendFile = cbify(appendFileSync);
export const stat = cbify(statSync), lstat = cbify(lstatSync), fstat = cbify(fstatSync), readdir = cbify(readdirSync);
export const mkdir = cbify(mkdirSync), rmdir = cbify(rmdirSync), unlink = cbify(unlinkSync), rm = cbify(rmSync);
export const rename = cbify(renameSync), copyFile = cbify(copyFileSync), realpath = cbify(realpathSync);
realpath.native = realpath;
export const readlink = cbify(readlinkSync), symlink = cbify(symlinkSync), chmod = cbify(chmodSync), open = cbify(openSync);
export const close = cbify(closeSync), access = cbify(accessSync), utimes = cbify(utimesSync), mkdtemp = cbify(mkdtempSync);
export const fsync = cbify(fsyncSync), ftruncate = cbify(ftruncateSync), truncate = cbify(truncateSync), cp = cbify(cpSync);
export const chown = cbify(chownSync), lchown = cbify(chownSync), fchmod = cbify(fchmodSync), link = cbify(linkSync);
export function exists(p, cb) { const r = existsSync(p); setTimeout(() => cb(r), 0); }
export function read(fd, buf, off, len, pos, cb) {
  if (typeof buf === "function") { cb = buf; buf = Buffer.alloc(16384); off = 0; len = buf.length; pos = null; }
  try { const n = readSync(fd, buf, off, len, pos); setTimeout(() => cb(null, n, buf), 0); } catch (e) { setTimeout(() => cb(e), 0); }
}
export function write(fd, data, ...rest) {
  const cb = rest.pop();
  try { const n = writeSync(fd, data, ...rest); setTimeout(() => cb(null, n, data), 0); } catch (e) { setTimeout(() => cb(e), 0); }
}

// ---------- promises API ----------

const pify = fn => async (...a) => fn(...a);
class FileHandle {
  constructor(fd) { this.fd = fd; }
  async readFile(o) { return readFileSync(this.fd, o); }
  async writeFile(d, o) { writeFileSync(this.fd, d, o); }
  async appendFile(d, o) { writeFileSync(this.fd, d, o); }
  async read(buf, off, len, pos) {
    if (buf === undefined || (typeof buf === "object" && !ArrayBuffer.isView(buf))) { const o = buf || {}; buf = o.buffer || Buffer.alloc(16384); off = o.offset || 0; len = o.length ?? buf.length - off; pos = o.position; }
    const n = readSync(this.fd, buf, off ?? 0, len ?? buf.length, pos); return { bytesRead: n, buffer: buf };
  }
  async write(d, ...r) { const n = writeSync(this.fd, d, ...r); return { bytesWritten: n, buffer: d }; }
  async stat() { return fstatSync(this.fd); }
  async truncate(len) { ftruncateSync(this.fd, len); }
  async sync() { fsyncSync(this.fd); }
  async datasync() { fsyncSync(this.fd); }
  async chmod() {}
  async close() { if (this.fd >= 0) closeSync(this.fd); this.fd = -1; }
  createReadStream(o) { return createReadStream(null, { ...o, fd: this.fd }); }
  createWriteStream(o) { return createWriteStream(null, { ...o, fd: this.fd }); }
  readLines(o) { return createReadStream(null, { ...o, fd: this.fd }); }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export const promises = {
  readFile: pify(readFileSync), writeFile: pify(writeFileSync), appendFile: pify(appendFileSync),
  stat: pify(statSync), lstat: pify(lstatSync), readdir: pify(readdirSync), mkdir: pify(mkdirSync), rmdir: pify(rmdirSync),
  unlink: pify(unlinkSync), rm: pify(rmSync), rename: pify(renameSync), copyFile: pify(copyFileSync), cp: pify(cpSync),
  realpath: pify(realpathSync), readlink: pify(readlinkSync), symlink: pify(symlinkSync), link: pify(linkSync),
  chmod: pify(chmodSync), lchmod: pify(chmodSync), chown: pify(chownSync), lchown: pify(chownSync), utimes: pify(utimesSync), lutimes: pify(utimesSync),
  access: pify(accessSync), mkdtemp: pify(mkdtempSync), truncate: pify(truncateSync), statfs: pify(statfsSync),
  open: async (p, f, m) => new FileHandle(openSync(p, f, m)),
  opendir: async p => opendirSync(p),
  watch: async function* () {},
  constants,
};

export const F_OK = 0, R_OK = 4, W_OK = 2, X_OK = 1;

const fs = {
  constants, Stats, Dirent, promises, F_OK, R_OK, W_OK, X_OK,
  statSync, lstatSync, fstatSync, existsSync, accessSync, readFileSync, writeFileSync, appendFileSync, openSync, closeSync,
  readSync, writeSync, fsyncSync, fdatasyncSync, ftruncateSync, truncateSync, readdirSync, mkdirSync, rmdirSync, unlinkSync, rmSync,
  renameSync, copyFileSync, cpSync, symlinkSync, linkSync, readlinkSync, realpathSync, chmodSync, lchmodSync, fchmodSync,
  chownSync, lchownSync, fchownSync, utimesSync, lutimesSync, futimesSync, mkdtempSync, opendirSync, statfsSync,
  watchFile, unwatchFile, watch, createReadStream, createWriteStream,
  readFile, writeFile, appendFile, stat, lstat, fstat, readdir, mkdir, rmdir, unlink, rm, rename, copyFile, realpath,
  readlink, symlink, chmod, open, close, access, utimes, mkdtemp, fsync, ftruncate, truncate, cp, chown, lchown, fchmod, link,
  exists, read, write,
};
export default fs;
