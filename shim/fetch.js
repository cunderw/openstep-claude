// fetch.js: WHATWG fetch over nx TCP + BearSSL TLS (HTTP/1.1, one connection per request).
import * as nx from "nx";
import { os, std, utf8Encode, utf8Decode, toU8 } from "./core.js";

// NXNODE_NET_LOG=FILE appends one line per connection event (milliseconds since connect).
const netLogPath = std.getenv("NXNODE_NET_LOG");
let netLogFile = null;
function netLog(conn, what) {
  if (!netLogPath) return;
  if (!netLogFile) netLogFile = std.open(netLogPath, "a");
  if (!netLogFile) return;
  netLogFile.puts(`${new Date().toISOString()} +${Date.now() - conn.t0}ms ${conn.host}:${conn.port} fd=${conn.fd} ${what}\n`);
  netLogFile.flush();
}

// ---------- socket with optional TLS ----------

const ST_CLOSED = 1, ST_SENDREC = 2, ST_RECVREC = 4, ST_SENDAPP = 8, ST_RECVAPP = 16;

class Conn {
  constructor(host, port, tls) {
    this.host = host; this.port = port; this.t0 = Date.now(); this.fd = -1;
    this.onData = null; this.onEnd = null; this.onError = null;
    this.closed = false;
    this.outq = [];          // pending raw bytes for the socket
    this.appq = [];          // pending plaintext for TLS
    this.waitWritable = false;
    this.sent = false;       // true once request bytes (plaintext) left this process
    const ips = /^\d+\.\d+\.\d+\.\d+$/.test(host) ? [host] : nx.resolve(host);
    this.fd = nx.tcpConnect(ips[0], port);
    this.tls = tls ? nx.tlsNew(host) : null;
    netLog(this, "connected");
    os.setReadHandler(this.fd, () => { try { this._readable(); } catch (e) { this._fail(e); } });
    if (this.tls) this._pump();
  }
  write(bytes) {
    if (this.closed) return;
    const u = toU8(bytes);
    if (this.tls) { this.appq.push(u); this._pump(); }
    else { this.outq.push(u); this._flush(); }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    os.setReadHandler(this.fd, null);
    os.setWriteHandler(this.fd, null);
    os.close(this.fd);
  }
  // An error before the caller sets onError (during the constructor or the first write) is kept
  // in pendingError, so that the caller can still report it.
  _fail(e) { if (this.closed) return; netLog(this, "error " + (e && (e.code || e.message))); this.close(); if (this.onError) this.onError(e); else this.pendingError = e; }
  _flush() {
    while (this.outq.length && !this.closed) {
      const u = this.outq[0];
      let n;
      try { n = nx.sockWrite(this.fd, u); } catch (e) { this._fail(e); return; }
      if (!this.tls && n > 0) this.sent = true;
      if (n < u.length) {
        this.outq[0] = u.subarray(n);
        if (!this.waitWritable) {
          this.waitWritable = true;
          os.setWriteHandler(this.fd, () => { os.setWriteHandler(this.fd, null); this.waitWritable = false; this._flush(); if (this.tls) this._pump(); });
        }
        return;
      }
      this.outq.shift();
    }
  }
  _readable() {
    if (this.closed) return;
    let d;
    try { d = nx.sockRead(this.fd, 16384); } catch (e) { this._fail(e); return; }
    if (d === undefined) return;
    netLog(this, d === null ? "read EOF" : "read " + d.byteLength);
    if (d === null) {
      if (this.tls) this._pump();
      const end = this.onEnd;
      this.close();
      end && end();
      return;
    }
    if (this.tls) {
      let u = new Uint8Array(d);
      while (u.length && !this.closed) {
        const n = nx.tlsPutRecords(this.tls, u);
        u = u.subarray(n);
        this._pump();
        if (n === 0) { if (nx.tlsState(this.tls) & ST_CLOSED) break; }
      }
    } else this.onData && this.onData(new Uint8Array(d));
  }
  _pump() {
    for (let guard = 0; guard < 10000 && !this.closed; guard++) {
      const st = nx.tlsState(this.tls);
      if (st & ST_CLOSED) {
        const err = nx.tlsError(this.tls);
        if (err) { this._fail(Object.assign(new Error(`TLS error ${err} (${this.host})`), { code: "ERR_TLS", tlsError: err })); return; }
        const end = this.onEnd; this.close(); end && end(); return;
      }
      let progress = false;
      if (st & ST_SENDREC) {
        const r = nx.tlsTakeRecords(this.tls);
        if (r) { this.outq.push(new Uint8Array(r)); this._flush(); progress = true; }
      }
      if ((st & ST_SENDAPP) && this.appq.length) {
        const u = this.appq[0];
        const n = nx.tlsWriteApp(this.tls, u);
        if (n > 0 && !this.sent) netLog(this, "handshake done, request sent");
        if (n > 0) this.sent = true;
        if (n >= u.length) this.appq.shift(); else this.appq[0] = u.subarray(n);
        progress = progress || n > 0;
      }
      if (st & ST_RECVAPP) {
        const a = nx.tlsReadApp(this.tls);
        if (a) { this.onData && this.onData(new Uint8Array(a)); progress = true; }
      }
      if (!progress) return;
    }
  }
}

