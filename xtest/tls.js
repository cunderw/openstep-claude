import * as nx from "nx";
import * as os from "qjs:os";
const host = scriptArgs[1] || "api.anthropic.com";
const ip = nx.resolve(host)[0];
const fd = nx.tcpConnect(ip, 443);
const t = nx.tlsNew(host);
const enc = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
let req = enc(`GET / HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\nUser-Agent: nxnode\r\n\r\n`);
let got = "", t0 = Date.now();
function pump() {
  for (;;) {
    const st = nx.tlsState(t);
    if (st & 1) { finish(); return; }
    let progress = false;
    if (st & 2) { const r = nx.tlsTakeRecords(t); if (r) { let off = 0; while (off < r.byteLength) { const n = nx.sockWrite(fd, r.slice(off)); off += n; if (!n) os.sleep(1); } progress = true; } }
    if ((st & 8) && req) { nx.tlsWriteApp(t, req); req = null; progress = true; }
    if (st & 16) { const a = nx.tlsReadApp(t); if (a) { got += String.fromCharCode(...new Uint8Array(a)); progress = true; } }
    if (!progress) return;
  }
}
function finish() { os.setReadHandler(fd, null); print("error", nx.tlsError(t), "ms", Date.now() - t0); print(got.split("\r\n").slice(0, 3).join(" | ")); }
os.setReadHandler(fd, () => {
  const d = nx.sockRead(fd, 16384);
  if (d === null) { finish(); return; }
  if (d) nx.tlsPutRecords(t, d);
  pump();
});
pump();
