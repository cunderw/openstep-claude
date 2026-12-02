// globals.js: Node and web globals (process, Buffer, timers, URL, streams, fetch, crypto, console).
import { Buffer } from "buffer/index.js";
import * as WS from "web-streams-polyfill";
import process from "./process.js";
import * as timers from "./timers.js";
import { URL, URLSearchParams } from "./url.js";
import { fetch, Headers, Request, Response, Blob, File, FormData } from "./fetch.js";
import { webcrypto } from "./crypto.js";
import { format, inspect } from "./util.js";

const g = globalThis;
g.process = process;
g.Buffer = Buffer;
for (const k of ["setTimeout", "setInterval", "clearTimeout", "clearInterval", "setImmediate", "clearImmediate"]) g[k] = timers[k];
g.URL = URL;
g.URLSearchParams = URLSearchParams;
for (const k of ["ReadableStream", "WritableStream", "TransformStream", "ByteLengthQueuingStrategy", "CountQueuingStrategy",
  "ReadableStreamDefaultReader", "ReadableStreamBYOBReader", "ReadableStreamDefaultController", "ReadableByteStreamController",
  "WritableStreamDefaultWriter", "TransformStreamDefaultController"]) if (WS[k]) g[k] = WS[k];
// ReadableStream.from and async iteration (newer Node APIs).
if (!g.ReadableStream.from) g.ReadableStream.from = it => { const i = (it[Symbol.asyncIterator] || it[Symbol.iterator]).call(it); return new g.ReadableStream({ async pull(c) { const { done, value } = await i.next(); done ? c.close() : c.enqueue(value); } }); };
if (!g.ReadableStream.prototype[Symbol.asyncIterator]) {
  g.ReadableStream.prototype[Symbol.asyncIterator] = g.ReadableStream.prototype.values = async function* (opts = {}) {
    const r = this.getReader();
    try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } }
    finally { if (!opts.preventCancel) { try { await r.cancel(); } catch {} } r.releaseLock(); }
  };
}
class TextDecoderStream extends g.TransformStream {
  constructor(label = "utf-8", opts) { const d = new TextDecoder(label, opts); super({ transform(ch, c) { const s = d.decode(ch, { stream: true }); if (s) c.enqueue(s); }, flush(c) { const s = d.decode(); if (s) c.enqueue(s); } }); }
}
class TextEncoderStream extends g.TransformStream {
  constructor() { const e = new TextEncoder(); super({ transform(ch, c) { c.enqueue(e.encode(ch)); } }); }
}
g.TextDecoderStream = TextDecoderStream;
g.TextEncoderStream = TextEncoderStream;
Object.assign(g, { fetch, Headers, Request, Response, Blob, File, FormData });
Object.defineProperty(g, "crypto", { value: webcrypto, configurable: true, writable: true });
g.MessageChannel = class { constructor() { this.port1 = { postMessage() {}, close() {}, on() {}, unref() {} }; this.port2 = this.port1; } };
g.BroadcastChannel = class { postMessage() {} close() {} };
g.navigator = { userAgent: `Node.js/${process.versions.node.split(".")[0]}`, platform: "linux", language: "en-US", languages: ["en-US"], hardwareConcurrency: 1 };
const perf = g.performance;
if (perf) {
  perf.timeOrigin ??= Date.now() - perf.now();
  const marks = [];
  perf.mark ??= (name, o) => { const m = { name, entryType: "mark", startTime: perf.now(), duration: 0, detail: o && o.detail }; marks.push(m); return m; };
  perf.measure ??= (name, a, b) => ({ name, entryType: "measure", startTime: 0, duration: 0 });
  perf.getEntriesByName ??= n => marks.filter(m => m.name === n);
  perf.getEntriesByType ??= t => marks.filter(m => m.entryType === t);
  perf.getEntries ??= () => marks.slice();
  perf.clearMarks ??= () => { marks.length = 0; };
  perf.clearMeasures ??= () => {};
  perf.eventLoopUtilization ??= () => ({ idle: 0, active: 0, utilization: 0 });
  perf.toJSON ??= () => ({ timeOrigin: perf.timeOrigin });
}

// console writes through process.stdout/stderr.
const counts = new Map(), timersMap = new Map();
let groupIndent = "";
const out = (stream, args) => { const s = format(...args); process[stream].write(groupIndent ? s.replace(/^/gm, groupIndent) + "\n" : s + "\n"); };
g.console = {
  log: (...a) => out("stdout", a), info: (...a) => out("stdout", a), debug: (...a) => out("stdout", a),
  warn: (...a) => out("stderr", a), error: (...a) => out("stderr", a), trace: (...a) => out("stderr", ["Trace:", ...a, "\n" + new Error().stack]),
  dir: (o, opts) => process.stdout.write(inspect(o, opts) + "\n"), dirxml: (...a) => out("stdout", a),
  table: d => out("stdout", [d]), assert: (v, ...a) => { if (!v) out("stderr", ["Assertion failed:", ...a]); },
  count: (l = "default") => { counts.set(l, (counts.get(l) || 0) + 1); out("stdout", [`${l}: ${counts.get(l)}`]); }, countReset: (l = "default") => counts.delete(l),
  time: (l = "default") => timersMap.set(l, perf.now()), timeEnd: (l = "default") => { out("stdout", [`${l}: ${(perf.now() - (timersMap.get(l) || 0)).toFixed(3)}ms`]); timersMap.delete(l); },
  timeLog: (l = "default", ...a) => out("stdout", [`${l}: ${(perf.now() - (timersMap.get(l) || 0)).toFixed(3)}ms`, ...a]),
  group: (...a) => { if (a.length) out("stdout", a); groupIndent += "  "; }, groupCollapsed: (...a) => { if (a.length) out("stdout", a); groupIndent += "  "; }, groupEnd: () => { groupIndent = groupIndent.slice(2); },
  clear: () => {}, profile: () => {}, profileEnd: () => {}, timeStamp: () => {},
};
