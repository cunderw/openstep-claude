// spawnfile-entry.js: the Bash tool pattern of cli.js. The child writes stdout and stderr into
// a file that the parent opened with O_WRONLY|O_CREAT|O_APPEND; the parent reads it after exit.
// Usage: nxnode OUT.mjs SHELL 'command'
import "../shim/globals-early.js";
import "../shim/globals.js";
import process from "../shim/process.js";
import fs from "../shim/fs.js";
import { spawn } from "../shim/child_process.js";

const [sh, cmd] = process.argv.slice(2);
const out = "/tmp/spawnfile-" + process.pid + ".out";
const c = fs.constants;
const fh = await fs.promises.open(out, c.O_WRONLY | c.O_CREAT | c.O_APPEND | (c.O_NOFOLLOW ?? 0));
console.log("fd", fh.fd);
const ch = spawn(sh, ["-c", cmd], { env: { ...process.env }, cwd: "/tmp", stdio: ["pipe", fh.fd, fh.fd], detached: true });
await fh.close();
ch.on("exit", (code, sig) => {
  console.log("exit", code, sig, "size", fs.statSync(out).size);
  console.log("content:", JSON.stringify(fs.readFileSync(out, "utf8")));
  readBack().then(r => { console.log("readBack:", JSON.stringify(r)); fs.unlinkSync(out); }, e => console.log("readBack error:", e));
});

// The read of cli.js (rw8): open "r", fstat for the size, then positional reads into Buffer.allocUnsafe.
async function readBack() {
  const h = await fs.promises.open(out, "r");
  try {
    const size = (await h.stat()).size;
    const buf = Buffer.allocUnsafe(size);
    let got = 0;
    while (got < size) {
      const { bytesRead } = await h.read(buf, got, size - got, got);
      if (bytesRead === 0) break;
      got += bytesRead;
    }
    return { size, got, text: buf.toString("utf8", 0, got) };
  } finally { await h.close(); }
}
