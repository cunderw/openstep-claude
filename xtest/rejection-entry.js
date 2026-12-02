// rejection-entry.js: test of unhandled promise rejections (bundle with NX_ENTRY=xtest/rejection-entry.js).
// Usage: nxnode OUT.mjs listener|late|none
// listener: the listener gets the reason, the process does not exit early, exit code 0.
// late:     a rejection handled in the same task is not reported, exit code 0.
// none:     no listener, the stack goes to stderr, exit code 1.
import "../shim/globals-early.js";
import "../shim/globals.js";
import process from "../shim/process.js";

const mode = process.argv[2];
if (mode === "listener") {
  process.on("unhandledRejection", (r, p) => console.log("listener got:", r.message, p instanceof Promise));
  Promise.reject(new Error("boom-listener"));
  setTimeout(() => console.log("still running"), 50);
} else if (mode === "late") {
  const p = Promise.reject(new Error("boom-late"));
  Promise.resolve().then(() => p.catch(e => console.log("caught late:", e.message)));
  setTimeout(() => console.log("still running"), 50);
} else {
  (async () => { await null; throw new TypeError("boom-none"); })();
  setTimeout(() => console.log("NOT REACHED"), 50);
}
