// rg.js: a ripgrep subset for Claude Code's Grep and Glob tools on OPENSTEP (QuickJS, nxnode).
// It covers only the arguments that cli.js 2.1.112 passes. The output format matches ripgrep 14.1.1.
// Run: nxnode rg.js [ARGS] PATTERN [PATH...]  or  nxnode rg.js --files [ARGS] [PATH...]
import * as std from "qjs:std";
import * as os from "qjs:os";

const VERSION = "ripgrep 14.1.1 (nxrg, JavaScript subset for OPENSTEP)\n";
const TYPES = {"ada":["*.adb","*.ads"],"agda":["*.agda","*.lagda"],"aidl":["*.aidl"],"alire":["alire.toml"],"amake":["*.bp","*.mk"],"asciidoc":["*.adoc","*.asc","*.asciidoc"],"asm":["*.S","*.asm","*.s"],"asp":["*.ascx","*.ascx.cs","*.ascx.vb","*.asp","*.aspx","*.aspx.cs","*.aspx.vb"],"ats":["*.ats","*.dats","*.hats","*.sats"],"avro":["*.avdl","*.avpr","*.avsc"],"awk":["*.awk"],"bat":["*.bat"],"batch":["*.bat"],"bazel":["*.BUILD","*.bazel","*.bazelrc","*.bzl","BUILD","MODULE.bazel","WORKSPACE","WORKSPACE.bazel"],"bitbake":["*.bb","*.bbappend","*.bbclass","*.conf","*.inc"],"brotli":["*.br"],"buildstream":["*.bst"],"bzip2":["*.bz2","*.tbz2"],"c":["*.[chH]","*.[chH].in","*.cats"],"cabal":["*.cabal"],"candid":["*.did"],"carp":["*.carp"],"cbor":["*.cbor"],"ceylon":["*.ceylon"],"clojure":["*.clj","*.cljc","*.cljs","*.cljx"],"cmake":["*.cmake","CMakeLists.txt"],"cmd":["*.bat","*.cmd"],"cml":["*.cml"],"coffeescript":["*.coffee"],"config":["*.cfg","*.conf","*.config","*.ini"],"coq":["*.v"],"cpp":["*.[ChH]","*.[ChH].in","*.[ch]pp","*.[ch]pp.in","*.[ch]xx","*.[ch]xx.in","*.cc","*.cc.in","*.hh","*.hh.in","*.inl"],"creole":["*.creole"],"crystal":["*.cr","*.ecr","Projectfile","shard.yml"],"cs":["*.cs"],"csharp":["*.cs"],"cshtml":["*.cshtml"],"csproj":["*.csproj"],"css":["*.css","*.scss"],"csv":["*.csv"],"cuda":["*.cu","*.cuh"],"cython":["*.pxd","*.pxi","*.pyx"],"d":["*.d"],"dart":["*.dart"],"devicetree":["*.dts","*.dtsi"],"dhall":["*.dhall"],"diff":["*.diff","*.patch"],"dita":["*.dita","*.ditamap","*.ditaval"],"docker":["*Dockerfile*"],"dockercompose":["docker-compose.*.yml","docker-compose.yml"],"dts":["*.dts","*.dtsi"],"dvc":["*.dvc","Dvcfile"],"ebuild":["*.ebuild","*.eclass"],"edn":["*.edn"],"elisp":["*.el"],"elixir":["*.eex","*.ex","*.exs","*.heex","*.leex","*.livemd"],"elm":["*.elm"],"erb":["*.erb"],"erlang":["*.erl","*.hrl"],"fennel":["*.fnl"],"fidl":["*.fidl"],"fish":["*.fish"],"flatbuffers":["*.fbs"],"fortran":["*.F","*.F77","*.F90","*.F95","*.f","*.f77","*.f90","*.f95","*.pfo"],"fsharp":["*.fs","*.fsi","*.fsx"],"fut":["*.fut"],"gap":["*.g","*.gap","*.gd","*.gi","*.tst"],"gn":["*.gn","*.gni"],"go":["*.go"],"gprbuild":["*.gpr"],"gradle":["*.gradle","*.gradle.kts","gradle-wrapper.*","gradle.properties","gradlew","gradlew.bat"],"graphql":["*.graphql","*.graphqls"],"groovy":["*.gradle","*.groovy"],"gzip":["*.gz","*.tgz"],"h":["*.h","*.hh","*.hpp"],"haml":["*.haml"],"hare":["*.ha"],"haskell":["*.c2hs","*.cpphs","*.hs","*.hsc","*.lhs"],"hbs":["*.hbs"],"hs":["*.hs","*.lhs"],"html":["*.ejs","*.htm","*.html"],"hy":["*.hy"],"idris":["*.idr","*.lidr"],"janet":["*.janet"],"java":["*.java","*.jsp","*.jspx","*.properties"],"jinja":["*.j2","*.jinja","*.jinja2"],"jl":["*.jl"],"js":["*.cjs","*.js","*.jsx","*.mjs","*.vue"],"json":["*.json","*.sarif","composer.lock"],"jsonl":["*.jsonl"],"julia":["*.jl"],"jupyter":["*.ipynb","*.jpynb"],"k":["*.k"],"kotlin":["*.kt","*.kts"],"lean":["*.lean"],"less":["*.less"],"license":["*[.-]LICEN[CS]E*","AGPL-*[0-9]*","APACHE-*[0-9]*","BSD-*[0-9]*","CC-BY-*","COPYING","COPYING[.-]*","COPYRIGHT","COPYRIGHT[.-]*","EULA","EULA[.-]*","GFDL-*[0-9]*","GNU-*[0-9]*","GPL-*[0-9]*","LGPL-*[0-9]*","LICEN[CS]E","LICEN[CS]E[.-]*","MIT-*[0-9]*","MPL-*[0-9]*","NOTICE","NOTICE[.-]*","OFL-*[0-9]*","PATENTS","PATENTS[.-]*","UNLICEN[CS]E","UNLICEN[CS]E[.-]*","agpl[.-]*","gpl[.-]*","lgpl[.-]*","licen[cs]e","licen[cs]e.*"],"lilypond":["*.ily","*.ly"],"lisp":["*.el","*.jl","*.lisp","*.lsp","*.sc","*.scm"],"lock":["*.lock","package-lock.json"],"log":["*.log"],"lua":["*.lua"],"lz4":["*.lz4"],"lzma":["*.lzma"],"m4":["*.ac","*.m4"],"make":["*.mak","*.mk","[Gg][Nn][Uu]makefile","[Gg][Nn][Uu]makefile.am","[Gg][Nn][Uu]makefile.in","[Mm]akefile","[Mm]akefile.am","[Mm]akefile.in"],"mako":["*.mako","*.mao"],"man":["*.[0-9][cEFMmpSx]","*.[0-9lnpx]"],"markdown":["*.markdown","*.md","*.mdown","*.mdwn","*.mdx","*.mkd","*.mkdn"],"matlab":["*.m"],"md":["*.markdown","*.md","*.mdown","*.mdwn","*.mdx","*.mkd","*.mkdn"],"meson":["meson.build","meson.options","meson_options.txt"],"minified":["*.min.css","*.min.html","*.min.js"],"mint":["*.mint"],"mk":["mkfile"],"ml":["*.ml"],"motoko":["*.mo"],"msbuild":["*.csproj","*.fsproj","*.proj","*.props","*.sln","*.targets","*.vcxproj"],"nim":["*.nim","*.nimble","*.nimf","*.nims"],"nix":["*.nix"],"objc":["*.h","*.m"],"objcpp":["*.h","*.mm"],"ocaml":["*.ml","*.mli","*.mll","*.mly"],"org":["*.org","*.org_archive"],"pants":["BUILD"],"pascal":["*.dpr","*.inc","*.lpr","*.pas","*.pp"],"pdf":["*.pdf"],"perl":["*.PL","*.perl","*.pl","*.plh","*.plx","*.pm","*.t"],"php":["*.php","*.php3","*.php4","*.php5","*.php7","*.php8","*.pht","*.phtml"],"po":["*.po"],"pod":["*.pod"],"postscript":["*.eps","*.ps"],"prolog":["*.P","*.pl","*.pro","*.prolog"],"protobuf":["*.proto"],"ps":["*.cdxml","*.ps1","*.ps1xml","*.psd1","*.psm1"],"puppet":["*.epp","*.erb","*.pp","*.rb"],"purs":["*.purs"],"py":["*.py","*.pyi"],"python":["*.py","*.pyi"],"qmake":["*.prf","*.pri","*.pro"],"qml":["*.qml"],"r":["*.R","*.Rmd","*.Rnw","*.r"],"racket":["*.rkt"],"raku":["*.p6","*.pl6","*.pm6","*.raku","*.rakudoc","*.rakumod","*.rakutest"],"rdoc":["*.rdoc"],"readme":["*README","README*"],"reasonml":["*.re","*.rei"],"red":["*.r","*.red","*.reds"],"rescript":["*.res","*.resi"],"robot":["*.robot"],"rst":["*.rst"],"ruby":["*.gemspec","*.rb","*.rbw",".irbrc","Gemfile","Rakefile","config.ru"],"rust":["*.rs"],"sass":["*.sass","*.scss"],"scala":["*.sbt","*.scala"],"sh":["*.bash","*.bashrc","*.csh","*.cshrc","*.ksh","*.kshrc","*.sh","*.tcsh","*.zsh",".bash_login",".bash_logout",".bash_profile",".bashrc",".cshrc",".kshrc",".login",".logout",".profile",".tcshrc",".zlogin",".zlogout",".zprofile",".zshenv",".zshrc","bash_login","bash_logout","bash_profile","bashrc","profile","zlogin","zlogout","zprofile","zshenv","zshrc"],"slim":["*.skim","*.slim","*.slime"],"smarty":["*.tpl"],"sml":["*.sig","*.sml"],"solidity":["*.sol"],"soy":["*.soy"],"spark":["*.spark"],"spec":["*.spec"],"sql":["*.psql","*.sql"],"stylus":["*.styl"],"sv":["*.h","*.sv","*.svh","*.v","*.vg"],"svelte":["*.svelte"],"svg":["*.svg"],"swift":["*.swift"],"swig":["*.def","*.i"],"systemd":["*.automount","*.conf","*.device","*.link","*.mount","*.path","*.scope","*.service","*.slice","*.socket","*.swap","*.target","*.timer"],"taskpaper":["*.taskpaper"],"tcl":["*.tcl"],"tex":["*.bib","*.cls","*.dtx","*.ins","*.ltx","*.sty","*.tex"],"texinfo":["*.texi"],"textile":["*.textile"],"tf":["*.auto.tfvars","*.auto.tfvars.json","*.terraform.lock.hcl","*.terraformrc","*.tf","*.tf.json","*.tfrc","terraform.rc","terraform.tfvars","terraform.tfvars.json"],"thrift":["*.thrift"],"toml":["*.toml","Cargo.lock"],"ts":["*.cts","*.mts","*.ts","*.tsx"],"twig":["*.twig"],"txt":["*.txt"],"typescript":["*.cts","*.mts","*.ts","*.tsx"],"typoscript":["*.ts","*.typoscript"],"usd":["*.usd","*.usda","*.usdc"],"v":["*.v","*.vsh"],"vala":["*.vala"],"vb":["*.vb"],"vcl":["*.vcl"],"verilog":["*.sv","*.svh","*.v","*.vh"],"vhdl":["*.vhd","*.vhdl"],"vim":["*.vim",".gvimrc",".vimrc","_gvimrc","_vimrc","gvimrc","vimrc"],"vimscript":["*.vim",".gvimrc",".vimrc","_gvimrc","_vimrc","gvimrc","vimrc"],"vue":["*.vue"],"webidl":["*.idl","*.webidl","*.widl"],"wgsl":["*.wgsl"],"wiki":["*.mediawiki","*.wiki"],"xml":["*.dtd","*.rng","*.sch","*.xhtml","*.xjb","*.xml","*.xml.dist","*.xsd","*.xsl","*.xslt"],"xz":["*.txz","*.xz"],"yacc":["*.y"],"yaml":["*.yaml","*.yml"],"yang":["*.yang"],"z":["*.Z"],"zig":["*.zig"],"zsh":["*.zsh",".zlogin",".zlogout",".zprofile",".zshenv",".zshrc","zlogin","zlogout","zprofile","zshenv","zshrc"],"zstd":["*.zst","*.zstd"]};

