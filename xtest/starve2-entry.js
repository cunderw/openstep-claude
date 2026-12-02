// starve2-entry.js: the two connectivity GETs in parallel while an interval timer is always overdue
// and stdin has a read handler (as in the UI).
import "../shim/globals-early.js";
import "../shim/globals.js";
import { os } from "../shim/core.js";
const busy = ms => { const e = Date.now() + ms; while (Date.now() < e); };
const iv = setInterval(() => busy(Number(scriptArgs[1] || 50)), 10);
if (scriptArgs[2] === "stdin") os.setReadHandler(0, () => {});
const urls = ["https://api.anthropic.com/api/hello", "https://platform.claude.com/v1/oauth/hello"];
const t0 = Date.now();
const one = async u => { try { const r = await fetch(u); return `${u} ${r.status} ${(await r.text()).slice(0, 30)} ${Date.now() - t0}ms`; } catch (e) { return `${u} ERR ${e.message} ${e.cause && e.cause.code} ${Date.now() - t0}ms`; } };
const guard = setTimeout(() => { console.log("TIMEOUT after 60 s"); os.exec(["/bin/kill", "-9", String(os.getpid ? os.getpid() : 0)]); }, 60000);
for (const l of await Promise.all(urls.map(one))) console.log(l);
clearInterval(iv); clearTimeout(guard);
