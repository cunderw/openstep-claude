// async_hooks.js: AsyncLocalStorage without async context propagation (the value stays set
// for the synchronous part of run(), and for continuations started inside it via the patch below).
let current = new Map();
export class AsyncLocalStorage {
  constructor() { this._key = Symbol("als"); }
  getStore() { return current.get(this._key); }
  run(store, fn, ...args) {
    const prev = current;
    current = new Map(prev); current.set(this._key, store);
    try { return fn(...args); } finally { current = prev; }
  }
  enterWith(store) { current = new Map(current); current.set(this._key, store); }
  exit(fn, ...args) { const prev = current; current = new Map(prev); current.delete(this._key); try { return fn(...args); } finally { current = prev; } }
  disable() { current.delete(this._key); }
  static bind(fn) { return fn; }
  static snapshot() { const c = current; return (fn, ...a) => { const p = current; current = c; try { return fn(...a); } finally { current = p; } }; }
}
// Propagate the context through promise continuations.
const origThen = Promise.prototype.then;
Promise.prototype.then = function (a, b) {
  const ctx = current;
  const wrap = f => (typeof f === "function" ? function (v) { const p = current; current = ctx; try { return f(v); } finally { current = p; } } : f);
  return origThen.call(this, wrap(a), wrap(b));
};
export class AsyncResource {
  constructor(type) { this.type = type; this._ctx = current; }
  runInAsyncScope(fn, thisArg, ...args) { const p = current; current = this._ctx; try { return fn.apply(thisArg, args); } finally { current = p; } }
  bind(fn) { return (...a) => this.runInAsyncScope(fn, undefined, ...a); }
  static bind(fn) { return new AsyncResource("bound").bind(fn); }
  emitDestroy() { return this; }
  asyncId() { return 1; }
  triggerAsyncId() { return 0; }
}
export function createHook() { return { enable() { return this; }, disable() { return this; } }; }
export function executionAsyncId() { return 1; }
export function triggerAsyncId() { return 0; }
export function executionAsyncResource() { return {}; }
export default { AsyncLocalStorage, AsyncResource, createHook, executionAsyncId, triggerAsyncId, executionAsyncResource };