// ---------- output ----------
let outBuf = [], outLen = 0;
function out(s) { outBuf.push(s); outLen += s.length; if (outLen > 65536) flush(); }
function outRaw(s) { // latin1 string -> raw bytes
  flush();
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  std.out.write(b.buffer, 0, b.length);
}
function flush() { if (outBuf.length) { std.out.puts(outBuf.join("")); outBuf = []; outLen = 0; } }
function err(s) { flush(); std.err.puts("rg: " + s + "\n"); }
function die(s) { err(s); std.out.flush(); std.exit(2); }

// ---------- arguments ----------
const o = {
  files: false, hidden: false, noIgnore: false, noIgnoreVcs: false, follow: false, maxDepth: Infinity,
  globs: [], sort: null, maxColumns: 0, multiline: false, dotall: false, icase: false,
  mode: "lines", lineNumber: false, after: 0, before: 0, patterns: [], types: [], withFilename: null,
};
const posArgs = [];
const argv = scriptArgs.slice(1);
function num(v, f) { const n = parseInt(v, 10); if (isNaN(n) || n < 0) die(`invalid value '${v}' for ${f}`); return n; }
for (let i = 0; i < argv.length; i++) {
  let a = argv[i];
  if (a === "--") { posArgs.push(...argv.slice(i + 1)); break; }
  if (!a.startsWith("-") || a === "-") { posArgs.push(a); continue; }
  let val = null;
  if (a.startsWith("--") && a.indexOf("=") > 0) { val = a.slice(a.indexOf("=") + 1); a = a.slice(0, a.indexOf("=")); }
  else if (/^-[ABCjmdteg]./.test(a)) { val = a.slice(2); a = a.slice(0, 2); }
  const next = () => { if (val !== null) return val; if (i + 1 >= argv.length) die(`missing value for ${a}`); return argv[++i]; };
  switch (a) {
    case "--version": case "-V": std.out.puts(VERSION); std.exit(0);
    case "--type-list": for (const k of Object.keys(TYPES).sort()) out(`${k}: ${TYPES[k].join(", ")}\n`); flush(); std.exit(0);
    case "--files": o.files = true; break;
    case "--hidden": case "-.": o.hidden = true; break;
    case "--no-hidden": o.hidden = false; break;
    case "--no-ignore": o.noIgnore = true; break;
    case "--no-ignore-vcs": o.noIgnoreVcs = true; break;
    case "--follow": case "-L": o.follow = true; break;
    case "--max-depth": case "-d": case "--maxdepth": o.maxDepth = num(next(), a); break;
    case "--glob": case "-g": o.globs.push(next()); break;
    case "--sort": o.sort = next(); if (!["path", "modified", "accessed", "created", "none"].includes(o.sort)) die(`invalid sort '${o.sort}'`); break;
    case "--sortr": next(); break;
    case "--threads": case "-j": next(); break;
    case "--no-config": case "--no-heading": case "--no-messages": break;
    case "--color": next(); break;
    case "--max-columns": case "-M": o.maxColumns = num(next(), a); break;
    case "--multiline": case "-U": o.multiline = true; break;
    case "--multiline-dotall": o.dotall = true; break;
    case "--ignore-case": case "-i": o.icase = true; break;
    case "--case-sensitive": case "-s": o.icase = false; break;
    case "--files-with-matches": case "-l": o.mode = "files"; break;
    case "--count": case "-c": o.mode = "count"; break;
    case "--line-number": case "-n": o.lineNumber = true; break;
    case "--no-line-number": case "-N": o.lineNumber = false; break;
    case "--with-filename": case "-H": o.withFilename = true; break;
    case "--no-filename": case "-I": o.withFilename = false; break;
    case "--after-context": case "-A": o.after = num(next(), a); break;
    case "--before-context": case "-B": o.before = num(next(), a); break;
    case "--context": case "-C": o.after = o.before = num(next(), a); break;
    case "--regexp": case "-e": o.patterns.push(next()); break;
    case "--type": case "-t": o.types.push(next()); break;
    default: die(`unrecognized flag ${a}\n\nnxrg supports only the subset of ripgrep that Claude Code uses.`);
  }
}
if (!o.files && o.patterns.length === 0) {
  if (posArgs.length === 0) die("ripgrep requires at least one pattern to execute a search");
  o.patterns.push(posArgs.shift());
}
const roots = posArgs.length ? posArgs : ["./"];
const CWD = os.getcwd()[0];

