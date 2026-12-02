// entry.js: bundle entry. Installs globals and the built-in module registry, then loads cli.js.
import "./globals-early.js";
import "./globals.js";
import "./registry.js";
import "../pkg/package/cli.js";
