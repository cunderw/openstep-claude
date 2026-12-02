// util.js: Node `util` subset.
import { TextEncoder, TextDecoder } from "./web.js";
import { ERRNO } from "./core.js";

const customInspect = Symbol.for("nodejs.util.inspect.custom");
const promisifyCustom = Symbol.for("nodejs.util.promisify.custom");

export function inspect(value, opts = {}) {
  if (typeof opts !== "object" || opts === null) opts = {};
  const depthMax = opts.depth === undefined ? 2 : opts.depth === null ? Infinity : opts.depth;
  const seen = new Set();
  const fmt = (v, depth, indent) => {
    if (v === null) return "null";
    switch (typeof v) {
      case "string": return depth === 0 && !opts._quoteTop ? v : JSON.stringify(v).replace(/^"|"$/g, "'");
      case "number": return Object.is(v, -0) ? "-0" : String(v);
      case "bigint": return v + "n";
      case "undefined": return "undefined";
      case "boolean": return String(v);
      case "symbol": return v.toString();
      case "function": return v.name ? `[Function: ${v.name}]` : "[Function (anonymous)]";
    }
    if (typeof v[customInspect] === "function") {
      try { return String(v[customInspect](depthMax - depth, { ...opts, stylize: s => s }, inspect)); } catch {}
    }
    if (seen.has(v)) return "[Circular *1]";
    if (v instanceof Error) return v.stack || `${v.name}: ${v.message}`;
    if (v instanceof Date) return isNaN(v) ? "Invalid Date" : v.toISOString();
    if (v instanceof RegExp) return String(v);
    if (depth > depthMax) return Array.isArray(v) ? "[Array]" : "[Object]";
    seen.add(v);
    const pad = "  ".repeat(indent + 1);
    let out;
    if (Array.isArray(v)) {
      const items = v.slice(0, 100).map(x => fmt(x, depth + 1, indent + 1));
      if (v.length > 100) items.push(`... ${v.length - 100} more items`);
      out = items.length ? (items.join(", ").length > 72 ? `[\n${pad}${items.join(`,\n${pad}`)}\n${"  ".repeat(indent)}]` : `[ ${items.join(", ")} ]`) : "[]";
    } else if (v instanceof Map) {
      out = `Map(${v.size}) {${[...v].map(([k, x]) => ` ${fmt(k, depth + 1, indent + 1)} => ${fmt(x, depth + 1, indent + 1)}`).join(",")} }`;
    } else if (v instanceof Set) {
      out = `Set(${v.size}) {${[...v].map(x => " " + fmt(x, depth + 1, indent + 1)).join(",")} }`;
    } else if (ArrayBuffer.isView(v)) {
      out = `${v.constructor.name}(${v.length}) [ ${Array.from(v.slice(0, 50)).join(", ")}${v.length > 50 ? " ..." : ""} ]`;
    } else {
      const keys = Object.keys(v);
      const name = v.constructor && v.constructor !== Object && v.constructor.name ? v.constructor.name + " " : "";
      const items = keys.map(k => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k).replace(/^"|"$/g, "'")}: ${fmt(v[k], depth + 1, indent + 1)}`);
      out = items.length ? (items.join(", ").length > 72 ? `${name}{\n${pad}${items.join(`,\n${pad}`)}\n${"  ".repeat(indent)}}` : `${name}{ ${items.join(", ")} }`) : `${name}{}`;
    }
    seen.delete(v);
    return out;
  };
  return fmt(value, 0, 0);
}
inspect.custom = customInspect;
inspect.defaultOptions = { depth: 2 };
inspect.colors = {};
inspect.styles = {};

export function format(f, ...args) {
  if (typeof f !== "string") return [f, ...args].map(x => (typeof x === "string" ? x : inspect(x))).join(" ");
  let i = 0;
  let s = f.replace(/%[sdifjoOc%]/g, m => {
    if (m === "%%") return "%";
    if (i >= args.length) return m;
    const a = args[i++];
    switch (m) {
      case "%s": return typeof a === "string" ? a : typeof a === "bigint" ? a + "n" : typeof a === "object" && a !== null ? inspect(a, { depth: 1 }) : String(a);
      case "%d": return typeof a === "bigint" ? a + "n" : String(Number(a));
      case "%i": return String(parseInt(a));
      case "%f": return String(parseFloat(a));
      case "%j": try { return JSON.stringify(a); } catch { return "[Circular]"; }
      case "%o": case "%O": return inspect(a);
      case "%c": return "";
    }
    return m;
  });
  for (; i < args.length; i++) s += " " + (typeof args[i] === "string" ? args[i] : inspect(args[i]));
  return s;
}
export function formatWithOptions(o, ...a) { return format(...a); }

export function promisify(fn) {
  if (fn[promisifyCustom]) return fn[promisifyCustom];
  return function (...args) {
    return new Promise((res, rej) => fn.call(this, ...args, (err, ...vals) => (err ? rej(err) : res(vals.length > 1 ? vals : vals[0]))));
  };
}
promisify.custom = promisifyCustom;
export function callbackify(fn) {
  return function (...args) { const cb = args.pop(); fn.apply(this, args).then(v => cb(null, v), e => cb(e)); };
}
export function inherits(ctor, superCtor) {
  Object.defineProperty(ctor, "super_", { value: superCtor, writable: true, configurable: true });
  Object.setPrototypeOf(ctor.prototype, superCtor.prototype);
}
export function deprecate(fn) { return fn; }
export function debuglog(section) {
  const on = new RegExp(`\\b${section}\\b`, "i").test(globalThis.process?.env?.NODE_DEBUG || "");
  const f = (...a) => { if (on) globalThis.process.stderr.write(`${section.toUpperCase()} ${globalThis.process.pid}: ${format(...a)}\n`); };
  f.enabled = on;
  return f;
}
export const debug = debuglog;
export function isDeepStrictEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Map || a instanceof Set) return a.size === b.size && isDeepStrictEqual([...a], [...b]);
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => isDeepStrictEqual(a[k], b[k]));
}
export function stripVTControlCharacters(s) {
  return String(s).replace(/[\u001b\u009b][[\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*|[a-zA-Z\d]+(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g, "");
}
export function styleText(fmt, text) { return text; }
export function toUSVString(s) { return String(s).toWellFormed ? String(s).toWellFormed() : String(s); }
export function getSystemErrorName(e) { return ERRNO[-e] || "Unknown system error " + e; }
export function getSystemErrorMap() { return new Map(Object.entries(ERRNO).map(([k, v]) => [-k, [v, v]])); }
export function aborted(signal) { return new Promise(r => signal.addEventListener("abort", r, { once: true })); }
export function parseArgs({ args = [], options = {}, strict = true, allowPositionals = false } = {}) {
  const values = {}, positionals = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      const o = options[k];
      if (o && o.type === "string") values[k] = v ?? args[++i];
      else values[k] = true;
    } else positionals.push(a);
  }
  return { values, positionals };
}

const tag = v => Object.prototype.toString.call(v).slice(8, -1);
export const types = {
  isPromise: v => v instanceof Promise,
  isRegExp: v => v instanceof RegExp,
  isDate: v => v instanceof Date,
  isMap: v => v instanceof Map,
  isSet: v => v instanceof Set,
  isWeakMap: v => v instanceof WeakMap,
  isWeakSet: v => v instanceof WeakSet,
  isNativeError: v => v instanceof Error,
  isArrayBuffer: v => v instanceof ArrayBuffer,
  isAnyArrayBuffer: v => v instanceof ArrayBuffer || (typeof SharedArrayBuffer !== "undefined" && v instanceof SharedArrayBuffer),
  isSharedArrayBuffer: v => typeof SharedArrayBuffer !== "undefined" && v instanceof SharedArrayBuffer,
  isArrayBufferView: v => ArrayBuffer.isView(v),
  isTypedArray: v => ArrayBuffer.isView(v) && !(v instanceof DataView),
  isUint8Array: v => v instanceof Uint8Array,
  isDataView: v => v instanceof DataView,
  isAsyncFunction: v => typeof v === "function" && tag(v) === "AsyncFunction",
  isGeneratorFunction: v => typeof v === "function" && /GeneratorFunction/.test(tag(v)),
  isGeneratorObject: v => tag(v) === "Generator",
  isBoxedPrimitive: v => v instanceof Number || v instanceof String || v instanceof Boolean,
  isProxy: () => false,
  isExternal: () => false,
  isModuleNamespaceObject: v => tag(v) === "Module",
  isKeyObject: () => false,
  isCryptoKey: () => false,
};
export const isArray = Array.isArray;
export const isError = v => v instanceof Error;
export const isFunction = v => typeof v === "function";
export const isString = v => typeof v === "string";
export const isObject = v => v !== null && typeof v === "object";
export const isPrimitive = v => v === null || (typeof v !== "object" && typeof v !== "function");
export { TextEncoder, TextDecoder };

export default {
  inspect, format, formatWithOptions, promisify, callbackify, inherits, deprecate, debuglog, debug, isDeepStrictEqual,
  stripVTControlCharacters, styleText, toUSVString, getSystemErrorName, getSystemErrorMap, aborted, parseArgs, types,
  isArray, isError, isFunction, isString, isObject, isPrimitive, TextEncoder, TextDecoder,
};
