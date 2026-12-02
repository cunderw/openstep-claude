// stream/consumers
import { Buffer } from "buffer/index.js";
async function collect(s) { const c = []; for await (const x of s) c.push(typeof x === "string" ? Buffer.from(x) : Buffer.from(x)); return Buffer.concat(c); }
export async function buffer(s) { return collect(s); }
export async function text(s) { return (await collect(s)).toString("utf8"); }
export async function json(s) { return JSON.parse(await text(s)); }
export async function arrayBuffer(s) { const b = await collect(s); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
export async function blob(s) { return new Blob([await collect(s)]); }
export default { buffer, text, json, arrayBuffer, blob };
