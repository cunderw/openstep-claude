// stubs.js: Node modules that cli.js imports but that have no working implementation here.
import { EventEmitter } from "./events.js";
import * as nx from "nx";
const notSupported = name => () => { const e = new Error(`${name} is not supported on OPENSTEP`); e.code = "ERR_NOT_SUPPORTED"; throw e; };

// zlib: requests send Accept-Encoding: identity, so no decompression is needed.
export const zlib = {
  constants: { Z_NO_FLUSH: 0, Z_SYNC_FLUSH: 2, Z_FULL_FLUSH: 3, Z_FINISH: 4, BROTLI_OPERATION_FLUSH: 1, BROTLI_OPERATION_FINISH: 2, BROTLI_DECODE: 0 },
  createGunzip: notSupported("zlib.createGunzip"), createInflate: notSupported("zlib.createInflate"), createInflateRaw: notSupported("zlib.createInflateRaw"),
  createBrotliDecompress: notSupported("zlib.createBrotliDecompress"), createGzip: notSupported("zlib.createGzip"), createDeflate: notSupported("zlib.createDeflate"),
  createUnzip: notSupported("zlib.createUnzip"), createBrotliCompress: notSupported("zlib.createBrotliCompress"),
  gunzipSync: notSupported("zlib.gunzipSync"), gzipSync: notSupported("zlib.gzipSync"), inflateSync: notSupported("zlib.inflateSync"),
  deflateSync: notSupported("zlib.deflateSync"), inflateRawSync: notSupported("zlib.inflateRawSync"), deflateRawSync: notSupported("zlib.deflateRawSync"),
  brotliDecompressSync: notSupported("zlib.brotliDecompressSync"), brotliCompressSync: notSupported("zlib.brotliCompressSync"),
  gunzip: notSupported("zlib.gunzip"), gzip: notSupported("zlib.gzip"), unzipSync: notSupported("zlib.unzipSync"),
  // Classes: modules call util.inherits(X, zlib.Inflate) at load time (pngjs in the REPL). A missing class
  // made the REPL module fail to load, and the UI stopped after the setup screens.
  ...Object.fromEntries(["Inflate", "Deflate", "InflateRaw", "DeflateRaw", "Gunzip", "Gzip", "Unzip", "BrotliCompress", "BrotliDecompress"]
    .map(n => [n, function () { notSupported("zlib." + n)(); }])),
  crc32: (data, v = 0) => { let c = ~v; const u = typeof data === "string" ? new TextEncoder().encode(data) : data; for (const b of u) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; },
};

class BlockList { addAddress() {} addRange() {} addSubnet() {} check() { return false; } get rules() { return []; } }
class Socket extends EventEmitter {
  constructor() { super(); this.destroyed = false; }
  connect() { queueMicrotask(() => this.emit("error", Object.assign(new Error("net.Socket is not supported"), { code: "ECONNREFUSED" }))); return this; }
  setNoDelay() { return this; } setKeepAlive() { return this; } setTimeout() { return this; } ref() { return this; } unref() { return this; }
  write() { return false; } end() { return this; } destroy() { this.destroyed = true; return this; }
}
class Server extends EventEmitter {
  listen() { queueMicrotask(() => this.emit("error", Object.assign(new Error("listen is not supported"), { code: "EACCES" }))); return this; }
  close(cb) { cb && cb(); return this; } address() { return null; } ref() { return this; } unref() { return this; }
}
export const net = {
  BlockList, Socket, Server, Stream: Socket,
  createConnection: () => new Socket().connect(), connect: () => new Socket().connect(), createServer: () => new Server(),
  isIP: s => (/^\d+\.\d+\.\d+\.\d+$/.test(s) ? 4 : /:/.test(s) ? 6 : 0), isIPv4: s => /^\d+\.\d+\.\d+\.\d+$/.test(s), isIPv6: s => /:/.test(s),
  SocketAddress: class { constructor(o) { Object.assign(this, o); } },
  getDefaultAutoSelectFamily: () => false, setDefaultAutoSelectFamily() {},
};

class Agent extends EventEmitter { constructor(o) { super(); this.options = o || {}; } destroy() {} }
const httpLike = proto => ({
  Agent, globalAgent: new Agent(), METHODS: ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"], STATUS_CODES: { 200: "OK", 404: "Not Found", 500: "Internal Server Error" },
  request: notSupported(proto + ".request"), get: notSupported(proto + ".get"), createServer: () => new Server(), Server,
  IncomingMessage: class extends EventEmitter {}, ServerResponse: class extends EventEmitter {}, ClientRequest: class extends EventEmitter {},
  OutgoingMessage: class extends EventEmitter {}, validateHeaderName() {}, validateHeaderValue() {}, maxHeaderSize: 16384,
});
export const http = httpLike("http");
export const https = httpLike("https");
export const http2 = { connect: notSupported("http2.connect"), constants: {}, createServer: () => new Server() };
export const tls = { connect: notSupported("tls.connect"), createSecureContext: () => ({}), rootCertificates: [], DEFAULT_MIN_VERSION: "TLSv1.2", DEFAULT_MAX_VERSION: "TLSv1.3", TLSSocket: Socket, checkServerIdentity: () => undefined };

