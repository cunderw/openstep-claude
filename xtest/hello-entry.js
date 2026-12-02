// hello-entry.js: the cli.js "Checking connectivity" requests (two parallel GETs) through the shim fetch.
import "../shim/globals-early.js";
import "../shim/globals.js";
const urls = ["https://api.anthropic.com/api/hello", "https://platform.claude.com/v1/oauth/hello"];
const t0 = Date.now();
const one = async u => {
  try { const r = await fetch(u, { headers: { "User-Agent": "claude-cli/2.1.112 (external, cli)" } }); const t = await r.text(); return `${u} ${r.status} ${t.slice(0, 60)} ${Date.now() - t0}ms`; }
  catch (e) { return `${u} ERR ${e.name}: ${e.message} cause=${e.cause && (e.cause.code + " " + e.cause.message)} ${Date.now() - t0}ms`; }
};
for (const l of await Promise.all(urls.map(one))) console.log(l);
