// timers.js: Node-style timers on top of qjs:os timers.
import { os } from "./core.js";

let nextId = 1;
const active = new Map();

export class Timeout {
  constructor(fn, ms, args, repeat) {
    this._fn = fn;
    this._ms = Math.max(1, Number(ms) || 1);
    this._args = args;
    this._repeat = repeat;
    this._id = nextId++;
    this._ref = true;
    this._h = null;
    this._destroyed = false;
    this._schedule();
  }
  _schedule() {
    this._h = os.setTimeout(() => this._fire(), this._ms);
    active.set(this._id, this);
  }
  _fire() {
    this._h = null;
    if (this._destroyed) return;
    if (this._repeat) this._schedule(); else { active.delete(this._id); this._destroyed = true; }
    this._fn.apply(undefined, this._args);
  }
  _clear() {
    this._destroyed = true;
    if (this._h !== null) { os.clearTimeout(this._h); this._h = null; }
    active.delete(this._id);
  }
  ref() { this._ref = true; return this; }
  unref() { this._ref = false; return this; }
  hasRef() { return this._ref; }
  refresh() { if (!this._destroyed) { if (this._h !== null) os.clearTimeout(this._h); this._schedule(); } return this; }
  close() { this._clear(); return this; }
  [Symbol.toPrimitive]() { return this._id; }
  [Symbol.dispose]() { this._clear(); }
}

export function setTimeout(fn, ms, ...args) {
  if (typeof fn !== "function") throw new TypeError("callback must be a function");
  return new Timeout(fn, ms, args, false);
}
export function setInterval(fn, ms, ...args) {
  if (typeof fn !== "function") throw new TypeError("callback must be a function");
  return new Timeout(fn, ms, args, true);
}
function clear(t) {
  if (t == null) return;
  if (t instanceof Timeout) t._clear();
  else if (typeof t === "number" || typeof t === "string") { const x = active.get(Number(t)); if (x) x._clear(); }
}
export const clearTimeout = clear;
export const clearInterval = clear;

export class Immediate {
  constructor(fn, args) { this._fn = fn; this._args = args; this._cleared = false; this._ref = true; }
  ref() { this._ref = true; return this; }
  unref() { this._ref = false; return this; }
  hasRef() { return this._ref; }
}
let immQueue = [];
let immScheduled = false;
function runImmediates() {
  immScheduled = false;
  const q = immQueue;
  immQueue = [];
  for (const im of q) if (!im._cleared) im._fn.apply(undefined, im._args);
}
export function setImmediate(fn, ...args) {
  const im = new Immediate(fn, args);
  immQueue.push(im);
  if (!immScheduled) { immScheduled = true; os.setTimeout(runImmediates, 0); }
  return im;
}
export function clearImmediate(im) { if (im) im._cleared = true; }

export const promises = {
  setTimeout: (ms, value, opts = {}) => new Promise((res, rej) => {
    const sig = opts.signal;
    if (sig && sig.aborted) return rej(sig.reason);
    const t = setTimeout(() => res(value), ms);
    if (sig) sig.addEventListener("abort", () => { t._clear(); rej(sig.reason); }, { once: true });
  }),
  setImmediate: value => new Promise(res => setImmediate(() => res(value))),
  setInterval: async function* (ms, value) { for (;;) { await promises.setTimeout(ms); yield value; } },
  scheduler: { wait: ms => promises.setTimeout(ms), yield: () => promises.setImmediate() },
};

export default { setTimeout, setInterval, clearTimeout, clearInterval, setImmediate, clearImmediate, Timeout, Immediate, promises };
