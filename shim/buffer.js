// buffer.js: Node `buffer` (feross/buffer) plus constants.
import * as B from "buffer/index.js";
export const Buffer = B.Buffer;

// base64url, as in Node: feross/buffer 6 lacks it ("Unknown encoding: base64url" broke the Read tool).
// Decoding: base64-js already accepts both alphabets, with or without padding, so "base64" is used.
// Encoding: base64 with "-" and "_" and no padding.
(function addBase64url(Buf) {
  if (Buf.isEncoding("base64url")) return;
  const isUrl = e => typeof e === "string" && e.toLowerCase() === "base64url";
  const mapArgs = args => args.map(a => (isUrl(a) ? "base64" : a));
  const P = Buf.prototype;
  const isEncoding = Buf.isEncoding;
  Buf.isEncoding = e => isUrl(e) || isEncoding(e);
  const byteLength = Buf.byteLength;
  Buf.byteLength = (s, e) => byteLength(s, isUrl(e) ? "base64" : e);
  for (const name of ["from", "alloc"]) {
    const f = Buf[name];
    Buf[name] = function (...args) { return f.apply(this, mapArgs(args)); };
  }
  for (const name of ["write", "fill", "indexOf", "lastIndexOf", "includes"]) {
    const f = P[name];
    P[name] = function (...args) { return f.apply(this, mapArgs(args)); };
  }
  const toString = P.toString;
  P.toString = function (e, start, end) {
    if (!isUrl(e)) return toString.apply(this, arguments);
    return toString.call(this, "base64", start, end).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  P.toLocaleString = P.toString;
})(Buffer);
export const SlowBuffer = B.SlowBuffer;
export const kMaxLength = B.kMaxLength || 0x7fffffff;
export const INSPECT_MAX_BYTES = 50;
export const constants = { MAX_LENGTH: kMaxLength, MAX_STRING_LENGTH: 0x3fffffff };
export const Blob = globalThis.Blob;
export const File = globalThis.File;
export const atob = globalThis.atob, btoa = globalThis.btoa;
export function isUtf8(b) { try { new TextDecoder("utf-8", { fatal: true }).decode(b); return true; } catch { return false; } }
export function transcode(b) { return b; }
export default { Buffer, SlowBuffer, kMaxLength, INSPECT_MAX_BYTES, constants, Blob, File, atob, btoa, isUtf8, transcode };