// ---------- globs (gitignore syntax) ----------
function globToRe(g) {
  // g: glob without leading "!" or trailing "/". "*" and "?" do not match "/".
  let re = "", i = 0;
  const n = g.length;
  while (i < n) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*" && (i === 0 || g[i - 1] === "/") && (i + 2 === n || g[i + 2] === "/")) {
      if (i + 2 === n) { re += i === 0 ? ".*" : ".*"; i += 2; }          // "**" or "x/**"
      else { re += "(?:.*/)?"; i += 3; }                                 // "**/"
      continue;
    }
    if (c === "*") { re += "[^/]*"; i++; continue; }
    if (c === "?") { re += "[^/]"; i++; continue; }
    if (c === "\\" && i + 1 < n) { re += escRe(g[i + 1]); i += 2; continue; }
    if (c === "[") {
      let j = i + 1;
      if (g[j] === "!" || g[j] === "^") j++;
      if (g[j] === "]") j++;
      while (j < n && g[j] !== "]") j++;
      if (j >= n) { re += "\\["; i++; continue; }
      let body = g.slice(i + 1, j);
      if (body[0] === "!") body = "^" + body.slice(1);
      re += "[" + body.replace(/\\/g, "\\\\").replace(/\[/g, "\\[") + "]";
      i = j + 1; continue;
    }
    if (c === "{") {
      // brace alternation (no nesting)
      const j = g.indexOf("}", i);
      if (j > 0) {
        re += "(?:" + g.slice(i + 1, j).split(",").map((p) => globToRe(p).slice(1, -1)).join("|") + ")";
        i = j + 1; continue;
      }
    }
    re += escRe(c); i++;
  }
  return "^" + re + "$";
}
function escRe(c) { return /[\\^$.*+?()[\]{}|\/-]/.test(c) ? "\\" + c : c; }

