// module.js: Node `module` (createRequire resolves built-ins from the shim registry).
const builtinModules = ["assert", "async_hooks", "buffer", "child_process", "cluster", "constants", "crypto", "diagnostics_channel", "dns", "domain", "events", "fs", "fs/promises", "http", "http2", "https", "inspector", "module", "net", "os", "path", "path/posix", "perf_hooks", "process", "punycode", "querystring", "readline", "readline/promises", "stream", "stream/consumers", "stream/promises", "stream/web", "string_decoder", "timers", "timers/promises", "tls", "tty", "url", "util", "util/types", "v8", "vm", "worker_threads", "zlib"];
export function isBuiltin(n) { return builtinModules.includes(String(n).replace(/^node:/, "")); }
export function createRequire() {
  const req = name => {
    const n = String(name).replace(/^node:/, "");
    const reg = globalThis.__nxRegistry || {};
    if (n in reg) return reg[n];
    const e = new Error(`Cannot find module '${name}'`);
    e.code = "MODULE_NOT_FOUND";
    throw e;
  };
  req.resolve = n => { if (isBuiltin(n)) return n; const e = new Error(`Cannot find module '${n}'`); e.code = "MODULE_NOT_FOUND"; throw e; };
  req.resolve.paths = () => [];
  req.cache = {};
  req.main = undefined;
  return req;
}
export class Module { constructor(id) { this.id = id; this.exports = {}; } static createRequire = createRequire; static builtinModules = builtinModules; static isBuiltin = isBuiltin; }
export function register() {}
export function syncBuiltinESMExports() {}
export function findSourceMap() { return undefined; }
export function enableCompileCache() { return { status: 0 }; }
export const constants = { compileCacheStatus: { FAILED: 0, ENABLED: 1, ALREADY_ENABLED: 2, DISABLED: 3 } };
export { builtinModules };
export default { createRequire, builtinModules, isBuiltin, Module, register, syncBuiltinESMExports, findSourceMap, enableCompileCache, constants };