export const dns = {
  lookup(host, opts, cb) {
    if (typeof opts === "function") { cb = opts; opts = {}; }
    try { const a = nx.resolve(host); setTimeout(() => (opts && opts.all ? cb(null, a.map(address => ({ address, family: 4 }))) : cb(null, a[0], 4)), 0); }
    catch (e) { setTimeout(() => cb(Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND", hostname: host })), 0); }
  },
  resolve4(host, cb) { try { const a = nx.resolve(host); setTimeout(() => cb(null, a), 0); } catch (e) { setTimeout(() => cb(Object.assign(e, { code: "ENOTFOUND" })), 0); } },
  setDefaultResultOrder() {}, getDefaultResultOrder: () => "ipv4first", setServers() {}, getServers: () => [],
};
dns.promises = { lookup: (h, o) => new Promise((res, rej) => dns.lookup(h, o || {}, (e, a, f) => (e ? rej(e) : res(o && o.all ? a : { address: a, family: f })))), resolve4: h => new Promise((res, rej) => dns.resolve4(h, (e, a) => (e ? rej(e) : res(a)))) };

export const worker_threads = { isMainThread: true, parentPort: null, workerData: null, threadId: 0, Worker: class { constructor() { throw new Error("worker_threads are not supported"); } }, MessageChannel: class {}, MessagePort: class {}, resourceLimits: {}, SHARE_ENV: Symbol("SHARE_ENV"), markAsUntransferable() {}, setEnvironmentData() {}, getEnvironmentData() {} };
export const vm = {
  runInThisContext: code => (0, eval)(code), runInNewContext: (code, ctx = {}) => new Function(...Object.keys(ctx), "return eval(" + JSON.stringify(code) + ")")(...Object.values(ctx)),
  createContext: o => o || {}, isContext: () => true, Script: class { constructor(c) { this.c = c; } runInThisContext() { return (0, eval)(this.c); } runInNewContext(ctx) { return vm.runInNewContext(this.c, ctx); } },
  compileFunction: (code, params = []) => new Function(...params, code), constants: {},
};
const assertFn = (v, m) => { if (!v) throw Object.assign(new Error(m || "Assertion failed"), { code: "ERR_ASSERTION", name: "AssertionError" }); };
Object.assign(assertFn, {
  ok: assertFn, equal: (a, b, m) => assertFn(a == b, m), strictEqual: (a, b, m) => assertFn(Object.is(a, b), m || `Expected ${a} to equal ${b}`),
  notStrictEqual: (a, b, m) => assertFn(!Object.is(a, b), m), deepEqual: (a, b, m) => assertFn(JSON.stringify(a) === JSON.stringify(b), m),
  deepStrictEqual: (a, b, m) => assertFn(JSON.stringify(a) === JSON.stringify(b), m), notEqual: (a, b, m) => assertFn(a != b, m), fail: m => assertFn(false, m),
  throws: (fn, e, m) => { try { fn(); } catch { return; } assertFn(false, m || "Missing expected exception"); }, AssertionError: class extends Error {},
  match: (s, re, m) => assertFn(re.test(s), m), rejects: async fn => { try { await (typeof fn === "function" ? fn() : fn); } catch { return; } assertFn(false, "Missing expected rejection"); },
});
assertFn.strict = assertFn;
export const assert = assertFn;
export const inspector = { url: () => undefined, open() {}, close() {}, Session: class extends EventEmitter { connect() {} post() {} disconnect() {} }, console: globalThis.console };
export const v8 = { getHeapStatistics: () => ({ total_heap_size: 48e6, used_heap_size: 32e6, heap_size_limit: 512e6, total_available_size: 400e6 }), getHeapSpaceStatistics: () => [], setFlagsFromString() {}, serialize: v => new TextEncoder().encode(JSON.stringify(v)), deserialize: b => JSON.parse(new TextDecoder().decode(b)), writeHeapSnapshot: notSupported("v8.writeHeapSnapshot"), getHeapSnapshot: notSupported("v8.getHeapSnapshot"), cachedDataVersionTag: () => 0 };
export const perf_hooks = { performance: globalThis.performance, PerformanceObserver: class { observe() {} disconnect() {} }, monitorEventLoopDelay: () => ({ enable() {}, disable() {}, percentile: () => 0, mean: 0, max: 0, min: 0, reset() {} }), createHistogram: () => ({ record() {}, percentile: () => 0 }), constants: {} };
export const querystring = {
  parse: s => Object.fromEntries(new URLSearchParams(s)), stringify: o => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? v.map(x => [k, x]) : [[k, v]]))).toString(),
  escape: encodeURIComponent, unescape: decodeURIComponent,
};
querystring.decode = querystring.parse; querystring.encode = querystring.stringify;
export const diagnostics_channel = { channel: () => ({ hasSubscribers: false, publish() {}, subscribe() {}, unsubscribe() {} }), hasSubscribers: () => false, subscribe() {}, unsubscribe() {}, tracingChannel: () => ({ hasSubscribers: false, traceSync: (f, c, t, ...a) => f.apply(t, a), tracePromise: (f, c, t, ...a) => f.apply(t, a), subscribe() {}, unsubscribe() {} }) };
export const punycode = { toASCII: s => s, toUnicode: s => s, encode: s => s, decode: s => s };
export const cluster = { isPrimary: true, isMaster: true, isWorker: false, workers: {}, fork: notSupported("cluster.fork"), on() {} };
export const constants = {};
export const domain = { create: () => ({ run: f => f(), on() {}, add() {}, remove() {} }) };
export const sqlite = {};
export const test = {};
export const trace_events = { createTracing: () => ({ enable() {}, disable() {} }) };
export const wasi = {};
