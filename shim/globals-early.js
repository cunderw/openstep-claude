// globals-early.js: globals that npm polyfills need at load time. Imported first.
import { TextEncoder, TextDecoder, Event, CustomEvent, EventTarget, AbortController, AbortSignal, structuredClone, Intl } from "./web.js";
const g = globalThis;
Object.assign(g, { TextEncoder, TextDecoder, Event, CustomEvent, EventTarget, AbortController, AbortSignal, structuredClone });
if (typeof g.Intl === "undefined") g.Intl = Intl;
g.global = g;
g.self = undefined;
