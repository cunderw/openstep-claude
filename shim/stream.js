// stream.js: Node `stream` (readable-stream v4).
import * as RS from "readable-stream/lib/ours/browser.js";
const Stream = RS.Stream || RS.default;
export const { Readable, Writable, Duplex, Transform, PassThrough, pipeline, finished, addAbortSignal, compose } = RS;
export const promises = RS.promises || {
  pipeline: (...s) => new Promise((res, rej) => RS.pipeline(...s, e => (e ? rej(e) : res()))),
  finished: (s, o) => new Promise((res, rej) => RS.finished(s, o || {}, e => (e ? rej(e) : res()))),
};
export function isReadable(s) { return !!s && typeof s.read === "function" && !s.destroyed; }
export function isErrored(s) { return !!(s && (s.errored || (s._readableState && s._readableState.errored))); }
export function isDisturbed(s) { return !!(s && s._readableState && (s._readableState.dataEmitted || s._readableState.endEmitted)); }
export function getDefaultHighWaterMark() { return 16384; }
export function setDefaultHighWaterMark() {}
for (const [k, v] of Object.entries({ Readable, Writable, Duplex, Transform, PassThrough, pipeline, finished, promises, isReadable, isErrored, isDisturbed, Stream, getDefaultHighWaterMark, setDefaultHighWaterMark })) { try { if (!(k in Stream)) Stream[k] = v; } catch {} }
export { Stream };
export default Stream;
