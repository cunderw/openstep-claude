// url.js: Node `url` module (WHATWG URL from whatwg-url plus legacy helpers).
import { URL, URLSearchParams } from "whatwg-url";
export { URL, URLSearchParams };
export function fileURLToPath(u) {
  const x = typeof u === "string" ? new URL(u) : u;
  if (x.protocol !== "file:") { const e = new TypeError("The URL must be of scheme file"); e.code = "ERR_INVALID_URL_SCHEME"; throw e; }
  return decodeURIComponent(x.pathname);
}
export function pathToFileURL(p) {
  let s = String(p);
  if (!s.startsWith("/")) s = globalThis.process.cwd() + "/" + s;
  return new URL("file://" + s.split("/").map(encodeURIComponent).join("/"));
}
export function parse(s, parseQuery) {
  try {
    const u = new URL(s);
    return { protocol: u.protocol, slashes: true, auth: u.username ? u.username + (u.password ? ":" + u.password : "") : null, host: u.host, port: u.port || null, hostname: u.hostname, hash: u.hash || null, search: u.search || null, query: parseQuery ? Object.fromEntries(u.searchParams) : u.search.slice(1) || null, pathname: u.pathname, path: u.pathname + u.search, href: u.href };
  } catch {
    const [path, q] = String(s).split("?");
    return { protocol: null, slashes: null, auth: null, host: null, port: null, hostname: null, hash: null, search: q ? "?" + q : null, query: q || null, pathname: path, path: s, href: s };
  }
}
export function format(u) { if (u instanceof URL) return u.href; if (typeof u === "string") return u; return `${u.protocol ? u.protocol + "//" : ""}${u.host || u.hostname || ""}${u.pathname || ""}${u.search || ""}${u.hash || ""}`; }
export function resolve(from, to) { return new URL(to, new URL(from, "resolve://")).href.replace(/^resolve:\/\//, ""); }
export function domainToASCII(d) { return d; }
export function domainToUnicode(d) { return d; }
export function urlToHttpOptions(u) { return { protocol: u.protocol, hostname: u.hostname, hash: u.hash, search: u.search, pathname: u.pathname, path: u.pathname + u.search, href: u.href, port: u.port }; }
export default { URL, URLSearchParams, fileURLToPath, pathToFileURL, parse, format, resolve, domainToASCII, domainToUnicode, urlToHttpOptions };
