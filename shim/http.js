// http.js: Node `http`/`https` subset. createServer works (HTTP/1.0-style, one request per
// connection); outgoing requests are not supported (cli.js uses fetch).
import * as nx from "nx";
import { EventEmitter } from "./events.js";
import { Readable } from "readable-stream/lib/ours/browser.js";
import { Buffer } from "buffer/index.js";
import { os, utf8Decode, utf8Encode } from "./core.js";

export const STATUS_CODES = { 200: "OK", 201: "Created", 204: "No Content", 301: "Moved Permanently", 302: "Found", 304: "Not Modified", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 500: "Internal Server Error", 502: "Bad Gateway", 503: "Service Unavailable" };
export const METHODS = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"];

function sendAll(fd, bytes) {
  let off = 0, spins = 0;
  while (off < bytes.length) {
    const n = nx.sockWrite(fd, bytes.subarray(off));
    if (n === 0) { if (++spins > 2000) break; os.sleep(5); continue; }
    off += n;
  }
}

export class IncomingMessage extends Readable {
  constructor(sock) { super({ read() {} }); this.socket = sock; this.connection = sock; this.headers = {}; this.rawHeaders = []; this.httpVersion = "1.1"; }
}

export class ServerResponse extends EventEmitter {
  constructor(fd, req) {
    super();
    this._fd = fd; this.req = req; this.statusCode = 200; this.statusMessage = undefined;
    this._headers = {}; this.headersSent = false; this.finished = false; this.writableEnded = false; this._chunks = [];
    this.socket = req.socket;
  }
  setHeader(k, v) { this._headers[k.toLowerCase()] = [k, v]; return this; }
  getHeader(k) { const h = this._headers[k.toLowerCase()]; return h && h[1]; }
  getHeaders() { return Object.fromEntries(Object.values(this._headers).map(([k, v]) => [k.toLowerCase(), v])); }
  hasHeader(k) { return k.toLowerCase() in this._headers; }
  removeHeader(k) { delete this._headers[k.toLowerCase()]; }
  writeHead(code, msg, headers) {
    if (typeof msg === "object") { headers = msg; msg = undefined; }
    this.statusCode = code; if (msg) this.statusMessage = msg;
    if (headers) for (const [k, v] of Array.isArray(headers) ? headers : Object.entries(headers)) this.setHeader(k, v);
    return this;
  }
  flushHeaders() {}
  write(chunk, enc, cb) {
    if (typeof enc === "function") cb = enc;
    this._chunks.push(typeof chunk === "string" ? utf8Encode(chunk) : new Uint8Array(chunk));
    cb && queueMicrotask(cb);
    return true;
  }
  end(chunk, enc, cb) {
    if (typeof chunk === "function") { cb = chunk; chunk = undefined; }
    if (typeof enc === "function") { cb = enc; }
    if (this.finished) return this;
    if (chunk !== undefined && chunk !== null) this.write(chunk);
    const body = Buffer.concat(this._chunks.map(c => Buffer.from(c)));
    if (!this.hasHeader("content-length")) this.setHeader("Content-Length", body.length);
    this.setHeader("Connection", "close");
    let head = `HTTP/1.1 ${this.statusCode} ${this.statusMessage || STATUS_CODES[this.statusCode] || ""}\r\n`;
    for (const [k, v] of Object.values(this._headers)) for (const x of [].concat(v)) head += `${k}: ${x}\r\n`;
    try { sendAll(this._fd, utf8Encode(head + "\r\n")); if (this.req.method !== "HEAD") sendAll(this._fd, new Uint8Array(body)); } catch {}
    os.setReadHandler(this._fd, null);
    os.close(this._fd);
    this.headersSent = this.finished = this.writableEnded = true;
    queueMicrotask(() => { this.emit("finish"); this.emit("close"); cb && cb(); });
    return this;
  }
}