// One gitignore-style line -> rule. Returns null for blank and comment lines.
function parseRule(line) {
  if (line.endsWith("\r")) line = line.slice(0, -1);
  if (line === "" || line[0] === "#") return null;
  line = line.replace(/(^|[^\\])\s+$/, "$1");
  if (line === "") return null;
  let neg = false;
  if (line[0] === "!") { neg = true; line = line.slice(1); }
  else if (line.startsWith("\\!") || line.startsWith("\\#")) line = line.slice(1);
  let dirOnly = false;
  if (line.endsWith("/") && line.length > 1) { dirOnly = true; line = line.slice(0, -1); }
  if (line.indexOf("/") >= 0) { if (line[0] === "/") line = line.slice(1); }
  else if (!line.startsWith("**")) line = "**/" + line;
  let re;
  try { re = new RegExp(globToRe(line)); } catch (e) { return null; }
  return { re, neg, dirOnly };
}
// Last matching rule wins. Returns 1 (ignore), -1 (whitelist) or 0 (no match).
function matchRules(rules, rel, isDir) {
  for (let k = rules.length - 1; k >= 0; k--) {
    const r = rules[k];
    if (r.dirOnly && !isDir) continue;
    if (r.re.test(rel)) return r.neg ? -1 : 1;
  }
  return 0;
}

// --glob overrides: rooted at the current directory. "!g" ignores, "g" whitelists.
const overrides = [];
let numWhitelist = 0;
for (const g of o.globs) {
  let s = g, neg = false;
  if (s[0] === "!") { neg = true; s = s.slice(1); }
  const r = parseRule(s);
  if (!r) continue;
  r.neg = !neg; // override semantics are inverted: a plain glob whitelists
  if (!neg) numWhitelist++;
  overrides.push(r);
}
function overrideRel(p) {
  if (p.startsWith(CWD + "/")) p = p.slice(CWD.length + 1);
  else if (p === CWD) p = "";
  while (p.startsWith("./")) p = p.slice(2);
  return p;
}
function matchOverride(p, isDir) {
  if (!overrides.length) return 0;
  const m = matchRules(overrides, overrideRel(p), isDir);
  if (m === 0 && numWhitelist > 0 && !isDir) return 1;
  return m;
}

// --type: whitelist of file name globs.
const typeRes = [];
for (const t of o.types) {
  if (t === "all") continue;
  if (!TYPES[t]) die(`unrecognized file type: ${t}`);
  for (const g of TYPES[t]) typeRes.push(new RegExp(globToRe(g)));
}

