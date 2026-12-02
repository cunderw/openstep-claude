// core.js: low-level helpers shared by the Node compatibility layer.
import * as os from "qjs:os";
import * as std from "qjs:std";

export { os, std };

// ---------- UTF-8 ----------

export function utf8Encode(str) {
  str = String(str);
  const out = new Uint8Array(str.length * 3);
  let j = 0;
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
      const d = str.charCodeAt(i + 1);
      if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
      else c = 0xfffd;
    } else if (c >= 0xd800 && c < 0xe000) c = 0xfffd;
    if (c < 0x80) out[j++] = c;
    else if (c < 0x800) { out[j++] = 0xc0 | (c >> 6); out[j++] = 0x80 | (c & 63); }
    else if (c < 0x10000) { out[j++] = 0xe0 | (c >> 12); out[j++] = 0x80 | ((c >> 6) & 63); out[j++] = 0x80 | (c & 63); }
    else { out[j++] = 0xf0 | (c >> 18); out[j++] = 0x80 | ((c >> 12) & 63); out[j++] = 0x80 | ((c >> 6) & 63); out[j++] = 0x80 | (c & 63); }
  }
  return out.slice(0, j);
}

// Decodes bytes; returns [string, number of bytes consumed] when `stream` is set
// (an incomplete trailing sequence is left unconsumed).
export function utf8Decode(bytes, stream = false) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "", i = 0;
  const n = b.length;
  const parts = [];
  let codes = [];
  const flush = () => { if (codes.length) { parts.push(String.fromCharCode.apply(null, codes)); codes = []; } };
  while (i < n) {
    const c = b[i];
    if (c < 0x80) { codes.push(c); i++; }
    else {
      let need = c >= 0xf0 && c < 0xf8 ? 3 : c >= 0xe0 ? 2 : c >= 0xc2 && c < 0xe0 ? 1 : -1;
      if (need < 0) { codes.push(0xfffd); i++; }
      else if (i + need >= n) {
        if (stream) break;
        codes.push(0xfffd); i = n;
      } else {
        let cp = c & (need === 1 ? 0x1f : need === 2 ? 0x0f : 0x07), ok = true;
        for (let k = 1; k <= need; k++) {
          const x = b[i + k];
          if ((x & 0xc0) !== 0x80) { ok = false; break; }
          cp = (cp << 6) | (x & 63);
        }
        if (!ok) { codes.push(0xfffd); i++; }
        else {
          i += need + 1;
          if (cp >= 0x10000) { cp -= 0x10000; codes.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff)); }
          else codes.push(cp);
        }
      }
    }
    if (codes.length > 8192) flush();
  }
  flush();
  s = parts.join("");
  return stream ? [s, i] : s;
}

export function toU8(x) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  if (typeof x === "string") return utf8Encode(x);
  throw new TypeError("expected bytes");
}

// Writes all bytes to a file descriptor (blocking).
export function writeAll(fd, data) {
  const u = toU8(data);
  let off = 0;
  while (off < u.length) {
    const n = os.write(fd, u.buffer, u.byteOffset + off, u.length - off);
    if (n < 0) {
      if (n === -35 || n === -11 || n === -4) { os.sleep(5); continue; }
      throw new Error("write failed: " + std.strerror(-n));
    }
    off += n;
  }
  return off;
}

// Reads a whole file as bytes, or returns null with errno.
export function readFileBytes(path) {
  const fd = os.open(path, os.O_RDONLY);
  if (fd < 0) return { err: -fd };
  const chunks = [];
  let total = 0;
  for (;;) {
    const buf = new ArrayBuffer(65536);
    const n = os.read(fd, buf, 0, buf.byteLength);
    if (n < 0) { os.close(fd); return { err: -n }; }
    if (n === 0) break;
    chunks.push(new Uint8Array(buf, 0, n));
    total += n;
  }
  os.close(fd);
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return { data: out };
}

// ---------- errno ----------

export const ERRNO = {
  1: "EPERM", 2: "ENOENT", 3: "ESRCH", 4: "EINTR", 5: "EIO", 9: "EBADF", 10: "ECHILD", 12: "ENOMEM",
  13: "EACCES", 17: "EEXIST", 18: "EXDEV", 20: "ENOTDIR", 21: "EISDIR", 22: "EINVAL", 24: "EMFILE",
  28: "ENOSPC", 30: "EROFS", 32: "EPIPE", 35: "EAGAIN", 39: "ENOTEMPTY", 60: "ETIMEDOUT", 61: "ECONNREFUSED",
  62: "ELOOP", 63: "ENAMETOOLONG", 66: "ENOTEMPTY", 78: "ENOSYS",
};

export function sysError(errno, syscall, path, dest) {
  const code = ERRNO[errno] || "E" + errno;
  let msg = `${code}: ${std.strerror(errno).toLowerCase()}, ${syscall}`;
  if (path !== undefined) msg += ` '${path}'`;
  if (dest !== undefined) msg += ` -> '${dest}'`;
  const e = new Error(msg);
  e.errno = -errno;
  e.code = code;
  e.syscall = syscall;
  if (path !== undefined) e.path = path;
  if (dest !== undefined) e.dest = dest;
  return e;
}

// ---------- environment ----------

export function getEnviron() {
  return std.getenviron();
}
