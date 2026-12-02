// events.js: Node `events` (the `events` package plus newer helpers).
import EE from "events/events.js";
const EventEmitter = EE.EventEmitter || EE;
export function setMaxListeners(n, ...targets) { for (const t of targets) if (t && t.setMaxListeners) t.setMaxListeners(n); }
export function getMaxListeners(t) { return t && t.getMaxListeners ? t.getMaxListeners() : 10; }
export function getEventListeners(t, name) { return t.listeners ? t.listeners(name) : []; }
export function addAbortListener(signal, fn) { signal.addEventListener("abort", fn, { once: true }); return { [Symbol.dispose]() { signal.removeEventListener("abort", fn); } }; }
export const once = EE.once;
export async function* on(em, name, opts = {}) {
  const q = []; let wake = null;
  const h = (...a) => { q.push(a); if (wake) { wake(); wake = null; } };
  em.on(name, h);
  try { for (;;) { while (q.length) yield q.shift(); await new Promise(r => (wake = r)); } } finally { em.off(name, h); }
}
EventEmitter.setMaxListeners = setMaxListeners;
EventEmitter.getEventListeners = getEventListeners;
EventEmitter.addAbortListener = addAbortListener;
EventEmitter.on = on;
EventEmitter.once = once;
EventEmitter.EventEmitter = EventEmitter;
EventEmitter.captureRejectionSymbol = Symbol.for("nodejs.rejection");
EventEmitter.errorMonitor = EventEmitter.errorMonitor || Symbol("events.errorMonitor");
export const errorMonitor = EventEmitter.errorMonitor;
export const defaultMaxListeners = 10;
export class EventEmitterAsyncResource extends EventEmitter {}
EventEmitter.EventEmitterAsyncResource = EventEmitterAsyncResource;
export { EventEmitter };
export default EventEmitter;