// ---------- ignore files ----------
function readText(p) { try { return std.loadFile(p); } catch (e) { return null; } }
function exists(p) { return os.lstat(p)[1] === 0; }
function loadRules(p) {
  const t = readText(p);
  if (t == null) return [];
  const rules = [];
  for (const line of t.split("\n")) { const r = parseRule(line); if (r) rules.push(r); }
  return rules;
}
// Rules of one directory, highest precedence first: .rgignore, .ignore, .gitignore, .git/info/exclude.
function dirRules(dir, inGit) {
  if (o.noIgnore) return null;
  const sets = [];
  const add = (r) => { if (r.length) sets.push(r); };
  add(loadRules(dir + "/.rgignore"));
  add(loadRules(dir + "/.ignore"));
  if (inGit && !o.noIgnoreVcs) {
    add(loadRules(dir + "/.gitignore"));
    if (exists(dir + "/.git")) add(loadRules(dir + "/.git/info/exclude"));
  }
  return sets.length ? { dir, sets } : null;
}
// stack: list of {dir, sets}, deepest last. Deepest match decides.
function matchIgnore(stack, abs, isDir) {
  for (let k = stack.length - 1; k >= 0; k--) {
    const f = stack[k];
    const rel = abs.slice(f.dir === "/" ? 1 : f.dir.length + 1);
    for (const rules of f.sets) {
      const m = matchRules(rules, rel, isDir);
      if (m) return m;
    }
  }
  return 0;
}
function absPath(p) {
  let a = p[0] === "/" ? p : CWD + "/" + p;
  const parts = [];
  for (const s of a.split("/")) {
    if (s === "" || s === ".") continue;
    if (s === "..") parts.pop(); else parts.push(s);
  }
  return "/" + parts.join("/");
}
function parentDir(a) { const i = a.lastIndexOf("/"); return i <= 0 ? "/" : a.slice(0, i); }
// Is directory a (absolute) inside a git work tree?
function gitAt(a) {
  for (let d = a; ; d = parentDir(d)) {
    if (exists((d === "/" ? "" : d) + "/.git")) return true;
    if (d === "/") return false;
  }
}

