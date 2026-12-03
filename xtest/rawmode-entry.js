// rawmode-entry.js: the raw mode pattern of Ink in cli.js. Ink calls setRawMode(true) when the
// first input hook mounts and setRawMode(false) when the last one unmounts, so one run toggles
// raw mode more than once. After the exit, the tty must have the modes it had before the start.
// Usage: nxnode OUT.mjs [sig]   (stdin must be a tty; xtest/rawmode-test.sh runs it on a pty)
// With the argument "sig" the process raises SIGTERM while the tty is raw, instead of exiting.
import "../shim/globals-early.js";
import "../shim/globals.js";
import process from "../shim/process.js";
import { os } from "../shim/core.js";

const s = process.stdin;
if (!s.isTTY) { console.log("rawmode: stdin is not a tty"); process.exit(2); }
s.setRawMode(true);
s.setRawMode(false);
s.setRawMode(true);
if (process.argv.includes("sig")) {
  process.kill(process.pid, "SIGTERM");
  os.sleep(3000);
  process.exit(3);
}
process.exit(0);
