// buffer.js: Node `buffer` (feross/buffer) plus constants.
import * as B from "buffer/index.js";
export const Buffer = B.Buffer;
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