// ---------- regex ----------
const POSIX = {
  alnum: "0-9A-Za-z", alpha: "A-Za-z", ascii: "\\x00-\\x7F", blank: "\\t ", cntrl: "\\x00-\\x1F\\x7F",
  digit: "0-9", graph: "!-~", lower: "a-z", print: " -~", punct: "!-\\/:-@\\[-`{-~", space: "\\t\\n\\v\\f\\r ",
  upper: "A-Z", word: "0-9A-Za-z_", xdigit: "0-9A-Fa-f",
};
// Translate Rust regex syntax to JavaScript (u mode). Returns {src, flags}.
// pre: build the line-mode prefilter. Outside classes, ".", "\s", "\W", "\D" and "[^...]" then
// cannot match "\n", so one match cannot run past the end of its line (no quadratic scans).
function translate(p, pre) {
  let flags = "";
  let m;
  while ((m = /^\(\?([imsxU]+)\)/.exec(p))) {
    for (const f of m[1]) if (f === "i" && !flags.includes("i")) flags += "i";
    else if (f === "s" && !flags.includes("s")) flags += "s";
    p = p.slice(m[0].length);
  }
  let r = "", inCls = false, nest = 0, i = 0;
  const closers = [0]; // per open group: number of "(?flags:" groups to close with it
  const SYN = "^$\\.*+?()[]{}|/";
  while (i < p.length) {
    const c = p[i];
    if (c === "\\") {
      const d = p[i + 1];
      if (d === undefined) { r += "\\\\"; i++; continue; }
      if (pre && !inCls && (d === "s" || d === "W" || d === "D")) { r += "[^" + (d === "s" ? "\\S" : "\\" + d.toLowerCase()) + "\\n]"; i += 2; continue; }
      if (d === "A" && !inCls) { r += "^"; i += 2; continue; }
      if (d === "z" && !inCls) { r += "$"; i += 2; continue; }
      if (d === "<" && !inCls) { r += "\\b(?=\\w)"; i += 2; continue; }
      if (d === ">" && !inCls) { r += "\\b(?<=\\w)"; i += 2; continue; }
      if ((d === "p" || d === "P") && /[A-Za-z]/.test(p[i + 2] || "") ) { r += "\\" + d + "{" + p[i + 2] + "}"; i += 3; continue; }
      if ((d === "p" || d === "P") && p[i + 2] === "{") {
        const j = p.indexOf("}", i);
        let name = p.slice(i + 3, j);
        if (!name.includes("=")) { try { new RegExp("\\p{" + name + "}", "u"); } catch (e) { name = "Script=" + name; } }
        r += "\\" + d + "{" + name + "}"; i = j + 1; continue;
      }
      if (d === "x" && p[i + 2] === "{") { const j = p.indexOf("}", i); r += "\\u{" + p.slice(i + 3, j) + "}"; i = j + 1; continue; }
      if (/[A-Za-z0-9]/.test(d) || SYN.includes(d) || (inCls && d === "-")) { r += c + d; i += 2; continue; }
      r += d === " " ? " " : "\\x" + d.charCodeAt(0).toString(16).padStart(2, "0"); i += 2; continue;
    }
    if (inCls) {
      if (c === "[" && p[i + 1] === ":") {
        const j = p.indexOf(":]", i + 2);
        const name = j > 0 ? p.slice(i + 2, j) : "";
        if (POSIX[name]) { r += POSIX[name]; i = j + 2; continue; }
        if (name[0] === "^" && POSIX[name.slice(1)]) die(`negated POSIX class [:${name}:] is not supported by nxrg`);
      }
      if (c === "[") { // nested class: Rust takes the union, so drop the inner brackets
        if (p[i + 1] === "^") die("negated nested classes are not supported by nxrg");
        nest++; i++; continue;
      }
      if (c === "]" && nest > 0) { nest--; i++; continue; }
      if (c === "]") { inCls = false; r += c; i++; continue; }
      r += c; i++; continue;
    }
    if (c === "[") {
      inCls = true; r += c; i++;
      if (p[i] === "^") { r += pre ? "^\\n" : "^"; i++; }
      if (p[i] === "]") { r += "\\]"; i++; }
      continue;
    }
    if (c === "(" && p.startsWith("(?P<", i)) { r += "(?<"; i += 4; closers.push(0); continue; }
    if (c === "(") {
      const fm = /^\(\?([a-zA-Z]*)(?:-([a-zA-Z]*))?\)/.exec(p.slice(i));
      if (fm) { // inline flags in the middle: apply to the rest of the enclosing group
        const on = fm[1] || "", off = fm[2] || "";
        if (/[^ims]/.test(on + off)) die(`inline flag (?${on}${off ? "-" + off : ""}) is not supported by nxrg`);
        const on2 = on.replace("m", ""), off2 = off.replace("m", "");
        if (on2 || off2) { r += "(?" + on2 + (off2 ? "-" + off2 : "") + ":"; closers[closers.length - 1]++; }
        i += fm[0].length; continue;
      }
      closers.push(0); r += c; i++; continue;
    }
    if (c === ")") { r += ")".repeat(closers.pop() || 0) + ")"; if (!closers.length) closers.push(0); i++; continue; }
    if (pre && c === ".") { r += "[^\\n]"; i++; continue; }
    r += c; i++;
  }
  r += ")".repeat(closers[0] || 0);
  return { src: r, flags };
}
function buildRegex() {
  const parts = o.patterns.map((p) => {
    if (!o.multiline && (p.includes("\n") || /(^|[^\\])(\\\\)*\\n/.test(p))) {
      die('the literal "\\n" is not allowed in a regex\n\nConsider enabling multiline mode with the --multiline flag (or -U for short).\nWhen multiline mode is enabled, new line characters can be matched.');
    }
    return p;
  });
  const mk = (extra, pre) => {
    const ts = parts.map((p) => translate(p, pre));
    let f = o.icase ? "i" : "";
    for (const t of ts) for (const x of t.flags) if (!f.includes(x)) f += x;
    const src = ts.length === 1 ? ts[0].src : ts.map((t) => "(?:" + t.src + ")").join("|");
    for (const x of extra) if (!f.includes(x)) f += x;
    try { return new RegExp(src, f + "u"); } catch (e) {}
    try { return new RegExp(src, f); } catch (e) {
      die(`regex parse error:\n    ${o.patterns.join("|")}\nerror: ${e.message}`);
    }
  };
  if (o.multiline) return { g: mk(o.dotall ? "gms" : "gm") };
  return { g: mk("gm", true), line: mk("s", false) };
}

// ---------- file reading ----------
function isValidUtf8(b) {
  for (let i = 0; i < b.length;) {
    const c = b[i];
    if (c < 0x80) { i++; continue; }
    const n = c >= 0xC2 && c <= 0xDF ? 1 : c >= 0xE0 && c <= 0xEF ? 2 : c >= 0xF0 && c <= 0xF4 ? 3 : -1;
    if (n < 0) return false;
    for (let k = 1; k <= n; k++) if (i + k >= b.length || (b[i + k] & 0xC0) !== 0x80) return false;
    i += n + 1;
  }
  return true;
}
function latin1(b) {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return s;
}
// Returns {text, raw} or null on error. raw: true means latin1 text (invalid UTF-8 in the file).
function loadFile(p, sniff) {
  if (sniff) { // skip a binary file without reading all of it
    const fd = os.open(p, os.O_RDONLY);
    if (fd < 0) return null;
    const head = new Uint8Array(65536);
    const n = os.read(fd, head.buffer, 0, head.length);
    os.close(fd);
    if (n > 0 && head.subarray(0, n).indexOf(0) >= 0) return { binary: true };
  }
  let text;
  try { text = std.loadFile(p); } catch (e) { text = null; }
  if (text == null) return null;
  if (text.indexOf("\uFFFD") >= 0) {
    const b = std.loadFile(p, { binary: true });
    if (b && !isValidUtf8(b)) return { text: latin1(b), raw: true };
  }
  return { text, raw: false };
}

// ---------- search ----------
const RX = o.files ? null : buildRegex();
const ctxOn = o.after > 0 || o.before > 0;
let anyOutput = false, hadError = false, printedGroup = false;

