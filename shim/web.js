// web.js: web platform globals (TextEncoder, events, AbortController, structuredClone, Intl subset).
import { utf8Encode, utf8Decode, os } from "./core.js";

// ---------- TextEncoder / TextDecoder ----------

export class TextEncoder {
  get encoding() { return "utf-8"; }
  encode(s = "") { return utf8Encode(s); }
  encodeInto(s, dest) {
    const u = utf8Encode(s);
    const n = Math.min(u.length, dest.length);
    dest.set(u.subarray(0, n));
    return { read: s.length, written: n };
  }
}

export class TextDecoder {
  #enc; #pending = null; #ignoreBOM; #bomSeen = false;
  constructor(label = "utf-8", opts = {}) {
    const l = String(label).toLowerCase().replace(/_/g, "-");
    this.#enc = l === "utf8" || l === "unicode-1-1-utf-8" ? "utf-8" : l === "utf-16" ? "utf-16le" : l === "ascii" || l === "iso-8859-1" || l === "latin1" ? "latin1" : l;
    if (!["utf-8", "utf-16le", "latin1"].includes(this.#enc)) throw new RangeError(`The "${label}" encoding is not supported`);
    this.fatal = !!opts.fatal;
    this.#ignoreBOM = !!opts.ignoreBOM;
  }
  get encoding() { return this.#enc === "latin1" ? "windows-1252" : this.#enc; }
  get ignoreBOM() { return this.#ignoreBOM; }
  decode(input, opts = {}) {
    let b = input === undefined ? new Uint8Array(0) : input instanceof Uint8Array ? input : ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
    if (this.#pending) { const m = new Uint8Array(this.#pending.length + b.length); m.set(this.#pending); m.set(b, this.#pending.length); b = m; this.#pending = null; }
    const stream = !!opts.stream;
    let s;
    if (this.#enc === "utf-8") {
      const [str, used] = utf8Decode(b, true);
      s = str;
      if (used < b.length) {
        if (stream) this.#pending = b.slice(used);
        else s += "�";
      }
    } else if (this.#enc === "utf-16le") {
      const n = b.length & ~1;
      const codes = [];
      for (let i = 0; i < n; i += 2) codes.push(b[i] | (b[i + 1] << 8));
      s = ""; for (let i = 0; i < codes.length; i += 8192) s += String.fromCharCode.apply(null, codes.slice(i, i + 8192));
      if (n < b.length && stream) this.#pending = b.slice(n);
    } else {
      s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    }
    if (!this.#ignoreBOM && !this.#bomSeen && s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    if (s.length) this.#bomSeen = true;
    if (!stream) this.#bomSeen = false;
    return s;
  }
}

// ---------- Event / EventTarget ----------

export class Event {
  #stop = false;
  constructor(type, init = {}) {
    this.type = String(type);
    this.bubbles = !!init.bubbles;
    this.cancelable = !!init.cancelable;
    this.composed = !!init.composed;
    this.defaultPrevented = false;
    this.timeStamp = performance.now();
    this.target = null;
    this.currentTarget = null;
    this.isTrusted = false;
  }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
  stopPropagation() {}
  stopImmediatePropagation() { this.#stop = true; }
  get _stopped() { return this.#stop; }
  composedPath() { return this.target ? [this.target] : []; }
}

export class CustomEvent extends Event {
  constructor(type, init = {}) { super(type, init); this.detail = init.detail ?? null; }
}

const kListeners = Symbol("listeners");

export class EventTarget {
  constructor() { Object.defineProperty(this, kListeners, { value: new Map(), enumerable: false }); }
  addEventListener(type, fn, opts) {
    if (!fn) return;
    if (!this[kListeners]) Object.defineProperty(this, kListeners, { value: new Map(), enumerable: false });
    const once = typeof opts === "object" && opts !== null && !!opts.once;
    const signal = typeof opts === "object" && opts !== null ? opts.signal : undefined;
    let list = this[kListeners].get(type);
    if (!list) this[kListeners].set(type, (list = []));
    if (list.some(l => l.fn === fn)) return;
    const entry = { fn, once };
    list.push(entry);
    if (signal) signal.addEventListener("abort", () => this.removeEventListener(type, fn), { once: true });
  }
  removeEventListener(type, fn) {
    const list = this[kListeners] && this[kListeners].get(type);
    if (!list) return;
    const i = list.findIndex(l => l.fn === fn);
    if (i >= 0) list.splice(i, 1);
  }
  dispatchEvent(ev) {
    try { ev.target = this; ev.currentTarget = this; } catch {}
    const handler = this["on" + ev.type];
    const list = ((this[kListeners] && this[kListeners].get(ev.type)) || []).slice();
    if (typeof handler === "function") list.unshift({ fn: handler, once: false, prop: true });
    for (const l of list) {
      if (l.once) this.removeEventListener(ev.type, l.fn);
      try {
        if (typeof l.fn === "function") l.fn.call(this, ev);
        else if (l.fn && typeof l.fn.handleEvent === "function") l.fn.handleEvent(ev);
      } catch (e) { queueMicrotask(() => { throw e; }); }
      if (ev._stopped) break;
    }
    return !ev.defaultPrevented;
  }
}

// ---------- AbortController / AbortSignal ----------

function abortError(reason) {
  if (reason !== undefined) return reason;
  const e = new DOMException("This operation was aborted", "AbortError");
  return e;
}

export class AbortSignal extends EventTarget {
  constructor() { super(); this.aborted = false; this.reason = undefined; this.onabort = null; }
  throwIfAborted() { if (this.aborted) throw this.reason; }
  _abort(reason) {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = abortError(reason);
    this.dispatchEvent(new Event("abort"));
  }
  static abort(reason) { const s = new AbortSignal(); s._abort(reason); return s; }
  static timeout(ms) {
    const s = new AbortSignal();
    const t = setTimeout(() => s._abort(new DOMException("The operation was aborted due to timeout", "TimeoutError")), ms);
    if (t && t.unref) t.unref();
    return s;
  }
  static any(signals) {
    const s = new AbortSignal();
    for (const x of signals) {
      if (x.aborted) { s._abort(x.reason); return s; }
      x.addEventListener("abort", () => s._abort(x.reason), { once: true });
    }
    return s;
  }
}

export class AbortController {
  constructor() { this.signal = new AbortSignal(); }
  abort(reason) { this.signal._abort(reason); }
}

// ---------- structuredClone ----------

export function structuredClone(value, _opts) {
  const seen = new Map();
  const clone = v => {
    if (v === null || typeof v !== "object") {
      if (typeof v === "function" || typeof v === "symbol") throw new DOMException("could not be cloned", "DataCloneError");
      return v;
    }
    if (seen.has(v)) return seen.get(v);
    let out;
    if (Array.isArray(v)) { out = []; seen.set(v, out); for (let i = 0; i < v.length; i++) out[i] = clone(v[i]); return out; }
    if (v instanceof Date) return new Date(v.getTime());
    if (v instanceof RegExp) return new RegExp(v.source, v.flags);
    if (v instanceof Map) { out = new Map(); seen.set(v, out); for (const [k, x] of v) out.set(clone(k), clone(x)); return out; }
    if (v instanceof Set) { out = new Set(); seen.set(v, out); for (const x of v) out.add(clone(x)); return out; }
    if (v instanceof ArrayBuffer) return v.slice(0);
    if (ArrayBuffer.isView(v)) return new v.constructor(v);
    if (v instanceof Error) { out = new (v.constructor)(v.message); out.stack = v.stack; if ("cause" in v) out.cause = clone(v.cause); return out; }
    out = {};
    seen.set(v, out);
    for (const k of Object.keys(v)) out[k] = clone(v[k]);
    return out;
  };
  return clone(value);
}

// ---------- Intl subset ----------

const isMark = cp => (cp >= 0x300 && cp <= 0x36f) || (cp >= 0x1ab0 && cp <= 0x1aff) || (cp >= 0x1dc0 && cp <= 0x1dff) ||
  (cp >= 0x20d0 && cp <= 0x20ff) || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xfe20 && cp <= 0xfe2f) ||
  (cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0xe0020 && cp <= 0xe007f) || cp === 0x200d;
const isRegional = cp => cp >= 0x1f1e6 && cp <= 0x1f1ff;

class Segmenter {
  #gran;
  constructor(locale, opts = {}) { this.#gran = opts.granularity || "grapheme"; }
  resolvedOptions() { return { locale: "en-US", granularity: this.#gran }; }
  segment(str) {
    str = String(str);
    const gran = this.#gran;
    const segs = [];
    if (gran === "grapheme") {
      let i = 0;
      while (i < str.length) {
        const start = i;
        let cp = str.codePointAt(i);
        i += cp > 0xffff ? 2 : 1;
        if (cp === 0x0d && str.charCodeAt(i) === 0x0a) i++;
        else if (isRegional(cp) && i < str.length && isRegional(str.codePointAt(i))) i += 2;
        for (;;) {
          if (i >= str.length) break;
          const n = str.codePointAt(i);
          if (isMark(n)) {
            i += n > 0xffff ? 2 : 1;
            if (n === 0x200d && i < str.length) { const m = str.codePointAt(i); i += m > 0xffff ? 2 : 1; }
          } else break;
        }
        segs.push({ segment: str.slice(start, i), index: start, input: str });
      }
    } else if (gran === "word") {
      const re = /[\p{L}\p{N}_'’]+|\s+|[^\p{L}\p{N}_\s]/gu;
      let m;
      while ((m = re.exec(str))) segs.push({ segment: m[0], index: m.index, input: str, isWordLike: /[\p{L}\p{N}]/u.test(m[0]) });
    } else {
      const re = /[^.!?]+[.!?]*\s*/g;
      let m;
      while ((m = re.exec(str))) { if (!m[0]) break; segs.push({ segment: m[0], index: m.index, input: str }); }
    }
    const res = {
      [Symbol.iterator]() { return segs[Symbol.iterator](); },
      containing(idx = 0) { return segs.find(s => idx >= s.index && idx < s.index + s.segment.length); },
    };
    return res;
  }
  static supportedLocalesOf() { return ["en-US"]; }
}

// Local time zone: $TZ, else the target of the zoneinfo "localtime" link (OPENSTEP: /etc/zoneinfo/localtime
// -> US/Central), else the current UTC offset as an Etc/GMT zone, else UTC.
let localZone;
function localTimeZone() {
  if (localZone) return localZone;
  const tz = globalThis.process?.env?.TZ;
  if (tz) return (localZone = tz.replace(/^:/, ""));
  for (const p of ["/etc/localtime", "/etc/zoneinfo/localtime"]) {
    try {
      const [t, err] = os.readlink(p);
      if (!err && t) return (localZone = t.replace(/^.*zoneinfo\//, ""));
    } catch {}
  }
  const h = new Date().getTimezoneOffset() / 60;
  return (localZone = Number.isInteger(h) && h !== 0 ? `Etc/GMT${h > 0 ? "+" : "-"}${Math.abs(h)}` : "UTC");
}

class DateTimeFormat {
  constructor(locale, opts = {}) { this.opts = opts; }
  resolvedOptions() { return { locale: "en-US", calendar: "gregory", numberingSystem: "latn", timeZone: localTimeZone(), ...this.opts }; }
  format(d = new Date()) { return new Date(d).toLocaleString(); }
  formatToParts(d = new Date()) { return [{ type: "literal", value: this.format(d) }]; }
  static supportedLocalesOf() { return ["en-US"]; }
}

class NumberFormat {
  constructor(locale, opts = {}) { this.opts = opts; }
  resolvedOptions() { return { locale: "en-US", numberingSystem: "latn", ...this.opts }; }
  format(n) {
    const o = this.opts;
    let v = Number(n);
    if (o.style === "percent") v *= 100;
    let s;
    if (o.notation === "compact") {
      const a = Math.abs(v);
      const [d, suf] = a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""];
      const x = v / d;
      s = (Math.abs(x) < 10 && suf ? x.toFixed(1).replace(/\.0$/, "") : Math.round(x).toString()) + suf;
    } else {
      const max = o.maximumFractionDigits ?? (o.style === "currency" ? 2 : 3);
      const min = o.minimumFractionDigits ?? (o.style === "currency" ? 2 : 0);
      s = v.toFixed(max);
      if (s.includes(".")) { s = s.replace(/0+$/, ""); const frac = s.split(".")[1] || ""; if (frac.length < min) s = s.replace(/\.?$/, ".") + "0".repeat(min - frac.length); s = s.replace(/\.$/, ""); }
      if (o.useGrouping !== false) { const [i, f] = s.split("."); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? "." + f : ""); }
    }
    if (o.style === "percent") s += "%";
    if (o.style === "currency") s = (o.currency === "USD" || !o.currency ? "$" : o.currency + " ") + s;
    return s;
  }
  formatToParts(n) { return [{ type: "literal", value: this.format(n) }]; }
  static supportedLocalesOf() { return ["en-US"]; }
}

class Collator {
  constructor(locale, opts = {}) { this.opts = opts; }
  compare(a, b) {
    a = String(a); b = String(b);
    if (this.opts.sensitivity === "base" || this.opts.sensitivity === "accent") { a = a.toLowerCase(); b = b.toLowerCase(); }
    if (this.opts.numeric) {
      const re = /(\d+)|(\D+)/g;
      const pa = a.match(re) || [], pb = b.match(re) || [];
      for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
        const x = pa[i], y = pb[i];
        if (/^\d/.test(x) && /^\d/.test(y)) { const d = Number(x) - Number(y); if (d) return d < 0 ? -1 : 1; }
        else if (x !== y) return x < y ? -1 : 1;
      }
      return pa.length - pb.length;
    }
    return a < b ? -1 : a > b ? 1 : 0;
  }
  resolvedOptions() { return { locale: "en-US", ...this.opts }; }
  static supportedLocalesOf() { return ["en-US"]; }
}

class PluralRules {
  constructor(locale, opts = {}) { this.opts = opts; }
  select(n) { return this.opts.type === "ordinal" ? (n % 10 === 1 && n % 100 !== 11 ? "one" : n % 10 === 2 && n % 100 !== 12 ? "two" : n % 10 === 3 && n % 100 !== 13 ? "few" : "other") : n === 1 ? "one" : "other"; }
  resolvedOptions() { return { locale: "en-US" }; }
  static supportedLocalesOf() { return ["en-US"]; }
}

class RelativeTimeFormat {
  constructor(locale, opts = {}) { this.opts = opts; }
  format(v, unit) {
    unit = String(unit).replace(/s$/, "");
    const a = Math.abs(v);
    const u = a === 1 ? unit : unit + "s";
    if (this.opts.numeric === "auto" && v === 0 && unit === "day") return "today";
    return v < 0 ? `${a} ${u} ago` : `in ${a} ${u}`;
  }
  static supportedLocalesOf() { return ["en-US"]; }
}

class ListFormat {
  constructor(locale, opts = {}) { this.opts = opts; }
  format(list) {
    const a = [...list];
    const w = this.opts.type === "disjunction" ? "or" : "and";
    if (a.length < 2) return a.join("");
    if (a.length === 2) return `${a[0]} ${w} ${a[1]}`;
    return a.slice(0, -1).join(", ") + `, ${w} ` + a[a.length - 1];
  }
}

// The spec lets DateTimeFormat, NumberFormat and Collator be called without `new`
// (cli.js calls Intl.DateTimeFormat()). An ES class throws then, so a Proxy turns the call into `new`.
const callable = C => new Proxy(C, { apply: (target, self, args) => new target(...args) });
export const Intl = {
  Segmenter, DateTimeFormat: callable(DateTimeFormat), NumberFormat: callable(NumberFormat), Collator: callable(Collator),
  PluralRules, RelativeTimeFormat, ListFormat,
  getCanonicalLocales: l => (l === undefined ? [] : [].concat(l)),
  supportedValuesOf: () => [],
};
