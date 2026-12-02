// fdreuse-entry.js [SH]: a child's stdout reaches EOF, and the 'end' handler starts a fetch whose
// socket can reuse the pipe's fd number. Before 2026-12-02 the stream's autoDestroy then closed
// that fd a second time, and the fetch never got its response.
import "../shim/globals-early.js";
import "../shim/globals.js";
import { spawn } from "../shim/child_process.js";
import { os } from "../shim/core.js";
const sh = scriptArgs[1] || "/bin/sh";
let round = 0;
function one() {
  const t0 = Date.now();
  const c = spawn(sh, ["-c", "echo hi"], { stdio: ["ignore", "pipe", "ignore"] });
  // Fill the free fd numbers below the pipe, so that the fetch socket gets the pipe's number.
  const held = [];
  for (let i = 0; i < 12; i++) held.push(os.open("/dev/null", os.O_RDONLY));
  let done = false;
  const timer = setTimeout(() => { if (!done) { console.log(round, "TIMEOUT 20 s"); next(); } }, 20000);
  c.stdout.on("data", () => {});
  c.stdout.on("end", () => {
    fetch("https://api.anthropic.com/api/hello").then(r => r.text()).then(
      t => { done = true; clearTimeout(timer); console.log(round, "ok", t.trim(), `${Date.now() - t0}ms`); next(); },
      e => { done = true; clearTimeout(timer); console.log(round, "error", e.message, e.cause && e.cause.code); next(); });
  });
}
function next() { if (++round < 3) one(); else process.exit(0); }
one();
