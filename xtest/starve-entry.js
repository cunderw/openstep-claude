// starve-entry.js: fetch while a busy interval timer is always overdue (each tick runs 100 ms,
// the interval is 10 ms), as the UI is on a slow guest. Prints the fetch time.
import "../shim/globals-early.js";
import "../shim/globals.js";
const busy = ms => { const e = Date.now() + ms; while (Date.now() < e); };
const iv = setInterval(() => busy(100), 10);
const t0 = Date.now();
try { const r = await fetch(scriptArgs[1] || "https://api.anthropic.com/api/hello"); console.log("status", r.status, (await r.text()).slice(0, 40), `${Date.now() - t0}ms`); }
catch (e) { console.log("ERR", e.message, e.cause && e.cause.code, `${Date.now() - t0}ms`); }
clearInterval(iv);
