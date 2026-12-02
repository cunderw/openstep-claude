// crypto.js: Node `crypto` subset and Web Crypto subset, backed by BearSSL hashes in nx.
import { Buffer } from "buffer/index.js";
import * as nx from "nx";
import { toU8 } from "./core.js";

const normAlg = a => String(a).toLowerCase().replace(/^sha-/, "sha").replace(/-/g, "");

class Hash {
  constructor(alg, key) {
    this._alg = normAlg(alg);
    this._h = nx.hashNew(this._alg, key === undefined ? undefined : toU8(typeof key === "string" ? Buffer.from(key) : key));
  }
  update(data, enc) {
    const b = typeof data === "string" ? Buffer.from(data, enc || "utf8") : data;
    nx.hashUpdate(this._h, toU8(b));
    return this;
  }
  digest(enc) {
    const b = Buffer.from(nx.hashDigest(this._h));
    return enc && enc !== "buffer" ? b.toString(enc) : b;
  }
  copy() { throw new Error("Hash.copy is not supported"); }
}

export function createHash(alg) { return new Hash(alg); }
export function createHmac(alg, key) { return new Hash(alg, key); }
export function hash(alg, data, enc = "hex") { return createHash(alg).update(data).digest(enc); }
export function getHashes() { return ["md5", "sha1", "sha224", "sha256", "sha384", "sha512"]; }

export function randomBytes(n, cb) {
  const b = Buffer.from(nx.randomBytes(n));
  if (cb) { setTimeout(() => cb(null, b), 0); return; }
  return b;
}
export const pseudoRandomBytes = randomBytes;
export function randomFillSync(buf, off = 0, size) {
  const u = toU8(buf);
  size ??= u.length - off;
  u.set(new Uint8Array(nx.randomBytes(size)), off);
  return buf;
}
export function randomFill(buf, off, size, cb) {
  if (typeof off === "function") { cb = off; off = 0; size = undefined; }
  if (typeof size === "function") { cb = size; size = undefined; }
  randomFillSync(buf, off, size);
  setTimeout(() => cb(null, buf), 0);
}
export function randomInt(min, max, cb) {
  if (max === undefined || typeof max === "function") { cb = max; max = min; min = 0; }
  const range = max - min;
  const v = new Uint32Array(nx.randomBytes(4))[0];
  const r = min + (v % range);
  if (cb) { setTimeout(() => cb(null, r), 0); return; }
  return r;
}
export function randomUUID() {
  const b = new Uint8Array(nx.randomBytes(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function getRandomValues(arr) {
  const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  u.set(new Uint8Array(nx.randomBytes(u.length)));
  return arr;
}
export function timingSafeEqual(a, b) {
  const x = toU8(a), y = toU8(b);
  if (x.length !== y.length) throw new RangeError("Input buffers must have the same byte length");
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

function pbkdf2Impl(pw, salt, iter, keylen, digest) {
  const out = Buffer.alloc(keylen);
  const blocks = Math.ceil(keylen / 64);
  let pos = 0;
  for (let i = 1; i <= blocks && pos < keylen; i++) {
    const ib = Buffer.alloc(4); ib.writeUInt32BE(i);
    let u = createHmac(digest, pw).update(Buffer.concat([Buffer.from(salt), ib])).digest();
    const t = Buffer.from(u);
    for (let k = 1; k < iter; k++) { u = createHmac(digest, pw).update(u).digest(); for (let j = 0; j < t.length; j++) t[j] ^= u[j]; }
    t.copy(out, pos); pos += t.length;
  }
  return out;
}
export function pbkdf2Sync(pw, salt, iter, keylen, digest = "sha1") { return pbkdf2Impl(pw, salt, iter, keylen, digest); }
export function pbkdf2(pw, salt, iter, keylen, digest, cb) { const r = pbkdf2Impl(pw, salt, iter, keylen, digest); setTimeout(() => cb(null, r), 0); }

function unsupported(name) { return () => { throw new Error(`crypto.${name} is not supported on this platform`); }; }
export const createCipheriv = unsupported("createCipheriv");
export const createDecipheriv = unsupported("createDecipheriv");
export const createSign = unsupported("createSign");
export const createVerify = unsupported("createVerify");
export const generateKeyPairSync = unsupported("generateKeyPairSync");
export const generateKeyPair = unsupported("generateKeyPair");
export const createPrivateKey = unsupported("createPrivateKey");
export const createPublicKey = unsupported("createPublicKey");
export const createSecretKey = key => ({ type: "secret", export: () => Buffer.from(key) });
export const scryptSync = unsupported("scryptSync");
export const createECDH = unsupported("createECDH");
export const constants = {};

// Web Crypto subset: digest, HMAC import/sign.
export const subtle = {
  async digest(alg, data) {
    const name = typeof alg === "string" ? alg : alg.name;
    const h = nx.hashNew(normAlg(name));
    nx.hashUpdate(h, toU8(data));
    return nx.hashDigest(h);
  },
  async importKey(format, keyData, alg, extractable, usages) {
    return { type: "secret", algorithm: typeof alg === "string" ? { name: alg } : alg, extractable, usages, _raw: toU8(keyData).slice() };
  },
  async sign(alg, key, data) {
    const hashName = (key.algorithm.hash && (key.algorithm.hash.name || key.algorithm.hash)) || "SHA-256";
    const h = nx.hashNew(normAlg(hashName), key._raw);
    nx.hashUpdate(h, toU8(data));
    return nx.hashDigest(h);
  },
  async verify(alg, key, sig, data) {
    const s = new Uint8Array(await subtle.sign(alg, key, data));
    return timingSafeEqual(s, toU8(sig));
  },
  async exportKey(fmt, key) { return key._raw.buffer; },
};
export const webcrypto = { subtle, getRandomValues, randomUUID };

export default {
  createHash, createHmac, hash, getHashes, randomBytes, pseudoRandomBytes, randomFillSync, randomFill, randomInt, randomUUID,
  getRandomValues, timingSafeEqual, pbkdf2Sync, pbkdf2, createCipheriv, createDecipheriv, createSign, createVerify,
  generateKeyPairSync, generateKeyPair, createPrivateKey, createPublicKey, createSecretKey, scryptSync, createECDH,
  constants, subtle, webcrypto,
};
