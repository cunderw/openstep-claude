// tlsstall.js HOST STALL_MS [PHASE]: TLS GET / with the event loop blocked for STALL_MS.
// PHASE "hello": block after the ClientHello. PHASE "idle": block before the ClientHello.
// PHASE "late": block after the ClientHello, then write the next flight without reading EOF,
// wait 500 ms, then read (the server has closed; the late write draws a TCP reset).
import * as nx from "nx";
import * as os from "qjs:os";
const host = scriptArgs[1] || "api.anthropic.com", stall = Number(scriptArgs[2] || 0), phase = scriptArgs[3] || "hello";
const fd = nx.tcpConnect(nx.resolve(host)[0], 443);
const t = nx.tlsNew(host);
const enc = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
let req = enc(`GET /api/hello HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\nUser-Agent: nxnode\r\n\r\n`);
let got = "", t0 = Date.now(), stalled = false;
const busy = ms => { const e = Date.now() + ms; while (Date.now() < e); };
function pump() {
  for (;;) {
    const st = nx.tlsState(t);
    if (st & 1) { finish("tls closed err=" + nx.tlsError(t)); return; }
    let progress = false;
    if (st & 2) { const r = nx.tlsTakeRecords(t); if (r) { let off = 0; while (off < r.byteLength) { const n = nx.sockWrite(fd, r.slice(off)); off += n; if (!n) os.sleep(1); } progress = true; } }
    if ((st & 8) && req) { nx.tlsWriteApp(t, req); req = null; progress = true; }
    if (st & 16) { const a = nx.tlsReadApp(t); if (a) { got += String.fromCharCode(...new Uint8Array(a)); progress = true; } }
    if (!progress) return;
  }
}
function finish(why) { os.setReadHandler(fd, null); print(why, "ms", Date.now() - t0, "|", got.split("\r\n")[0]); }
let lateDone = false;
os.setReadHandler(fd, () => {
  if (phase === "late" && !lateDone) {
    lateDone = true;
    // Read only the server flight (no EOF yet), answer it, then wait for the reset.
    let d; try { d = nx.sockRead(fd, 16384); } catch (e) { finish("read threw " + e.message); return; }
    if (d) { nx.tlsPutRecords(t, d); pump(); }
    os.sleep(500);
  }
  let d;
  try { d = nx.sockRead(fd, 16384); } catch (e) { finish("read threw " + e.message); return; }
  if (d === null) { finish("eof"); return; }
  if (d) nx.tlsPutRecords(t, d);
  pump();
});
if (phase === "idle") busy(stall);
pump();
if (phase === "hello" || phase === "late") busy(stall);
