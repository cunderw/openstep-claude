// rawmode-entry.js: the raw mode pattern of Ink in cli.js. Ink calls setRawMode(true) when the
// first input hook mounts and setRawMode(false) when the last one unmounts, so one run toggles
// raw mode more than once. After the exit, the tty must have the modes it had before the start.
// Usage: nxnode OUT.mjs [MODE [FILE]]   (stdin must be a tty; xtest/rawmode-test.sh runs it on a pty)
// MODE (default: toggle, then exit 0):
//   sig       raise SIGTERM while the tty is raw, instead of exiting.
//   mid       after setRawMode(true) and (false), read "stty everything" while the process is
//             alive and write it to FILE. A setRawMode(false) that restores nothing shows there.
//   isig      stay in raw mode, print READY, read one byte (the test sends 0x03) and write it to
//             FILE. Raw mode must clear ISIG: the byte arrives and no SIGINT kills the process.
//   isigback  setRawMode(true) and (false), print READY, wait for SIGINT (the test sends 0x03)
//             and write "SIGINT" to FILE. setRawMode(false) must bring ISIG back.
import "../shim/globals-early.js";
import "../shim/globals.js";
import process from "../shim/process.js";
import { os, std } from "../shim/core.js";

const s = process.stdin;
if (!s.isTTY) { console.log("rawmode: stdin is not a tty"); process.exit(2); }
const mode = process.argv.find(a => ["sig", "mid", "isig", "isigback"].includes(a)) || "toggle";
const file = process.argv[process.argv.indexOf(mode) + 1];
function put(text) {
  const f = std.open(file, "w");
  f.puts(text);
  f.close();
}

if (mode === "isig") {
  s.setRawMode(true);
  console.log("READY");
  const buf = new Uint8Array(1);
  const n = os.read(0, buf.buffer, 0, 1);
  put(n === 1 ? "byte " + buf[0] : "read " + n);
  process.exit(0);
}
if (mode === "isigback") {
  s.setRawMode(true);
  s.setRawMode(false);
  process.on("SIGINT", () => { put("SIGINT"); process.exit(0); });
  setTimeout(() => { put("timeout"); process.exit(4); }, 20000);
  console.log("READY");
} else {
  s.setRawMode(true);
  s.setRawMode(false);
  if (mode === "mid") {
    // Run stty with fd 1 on the tty, like rawmode-test.sh does for "before" and "after".
    os.exec(["/bin/sh", "-c", "stty everything 2>&1 1<&0 | sed -n 2,5p > " + file]);
  }
  s.setRawMode(true);
  if (mode === "sig") {
    process.kill(process.pid, "SIGTERM");
    os.sleep(3000);
    process.exit(3);
  }
  process.exit(0);
}
