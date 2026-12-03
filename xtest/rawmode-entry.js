// rawmode-entry.js: the raw mode pattern of Ink in cli.js. Ink calls setRawMode(true) when the
// first input hook mounts and setRawMode(false) when the last one unmounts, so one run toggles
// raw mode more than once. After the exit, the tty must have the modes it had before the start.
// Usage: nxnode OUT.mjs   (stdin must be a tty; xtest/rawmode-test.sh runs it on a pty)
import "../shim/globals-early.js";
import "../shim/globals.js";
import process from "../shim/process.js";

const s = process.stdin;
if (!s.isTTY) { console.log("rawmode: stdin is not a tty"); process.exit(2); }
s.setRawMode(true);
s.setRawMode(false);
s.setRawMode(true);
process.exit(0);
