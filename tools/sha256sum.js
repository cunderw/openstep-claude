// sha256sum FILE...: prints "<hex>  <file>" (BearSSL via nx).
import * as nx from "nx";
import * as os from "qjs:os";
let rc = 0;
for (const f of scriptArgs.slice(1)) {
  const fd = os.open(f, os.O_RDONLY);
  if (fd < 0) { print(`sha256sum: ${f}: cannot open`); rc = 1; continue; }
  const h = nx.hashNew("sha256");
  const buf = new ArrayBuffer(65536);
  for (;;) { const n = os.read(fd, buf, 0, buf.byteLength); if (n <= 0) break; nx.hashUpdate(h, new Uint8Array(buf, 0, n)); }
  os.close(fd);
  print([...new Uint8Array(nx.hashDigest(h))].map(b => b.toString(16).padStart(2, "0")).join("") + "  " + f);
}
if (rc) throw new Error("failed");