function utf8Len(s) {
  let n = s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x80) n += c >= 0x800 ? (c >= 0xD800 && c <= 0xDBFF ? 1 : 2) : 1;
    if (c >= 0xD800 && c <= 0xDBFF) { i++; }
  }
  return n;
}
function lineStarts(text) {
  const st = [0];
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) st.push(i + 1);
  if (st[st.length - 1] === text.length) st.pop(); // final terminator does not start a line
  if (text.length === 0) st.pop();
  return st;
}
function lineOf(st, idx) { // binary search: index of the line that contains idx
  let lo = 0, hi = st.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (st[mid] <= idx) lo = mid; else hi = mid - 1; }
  return lo;
}

// Returns {lines: sorted array of 0-based matching line numbers, groups: count, st}
function findMatches(text) {
  if (text.length === 0) return null;
  let st = null;
  const lines = [];
  let groups = 0;
  if (!o.multiline) {
    const g = RX.g, lt = RX.line;
    let pos = 0, cur = -1;
    while (pos <= text.length) {
      g.lastIndex = pos;
      const m = g.exec(text);
      if (!m) break;
      const idx = m.index;
      if (idx === text.length && (text.length === 0 || text[text.length - 1] === "\n")) break;
      const s = text.lastIndexOf("\n", idx - 1) + 1;
      let e = text.indexOf("\n", idx);
      if (e < 0) e = text.length;
      lt.lastIndex = 0;
      if (lt.test(text.slice(s, e))) {
        if (!st) st = lineStarts(text);
        cur = lineOf(st, s);
        lines.push(cur); groups++;
      }
      pos = e + 1;
    }
  } else {
    const g = RX.g;
    g.lastIndex = 0;
    let lastEnd = -1;
    for (;;) {
      const m = g.exec(text);
      if (!m) break;
      const s = m.index, e = s + m[0].length;
      g.lastIndex = e > s ? e : s + 1;
      if (s >= text.length && text[text.length - 1] === "\n") break;
      if (!st) st = lineStarts(text);
      const sl = lineOf(st, s), el = lineOf(st, e > s ? e - 1 : s);
      if (sl > lastEnd) { groups++; for (let k = sl; k <= el; k++) lines.push(k); lastEnd = el; }
      else if (el > lastEnd) { for (let k = lastEnd + 1; k <= el; k++) lines.push(k); lastEnd = el; }
      if (g.lastIndex > text.length) break;
    }
  }
  return lines.length ? { lines, groups, st } : null;
}

function lineText(text, st, k) {
  let e = k + 1 < st.length ? st[k + 1] - 1 : text.length;
  if (k + 1 >= st.length && text[e - 1] === "\n") e--;
  return text.slice(st[k], e);
}

function searchFile(path, display, explicit, withName) {
  const f = loadFile(path, !explicit);
  if (f && f.binary) return;
  if (!f) { err(`${display}: Permission denied (os error 13)`); hadError = true; return; }
  let text = f.text;
  const nul = text.indexOf("\0");
  let binary = false;
  if (nul >= 0) {
    if (!explicit) return;
    binary = true;
  }
  const r = findMatches(text);
  if (!r) return;
  anyOutput = true;
  const emit = f.raw ? (s) => outRaw(s) : out;
  const prefix = withName ? display : "";
  if (o.mode === "files") { out(display + "\n"); return; }
  if (o.mode === "count") { out((withName ? display + ":" : "") + r.groups + "\n"); return; }
  if (binary) { out(`${withName ? display + ": " : ""}binary file matches (found "\\0" byte around offset ${nul})\n`); return; }
  const st = r.st, nLines = st.length;
  const isMatch = new Set(r.lines);
  let last = -1; // last printed line in this file
  const pr = (k, match) => {
    if (ctxOn && printedGroup && (last < 0 || k > last + 1)) out("--\n");
    printedGroup = true;
    let t = lineText(text, st, k);
    let sep = match ? ":" : "-";
    if (o.maxColumns > 0 && (f.raw ? t.length : (t.length > o.maxColumns ? t.length : utf8Len(t))) > o.maxColumns) {
      out((withName ? prefix + sep : "") + (o.lineNumber ? (k + 1) + sep : "") + (match ? "[Omitted long matching line]" : "[Omitted long context line]") + "\n");
    } else {
      const head = (withName ? prefix + sep : "") + (o.lineNumber ? (k + 1) + sep : "");
      if (f.raw) { out(head); emit(t + "\n"); } else out(head + t + "\n");
    }
    last = k;
  };
  for (const k of r.lines) {
    if (k <= last) continue;
    const from = Math.max(last + 1, k - o.before);
    for (let j = from; j < k; j++) pr(j, isMatch.has(j));
    pr(k, true);
    // after context: print until a later match takes over
    let j = k + 1, left = o.after;
    while (left > 0 && j < nLines) {
      if (isMatch.has(j)) break;
      pr(j, false); j++; left--;
    }
  }
}

