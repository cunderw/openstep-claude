// reset-entry.js URL...: fetch each URL and print the result or the error code. Use with
// xtest/rstserver.py PORT N (resets the first N connections). In the guest the Mac is 10.0.2.2.
import "../shim/globals-early.js";
import "../shim/globals.js";
const t0 = Date.now();
for (const u of scriptArgs.slice(1)) {
  try { const r = await fetch(u); console.log(u, r.status, await r.text(), `${Date.now() - t0}ms`); }
  catch (e) { console.log(u, "ERR", e.name, e.message, "cause:", e.cause && e.cause.code, e.cause && e.cause.message, `${Date.now() - t0}ms`); }
}
console.log("still running");