// ---------- Headers ----------

export class Headers {
  #m = new Map();
  constructor(init) {
    if (!init) return;
    if (init instanceof Headers) for (const [k, v] of init) this.append(k, v);
    else if (Array.isArray(init) || typeof init[Symbol.iterator] === "function") for (const [k, v] of init) this.append(k, v);
    else for (const k of Object.keys(init)) if (init[k] !== undefined) this.append(k, init[k]);
  }
  append(k, v) { k = String(k).toLowerCase(); v = String(v).trim(); const cur = this.#m.get(k); this.#m.set(k, cur === undefined ? v : k === "set-cookie" ? cur + "\n" + v : cur + ", " + v); }
  set(k, v) { this.#m.set(String(k).toLowerCase(), String(v).trim()); }
  get(k) { const v = this.#m.get(String(k).toLowerCase()); return v === undefined ? null : v.replace(/\n/g, ", "); }
  getSetCookie() { const v = this.#m.get("set-cookie"); return v ? v.split("\n") : []; }
  has(k) { return this.#m.has(String(k).toLowerCase()); }
  delete(k) { this.#m.delete(String(k).toLowerCase()); }
  forEach(fn, t) { for (const [k, v] of this) fn.call(t, v, k, this); }
  *entries() { for (const k of [...this.#m.keys()].sort()) yield [k, this.get(k)]; }
  *keys() { for (const [k] of this.entries()) yield k; }
  *values() { for (const [, v] of this.entries()) yield v; }
  [Symbol.iterator]() { return this.entries(); }
  get [Symbol.toStringTag]() { return "Headers"; }
}

// ---------- Body ----------

async function readAllStream(stream) {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const u = toU8(value);
    parts.push(u); n += u.length;
  }
  const out = new Uint8Array(n); let p = 0;
  for (const u of parts) { out.set(u, p); p += u.length; }
  return out;
}

function bodyToStream(body) {
  if (body === null || body === undefined) return [null, null];
  if (body instanceof ReadableStream) return [body, null];
  let bytes, type = null;
  if (typeof body === "string") { bytes = utf8Encode(body); type = "text/plain;charset=UTF-8"; }
  else if (body instanceof URLSearchParams) { bytes = utf8Encode(body.toString()); type = "application/x-www-form-urlencoded;charset=UTF-8"; }
  else if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) bytes = toU8(body).slice();
  else if (typeof Blob !== "undefined" && body instanceof Blob) { bytes = body._bytes(); type = body.type || null; }
  else if (typeof body[Symbol.asyncIterator] === "function") {
    const it = body[Symbol.asyncIterator]();
    return [new ReadableStream({ async pull(c) { const { done, value } = await it.next(); if (done) c.close(); else c.enqueue(typeof value === "string" ? utf8Encode(value) : toU8(value)); } }), null];
  } else { bytes = utf8Encode(String(body)); type = "text/plain;charset=UTF-8"; }
  const b = bytes;
  return [new ReadableStream({ start(c) { if (b.length) c.enqueue(b); c.close(); } }), type, b];
}

class Body {
  _initBody(body) {
    const [s, type, bytes] = bodyToStream(body);
    this._stream = s; this._bodyType = type; this._bytes = bytes ?? null; this.bodyUsed = false;
  }
  get body() { return this._stream; }
  async _consume() {
    if (this.bodyUsed) throw new TypeError("Body has already been consumed.");
    this.bodyUsed = true;
    return readAllStream(this._stream);
  }
  async arrayBuffer() { const u = await this._consume(); return u.buffer.slice(u.byteOffset, u.byteOffset + u.length); }
  async bytes() { return await this._consume(); }
  async text() { return utf8Decode(await this._consume()); }
  async json() { return JSON.parse(await this.text()); }
  async blob() { return new Blob([await this._consume()], { type: this.headers.get("content-type") || "" }); }
  async formData() { throw new TypeError("formData() is not supported"); }
}

// ---------- Request / Response ----------

export class Request extends Body {
  constructor(input, init = {}) {
    super();
    if (input instanceof Request) {
      init = { method: input.method, headers: input.headers, body: input._stream, signal: input.signal, redirect: input.redirect, ...init };
      input = input.url;
    }
    this.url = String(input instanceof URL ? input.href : input);
    this.method = String(init.method || "GET").toUpperCase();
    this.headers = new Headers(init.headers);
    this.signal = init.signal || new AbortController().signal;
    this.redirect = init.redirect || "follow";
    this.credentials = init.credentials || "same-origin";
    this.mode = init.mode || "cors";
    this.cache = init.cache || "default";
    this.keepalive = !!init.keepalive;
    this.duplex = init.duplex;
    this._initBody(init.body);
    if (this._bodyType && !this.headers.has("content-type")) this.headers.set("content-type", this._bodyType);
  }
  clone() { return new Request(this); }
}

export class Response extends Body {
  constructor(body = null, init = {}) {
    super();
    this.status = init.status ?? 200;
    this.statusText = init.statusText ?? "";
    this.headers = new Headers(init.headers);
    this.type = "default";
    this.url = init.url || "";
    this.redirected = !!init._redirected;
    this._initBody(body);
    if (this._bodyType && !this.headers.has("content-type")) this.headers.set("content-type", this._bodyType);
  }
  get ok() { return this.status >= 200 && this.status < 300; }
  clone() {
    if (this.bodyUsed) throw new TypeError("Response body is already used");
    let b = null;
    if (this._stream) { const [a, c] = this._stream.tee(); this._stream = a; b = c; }
    const r = new Response(null, { status: this.status, statusText: this.statusText, headers: this.headers, url: this.url });
    r._stream = b;
    return r;
  }
  static json(data, init = {}) { return new Response(JSON.stringify(data), { ...init, headers: { "content-type": "application/json", ...(init.headers || {}) } }); }
  static error() { const r = new Response(null, { status: 0 }); r.type = "error"; return r; }
  static redirect(url, status = 302) { return new Response(null, { status, headers: { location: String(url) } }); }
}

// ---------- HTTP/1.1 exchange ----------

const IDEMPOTENT = new Set(["GET", "HEAD", "OPTIONS", "PUT", "DELETE"]);
const RETRY_CODES = new Set(["ECONNRESET", "EPIPE", "ECONNABORTED", "ETIMEDOUT", "ENOTCONN"]);
const RETRY_DELAYS = [250, 1000];

function httpExchange(req, url, bodyBytesOrStream) {
  return new Promise((resolve, reject) => {
    const tls = url.protocol === "https:";
    const port = Number(url.port) || (tls ? 443 : 80);
    let conn;
    const signal = req.signal;
    let settled = false;
    let controller = null;
    const abortErr = () => signal.reason ?? new DOMException("This operation was aborted", "AbortError");
    const onAbort = () => {
      if (conn) conn.close();
      if (!settled) { settled = true; reject(abortErr()); }
      else if (controller) { try { controller.error(abortErr()); } catch {} }
    };
    if (signal.aborted) { reject(abortErr()); return; }
    signal.addEventListener("abort", onAbort, { once: true });
    try { conn = new Conn(url.hostname, port, tls); }
    catch (e) {
      const err = new TypeError("fetch failed");
      err.cause = e;
      if (!e.code) e.code = "ECONNREFUSED";
      reject(err); return;
    }

    // Request head
    const h = new Headers(req.headers);
    if (!h.has("host")) h.set("host", url.host);
    if (!h.has("user-agent")) h.set("user-agent", "node");
    if (!h.has("accept")) h.set("accept", "*/*");
    h.set("accept-encoding", "identity");
    h.set("connection", "close");
    const streaming = bodyBytesOrStream && !(bodyBytesOrStream instanceof Uint8Array);
    if (bodyBytesOrStream instanceof Uint8Array) h.set("content-length", String(bodyBytesOrStream.length));
    else if (streaming) h.set("transfer-encoding", "chunked");
    else if (["POST", "PUT", "PATCH"].includes(req.method)) h.set("content-length", "0");
    let head = `${req.method} ${url.pathname}${url.search} HTTP/1.1\r\n`;
    for (const [k, v] of h) head += `${k}: ${v}\r\n`;
    conn.write(utf8Encode(head + "\r\n"));
    if (bodyBytesOrStream instanceof Uint8Array) { if (bodyBytesOrStream.length) conn.write(bodyBytesOrStream); }
    else if (streaming) {
      (async () => {
        const reader = bodyBytesOrStream.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const u = toU8(value);
          if (u.length) { conn.write(utf8Encode(u.length.toString(16) + "\r\n")); conn.write(u); conn.write(utf8Encode("\r\n")); }
        }
        conn.write(utf8Encode("0\r\n\r\n"));
      })().catch(e => conn._fail(e));
    }

    // Response parsing
    let buf = new Uint8Array(0);
    let state = "head";
    let remaining = -1, chunked = false, chunkLeft = 0, chunkState = "size";
    const append = u => { const m = new Uint8Array(buf.length + u.length); m.set(buf); m.set(u, buf.length); buf = m; };
    const findCRLF = (from = 0) => { for (let i = from; i + 1 < buf.length; i++) if (buf[i] === 13 && buf[i + 1] === 10) return i; return -1; };
    const emit = u => { if (u.length && controller) controller.enqueue(u.slice()); };
    const finishBody = () => {
      if (state === "done") return;
      state = "done";
      signal.removeEventListener("abort", onAbort);
      conn.close();
      if (controller) { try { controller.close(); } catch {} }
    };
    const body = new ReadableStream({ start(c) { controller = c; }, cancel() { conn.close(); signal.removeEventListener("abort", onAbort); } });

    const processBody = () => {
      if (!chunked) {
        if (remaining < 0) { emit(buf); buf = new Uint8Array(0); return; }
        const take = Math.min(remaining, buf.length);
        emit(buf.subarray(0, take)); buf = buf.subarray(take); remaining -= take;
        if (remaining === 0) finishBody();
        return;
      }
      for (;;) {
        if (chunkState === "size") {
          const i = findCRLF(); if (i < 0) return;
          const line = utf8Decode(buf.subarray(0, i)).split(";")[0].trim();
          buf = buf.subarray(i + 2);
          chunkLeft = parseInt(line, 16);
          if (!chunkLeft) { chunkState = "trailer"; continue; }
          chunkState = "data";
        } else if (chunkState === "data") {
          if (!buf.length) return;
          const take = Math.min(chunkLeft, buf.length);
          emit(buf.subarray(0, take)); buf = buf.subarray(take); chunkLeft -= take;
          if (chunkLeft === 0) chunkState = "crlf";
        } else if (chunkState === "crlf") {
          if (buf.length < 2) return;
          buf = buf.subarray(2); chunkState = "size";
        } else if (chunkState === "trailer") {
          const i = findCRLF(); if (i < 0) return;
          buf = buf.subarray(i + 2);
          if (i === 0) { finishBody(); return; }
        }
      }
    };

    conn.onData = u => {
      append(u);
      if (state === "head") {
        let end = -1;
        for (let i = 0; i + 3 < buf.length; i++) if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) { end = i; break; }
        if (end < 0) return;
        const lines = utf8Decode(buf.subarray(0, end)).split("\r\n");
        buf = buf.subarray(end + 4);
        const m = /^HTTP\/1\.[01] (\d{3}) ?(.*)$/.exec(lines[0]);
        if (!m) { conn._fail(new Error("bad HTTP status line: " + lines[0])); return; }
        const status = Number(m[1]);
        if (status === 100) { state = "head"; conn.onData(new Uint8Array(0)); return; }
        const rh = new Headers();
        for (const l of lines.slice(1)) { const k = l.indexOf(":"); if (k > 0) rh.append(l.slice(0, k).trim(), l.slice(k + 1).trim()); }
        chunked = /chunked/i.test(rh.get("transfer-encoding") || "");
        const cl = rh.get("content-length");
        remaining = chunked ? -1 : cl !== null ? Number(cl) : req.method === "HEAD" || status === 204 || status === 304 ? 0 : -1;
        state = "body";
        const res = new Response(null, { status, statusText: m[2], headers: rh, url: url.href });
        res._stream = body;
        settled = true;
        resolve(res);
        if (remaining === 0) { finishBody(); return; }
      }
      if (state === "body") processBody();
    };
    // A failure before any response byte can be retried: always if no request byte left
    // this process, else only for idempotent methods (see fetch()).
    const beforeResponse = () => state === "head" && buf.length === 0;
    const retryable = () => beforeResponse() && (!conn.sent || IDEMPOTENT.has(req.method));
    conn.onEnd = () => {
      if (state === "head") { if (!settled) { settled = true; reject(Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }), retryable: retryable() })); } return; }
      if (state === "body" && (chunked || remaining > 0)) {
        if (controller) { try { controller.error(Object.assign(new TypeError("terminated"), { cause: Object.assign(new Error("other side closed"), { code: "UND_ERR_SOCKET" }) })); } catch {} }
        state = "done";
        return;
      }
      finishBody();
    };
    conn.onError = e => {
      signal.removeEventListener("abort", onAbort);
      const err = Object.assign(new TypeError("fetch failed"), { cause: e });
      if (!settled) { settled = true; err.retryable = retryable(); reject(err); }
      else if (controller && state !== "done") { try { controller.error(err); } catch {} }
      state = "done";
    };
    if (conn.pendingError) conn.onError(conn.pendingError);
  });
}

export async function fetch(input, init = {}) {
  let req = new Request(input, init);
  let url = new URL(req.url);
  let bodyBytes = req._bytes;
  let bodyStream = bodyBytes ? null : req._stream;
  if (url.protocol === "data:") {
    const [meta, data] = url.href.slice(5).split(",");
    const bytes = /;base64$/.test(meta) ? Uint8Array.from(atob(data), c => c.charCodeAt(0)) : utf8Encode(decodeURIComponent(data));
    return new Response(bytes, { headers: { "content-type": meta.replace(/;base64$/, "") || "text/plain" } });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new TypeError("fetch failed: unsupported protocol " + url.protocol);
  for (let hops = 0; ; hops++) {
    let res;
    for (let attempt = 0; ; attempt++) {
      try { res = await httpExchange(req, url, bodyBytes ?? bodyStream); break; }
      catch (e) {
        // A reset or hang-up before any response byte: retry with a short delay (Node's undici
        // does the same for idempotent requests). A streamed body cannot be sent again.
        const again = e && e.retryable && RETRY_CODES.has(e.cause && e.cause.code) && !bodyStream && attempt < RETRY_DELAYS.length && !req.signal.aborted;
        if (!again) throw e;
        await new Promise(r => setTimeout(r, RETRY_DELAYS[attempt]));
      }
    }
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.has("location") && req.redirect !== "manual") {
      if (req.redirect === "error") throw new TypeError("fetch failed: redirect");
      if (hops >= 20) throw new TypeError("fetch failed: too many redirects");
      try { await res.body.cancel(); } catch {}
      const next = new URL(res.headers.get("location"), url);
      const method = res.status === 303 || ((res.status === 301 || res.status === 302) && req.method === "POST") ? "GET" : req.method;
      const headers = new Headers(req.headers);
      if (next.host !== url.host) headers.delete("authorization");
      if (method === "GET") { bodyBytes = null; bodyStream = null; headers.delete("content-type"); headers.delete("content-length"); }
      req = new Request(next.href, { method, headers, signal: req.signal, redirect: req.redirect });
      url = next;
      continue;
    }
    if (hops) res.redirected = true;
    return res;
  }
}

// ---------- Blob / File / FormData ----------

export class Blob {
  #parts;
  constructor(parts = [], opts = {}) {
    this.#parts = parts.map(p => (p instanceof Blob ? p._bytes() : typeof p === "string" ? utf8Encode(p) : toU8(p).slice()));
    this.type = (opts.type || "").toLowerCase();
  }
  _bytes() { const n = this.size; const out = new Uint8Array(n); let o = 0; for (const p of this.#parts) { out.set(p, o); o += p.length; } return out; }
  get size() { return this.#parts.reduce((a, p) => a + p.length, 0); }
  async arrayBuffer() { return this._bytes().buffer; }
  async bytes() { return this._bytes(); }
  async text() { return utf8Decode(this._bytes()); }
  slice(a = 0, b = this.size, type = "") { return new Blob([this._bytes().slice(a, b)], { type }); }
  stream() { const b = this._bytes(); return new ReadableStream({ start(c) { c.enqueue(b); c.close(); } }); }
  get [Symbol.toStringTag]() { return "Blob"; }
}
export class File extends Blob {
  constructor(parts, name, opts = {}) { super(parts, opts); this.name = name; this.lastModified = opts.lastModified ?? Date.now(); }
}
export class FormData {
  #e = [];
  append(k, v, f) { this.#e.push([k, v instanceof Blob && f ? new File([v], f) : v]); }
  set(k, v, f) { this.delete(k); this.append(k, v, f); }
  get(k) { const e = this.#e.find(x => x[0] === k); return e ? e[1] : null; }
  getAll(k) { return this.#e.filter(x => x[0] === k).map(x => x[1]); }
  has(k) { return this.#e.some(x => x[0] === k); }
  delete(k) { this.#e = this.#e.filter(x => x[0] !== k); }
  *entries() { yield* this.#e; }
  [Symbol.iterator]() { return this.entries(); }
}