export class Server extends EventEmitter {
  constructor(opts, handler) {
    super();
    if (typeof opts === "function") handler = opts;
    if (handler) this.on("request", handler);
    this._fd = -1; this._port = 0; this._host = "127.0.0.1"; this.listening = false;
  }
  listen(...args) {
    let port = 0, host = "127.0.0.1", cb;
    for (const a of args) {
      if (typeof a === "function") cb = a;
      else if (typeof a === "number" || /^\d+$/.test(a)) port = Number(a);
      else if (typeof a === "string") host = a === "localhost" ? "127.0.0.1" : a;
      else if (a && typeof a === "object") { port = a.port ?? port; host = a.host === "localhost" || !a.host ? host : a.host; }
    }
    if (cb) this.once("listening", cb);
    try {
      const [fd, p] = nx.tcpListen(host === "::" || host === "0.0.0.0" ? "0.0.0.0" : host, port);
      this._fd = fd; this._port = p; this._host = host; this.listening = true;
      os.setReadHandler(fd, () => this._accept());
      queueMicrotask(() => this.emit("listening"));
    } catch (e) {
      queueMicrotask(() => this.emit("error", Object.assign(e, { code: "EADDRINUSE" })));
    }
    return this;
  }
  _accept() {
    const c = nx.accept(this._fd);
    if (c < 0) return;
    let buf = new Uint8Array(0);
    os.setReadHandler(c, () => {
      let d;
      try { d = nx.sockRead(c, 16384); } catch { os.setReadHandler(c, null); os.close(c); return; }  // e.g. ECONNRESET
      if (d === undefined) return;
      if (d === null) { os.setReadHandler(c, null); os.close(c); return; }
      const m = new Uint8Array(buf.length + d.byteLength); m.set(buf); m.set(new Uint8Array(d), buf.length); buf = m;
      let end = -1;
      for (let i = 0; i + 3 < buf.length; i++) if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) { end = i; break; }
      if (end < 0) return;
      os.setReadHandler(c, null);
      const lines = utf8Decode(buf.subarray(0, end)).split("\r\n");
      const [method, url] = lines[0].split(" ");
      const sock = { remoteAddress: "127.0.0.1", remotePort: 0, localPort: this._port, destroy: () => os.close(c), setTimeout() {}, on() {}, end() {} };
      const req = new IncomingMessage(sock);
      req.method = method; req.url = url;
      for (const l of lines.slice(1)) { const k = l.indexOf(":"); if (k > 0) { const name = l.slice(0, k).trim(); const v = l.slice(k + 1).trim(); req.headers[name.toLowerCase()] = v; req.rawHeaders.push(name, v); } }
      const rest = buf.subarray(end + 4);
      if (rest.length) req.push(Buffer.from(rest));
      req.push(null);
      const res = new ServerResponse(c, req);
      this.emit("request", req, res);
    });
  }
  address() { return this.listening ? { port: this._port, address: this._host, family: "IPv4" } : null; }
  close(cb) {
    if (this._fd >= 0) { os.setReadHandler(this._fd, null); os.close(this._fd); this._fd = -1; }
    this.listening = false;
    queueMicrotask(() => { this.emit("close"); cb && cb(); });
    return this;
  }
  closeAllConnections() {}
  closeIdleConnections() {}
  setTimeout() { return this; }
  ref() { return this; }
  unref() { return this; }
}

export function createServer(opts, handler) { return new Server(opts, handler); }
export class Agent extends EventEmitter { constructor(o) { super(); this.options = o || {}; } destroy() {} }
export const globalAgent = new Agent();
const unsupported = () => { throw Object.assign(new Error("http.request is not supported; use fetch"), { code: "ERR_NOT_SUPPORTED" }); };
export const request = unsupported, get = unsupported;
export class ClientRequest extends EventEmitter {}
export class OutgoingMessage extends EventEmitter {}
export function validateHeaderName() {}
export function validateHeaderValue() {}
export const maxHeaderSize = 16384;
export default { STATUS_CODES, METHODS, IncomingMessage, ServerResponse, Server, createServer, Agent, globalAgent, request, get, ClientRequest, OutgoingMessage, validateHeaderName, validateHeaderValue, maxHeaderSize };