// ---------- directory listing ----------
// The OPENSTEP nxnode build reads the 4.3BSD "struct direct" with the POSIX "struct dirent" layout,
// so os.readdir returns names that start 4 bytes late. If os.readdir does not return "." and "..",
// read the UFS directory file directly: records of {u32 ino, u16 reclen, u16 namlen, name}.
let rawDirs = null;
function readDirRaw(abs) {
  const fd = os.open(abs, os.O_RDONLY);
  if (fd < 0) return [null, 1];
  const chunks = [];
  let total = 0;
  for (;;) {
    const b = new Uint8Array(65536);
    const n = os.read(fd, b.buffer, 0, b.length);
    if (n <= 0) break;
    chunks.push(b.subarray(0, n)); total += n;
  }
  os.close(fd);
  const buf = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { buf.set(c, p); p += c.length; }
  const dv = new DataView(buf.buffer);
  const names = [];
  for (let off = 0; off + 8 <= total;) {
    const ino = dv.getUint32(off, true), rl = dv.getUint16(off + 4, true), nl = dv.getUint16(off + 6, true);
    if (rl < 8 || off + 8 + nl > total) return [null, 1];
    if (ino) {
      let nm = "";
      for (let k = 0; k < nl; k++) nm += String.fromCharCode(buf[off + 8 + k]);
      try { nm = decodeURIComponent(escape(nm)); } catch (e) {}
      names.push(nm);
    }
    off += rl;
  }
  return [names, 0];
}
function readDir(abs) {
  if (rawDirs === null) {
    const [t] = os.readdir("/");
    rawDirs = !(t && t.includes(".") && t.includes(".."));
  }
  return rawDirs ? readDirRaw(abs) : os.readdir(abs);
}

// ---------- walk ----------
function joinPath(dir, name) { return dir.endsWith("/") ? dir + name : dir + "/" + name; }
const collected = []; // for --sort
function visitFile(path, abs, explicit, withName) {
  if (o.sort && o.sort !== "none" && o.sort !== "path") { // the walk is already in path order
    let key = path;
    { const [s] = os.stat(abs); key = s ? (o.sort === "modified" ? s.mtime : o.sort === "accessed" ? s.atime : s.ctime) : 0; }
    collected.push({ path, abs, explicit, withName, key });
    return;
  }
  handle(path, abs, explicit, withName);
}
function handle(path, abs, explicit, withName) {
  if (o.files) { out(path + "\n"); anyOutput = true; return; }
  searchFile(abs, path, explicit, withName);
}
// Decide if an entry is skipped. Order follows the ignore crate: overrides, ignore files, types, hidden.
function skipped(path, abs, name, isDir, stack) {
  const ov = matchOverride(path[0] === "/" ? path : abs, isDir);
  if (ov === 1) return true;
  if (ov === -1) return false;
  let white = false;
  if (stack.length) {
    const m = matchIgnore(stack, abs, isDir);
    if (m === 1) return true;
    if (m === -1) white = true;
  }
  if (!isDir && typeRes.length) {
    if (!typeRes.some((re) => re.test(name))) return true;
    white = true;
  }
  if (!white && !o.hidden && name[0] === ".") return true;
  return false;
}
function walkDir(path, abs, depth, stack, inGit, seen) {
  if (depth >= o.maxDepth) return;
  const [names, e] = readDir(abs);
  if (e) { err(`${path}: Permission denied (os error 13)`); hadError = true; return; }
  names.sort();
  for (const name of names) {
    if (name === "." || name === "..") continue;
    const cabs = abs === "/" ? "/" + name : abs + "/" + name;
    const cpath = joinPath(path, name);
    let [st, le] = os.lstat(cabs);
    if (le) continue;
    let type = st.mode & os.S_IFMT;
    if (type === os.S_IFLNK) {
      if (!o.follow) continue;
      const [t2, e2] = os.stat(cabs);
      if (e2) continue;
      st = t2; type = st.mode & os.S_IFMT;
    }
    const isDir = type === os.S_IFDIR;
    if (!isDir && type !== os.S_IFREG) continue;
    if (skipped(cpath, cabs, name, isDir, stack)) continue;
    if (isDir) {
      const key = st.dev + ":" + st.ino;
      if (o.follow && seen.has(key)) continue;
      seen.add(key);
      const git = inGit || exists(cabs + "/.git");
      const r = dirRules(cabs, git);
      walkDir(cpath, cabs, depth + 1, r ? stack.concat([r]) : stack, git, seen);
      seen.delete(key);
    } else {
      visitFile(cpath, cabs, false, withNameFor(false));
    }
  }
}
let singleFile = false;
function withNameFor(explicitFile) { return o.withFilename !== null ? o.withFilename : !(explicitFile && singleFile); }

for (const root of roots) {
  const abs = absPath(root);
  const [st, e] = os.stat(abs);
  if (e) { err(`${root}: IO error for operation on ${root}: No such file or directory (os error 2)`); hadError = true; continue; }
  if ((st.mode & os.S_IFMT) === os.S_IFDIR) {
    // Ignore rules of the parent directories, outermost first.
    const stack = [];
    if (!o.noIgnore) {
      const chain = [];
      for (let d = abs; ; d = parentDir(d)) { chain.unshift(d); if (d === "/") break; }
      for (const d of chain) { const r = dirRules(d, gitAt(d)); if (r) stack.push(r); }
    }
    walkDir(root, abs, 0, stack, gitAt(abs), new Set([st.dev + ":" + st.ino]));
  } else {
    singleFile = roots.length === 1;
    visitFile(root, abs, true, withNameFor(true));
  }
}
if (collected.length) {
  collected.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  for (const c of collected) handle(c.path, c.abs, c.explicit, c.withName);
}
flush();
std.out.flush();
std.exit(hadError ? 2 : anyOutput ? 0 : 1);
