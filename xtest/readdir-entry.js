// readdir-entry.js DIR: fs.readdirSync and withFileTypes on DIR (bundle with NX_ENTRY).
import "../shim/globals-early.js";
import "../shim/globals.js";
import * as fs from "../shim/fs.js";
const dir = scriptArgs[1] || ".";
console.log("fs.readdirSync", JSON.stringify(fs.readdirSync(dir).sort()));
console.log("withFileTypes", JSON.stringify(fs.readdirSync(dir, { withFileTypes: true }).map(d => d.name + (d.isDirectory() ? "/" : "")).sort()));
