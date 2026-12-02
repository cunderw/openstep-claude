// path.js: Node `path` (POSIX only) based on path-browserify, with current Node additions.
import pb from "path-browserify";
import process from "./process.js";

const posix = { ...pb };
posix.resolve = (...parts) => {
  let r = "";
  for (let i = parts.length - 1; i >= 0 && !r.startsWith("/"); i--) {
    const p = String(parts[i]);
    if (p) r = r ? p + "/" + r : p;
  }
  if (!r.startsWith("/")) r = process.cwd() + (r ? "/" + r : "");
  return pb.normalize(r).replace(/(.)\/+$/, "$1");
};
posix.relative = (from, to) => {
  const a = posix.resolve(from).split("/").filter(Boolean), b = posix.resolve(to).split("/").filter(Boolean);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return [...Array(a.length - i).fill(".."), ...b.slice(i)].join("/");
};
posix.toNamespacedPath = p => p;
posix.matchesGlob = (p, g) => {
  const re = new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, ".*") + "$");
  return re.test(p);
};
posix.sep = "/";
posix.delimiter = ":";
posix.posix = posix;
posix.win32 = { ...posix, sep: "\\", delimiter: ";" };
export default posix;
export const { resolve, relative, normalize, join, dirname, basename, extname, isAbsolute, parse, format, sep, delimiter, toNamespacedPath, matchesGlob, win32 } = posix;
export { posix };
