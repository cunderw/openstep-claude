// child_process.js: spawn/exec on top of qjs:os exec, pipes and waitpid.
import { Buffer } from "buffer/index.js";
import { EventEmitter } from "events/events.js";
import { Readable, Writable } from "readable-stream/lib/ours/browser.js";
import { os, std, toU8, writeAll } from "./core.js";
import process from "./process.js";

const WNOHANG = os.WNOHANG ?? 1;
const SIG = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGTERM: 15, SIGUSR1: 30, SIGUSR2: 31 };
const SIGNAME = Object.fromEntries(Object.entries(SIG).map(([k, v]) => [v, k]));

function which(cmd, envPath) {
  if (cmd.includes("/")) return cmd;
  for (const d of (envPath || "/bin:/usr/bin").split(":")) {
    if (!d) continue;
    const p = d + "/" + cmd;
    const [st, err] = os.stat(p);
    if (!err && (st.mode & 0o170000) === 0o100000 && st.mode & 0o111) return p;
  }
  return null;
}

function envList(env) {
  return Object.fromEntries(Object.entries(env || process.env).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
}

function shellArgs(cmd, shell) {
  const sh = typeof shell === "string" ? shell : "/bin/sh";
  return [sh, "-c", cmd];
}

function decodeStatus(st) {
  const sig = st & 0x7f;
  if (sig === 0) return { code: (st >> 8) & 0xff, signal: null };
  return { code: null, signal: SIGNAME[sig] || "SIG" + sig };
}

const children = new Set();
let reaper = null;
function startReaper() {
  if (reaper) return;
  reaper = setInterval(() => {
    for (const c of [...children]) {
      const [pid, st] = os.waitpid(c.pid, WNOHANG);
      if (pid === c.pid) { children.delete(c); c._exited(st); }
    }
    if (!children.size) { clearInterval(reaper); reaper = null; }
  }, 20);
}

// Each pipe fd is closed exactly once, and never touched after that: the number can
// belong to a new socket or file at once, and a second close or setReadHandler(fd, null)
// would silently close or detach it (seen 2026-12-02: fetch sockets that never got data).
function readerStream(fd) {
  let reading = false, closed = false;
  const closeFd = () => { if (closed) return; closed = true; os.setReadHandler(fd, null); try { os.close(fd); } catch {} };
  const r = new Readable({
    read() {
      if (reading || closed) return;
      reading = true;
      os.setReadHandler(fd, () => {
        const buf = new ArrayBuffer(65536);
        const n = os.read(fd, buf, 0, buf.byteLength);
        if (n <= 0) { closeFd(); reading = false; r.push(null); return; }
        if (!r.push(Buffer.from(buf, 0, n))) { os.setReadHandler(fd, null); reading = false; }
      });
    },
    destroy(err, cb) { closeFd(); cb(err); },
  });
  return r;
}

function writerStream(fd) {
  let closed = false;
  const closeFd = () => { if (closed) return; closed = true; try { os.close(fd); } catch {} };
  const w = new Writable({
    write(chunk, enc, cb) { if (closed) { cb(Object.assign(new Error("write EPIPE"), { code: "EPIPE" })); return; } try { writeAll(fd, typeof chunk === "string" ? Buffer.from(chunk, enc) : chunk); cb(); } catch (e) { cb(e); } },
    final(cb) { closeFd(); cb(); },
    destroy(err, cb) { closeFd(); cb(err); },
  });
  return w;
}

export class ChildProcess extends EventEmitter {
  constructor() {
    super();
    this.pid = undefined; this.exitCode = null; this.signalCode = null; this.killed = false;
    this.stdin = null; this.stdout = null; this.stderr = null; this.stdio = [null, null, null];
    this.spawnfile = ""; this.spawnargs = [];
  }
  kill(sig = "SIGTERM") {
    if (this.exitCode !== null || this.signalCode !== null || !this.pid) return false;
    const n = typeof sig === "number" ? sig : SIG[sig] ?? 15;
    os.kill(this.pid, n);
    this.killed = true;
    return true;
  }
  ref() { return this; }
  unref() { return this; }
  _exited(st) {
    const { code, signal } = decodeStatus(st);
    this.exitCode = code; this.signalCode = signal;
    const done = () => { this.emit("exit", code, signal); this.emit("close", code, signal); };
    const pending = [this.stdout, this.stderr].filter(s => s && !s.readableEnded && !s.destroyed);
    if (!pending.length) { setTimeout(done, 0); return; }
    let n = pending.length;
    const one = () => { if (--n === 0) setTimeout(done, 0); };
    for (const s of pending) { s.once("end", one); s.once("close", () => { if (n > 0) one(); }); }
    // Data that nobody reads must not block the exit event.
    for (const s of pending) if (!s.listenerCount("data") && !s._readableState.pipes.length) s.resume();
  }
}

function setupStdio(opt, idx) {
  // returns [childFd, parentFd|null, mode]
  if (opt === "inherit" || opt === idx || (idx === 0 && opt === process.stdin) || (idx > 0 && (opt === process.stdout || opt === process.stderr))) return [idx, null, "inherit"];
  if (opt === "ignore") {
    const fd = os.open("/dev/null", idx === 0 ? os.O_RDONLY : os.O_WRONLY);
    return [fd, null, "ignore"];
  }
  if (typeof opt === "number") return [opt, null, "fd"];
  if (opt && typeof opt === "object" && typeof opt.fd === "number") return [opt.fd, null, "fd"];
  const [rd, wr] = os.pipe();
  return idx === 0 ? [rd, wr, "pipe"] : [wr, rd, "pipe"];
}

export function spawn(cmd, args, options) {
  if (!Array.isArray(args)) { options = args; args = []; }
  options = options || {};
  const child = new ChildProcess();
  let argv = [cmd, ...(args || []).map(String)];
  if (options.shell) argv = shellArgs([cmd, ...(args || [])].join(" "), options.shell);
  const env = envList(options.env);
  const file = which(argv[0], env.PATH);
  child.spawnfile = argv[0];
  child.spawnargs = argv;
  if (!file) {
    const e = Object.assign(new Error(`spawn ${argv[0]} ENOENT`), { code: "ENOENT", errno: -2, syscall: "spawn " + argv[0], path: argv[0], spawnargs: argv.slice(1) });
    setTimeout(() => { child.emit("error", e); child.emit("close", -2, null); }, 0);
    return child;
  }
  let stdio = options.stdio || "pipe";
  if (typeof stdio === "string") stdio = [stdio, stdio, stdio];
  const s = [0, 1, 2].map(i => setupStdio(stdio[i] ?? "pipe", i));
  let pid;
  try {
    pid = os.exec([file, ...argv.slice(1)], {
      block: false, usePath: false, file, env, cwd: options.cwd ? String(options.cwd) : undefined,
      stdin: s[0][0], stdout: s[1][0], stderr: s[2][0],
    });
  } catch (e) {
    setTimeout(() => child.emit("error", e), 0);
    return child;
  }
  for (let i = 0; i < 3; i++) if (s[i][2] === "pipe" || s[i][2] === "ignore") os.close(s[i][0]);
  child.pid = pid;
  if (s[0][2] === "pipe") child.stdin = writerStream(s[0][1]);
  if (s[1][2] === "pipe") child.stdout = readerStream(s[1][1]);
  if (s[2][2] === "pipe") child.stderr = readerStream(s[2][1]);
  child.stdio = [child.stdin, child.stdout, child.stderr];
  children.add(child);
  startReaper();
  setTimeout(() => child.emit("spawn"), 0);
  if (options.timeout > 0) setTimeout(() => child.kill(options.killSignal || "SIGTERM"), options.timeout);
  if (options.signal) {
    const sig = options.signal;
    const onAbort = () => { child.kill(options.killSignal || "SIGTERM"); child.emit("error", Object.assign(new Error("The operation was aborted"), { name: "AbortError", code: "ABORT_ERR" })); };
    if (sig.aborted) setTimeout(onAbort, 0); else sig.addEventListener("abort", onAbort, { once: true });
  }
  return child;
}

export function execFile(file, args, options, cb) {
  if (typeof args === "function") { cb = args; args = []; options = {}; }
  else if (!Array.isArray(args)) { cb = options; options = args; args = []; }
  if (typeof options === "function") { cb = options; options = {}; }
  options = options || {};
  const child = spawn(file, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });
  const out = [], err = [];
  let outLen = 0;
  const max = options.maxBuffer ?? 1024 * 1024 * 100;
  child.stdout && child.stdout.on("data", d => { outLen += d.length; if (outLen <= max) out.push(d); });
  child.stderr && child.stderr.on("data", d => err.push(d));
  if (options.input !== undefined && child.stdin) child.stdin.end(options.input);
  else if (child.stdin) child.stdin.end();
  const enc = options.encoding === "buffer" ? null : options.encoding || "utf8";
  let done = false;
  const finish = (e, code, signal) => {
    if (done) return; done = true;
    let so = Buffer.concat(out), se = Buffer.concat(err);
    if (enc) { so = so.toString(enc); se = se.toString(enc); }
    if (!e && (code !== 0 || signal)) {
      e = Object.assign(new Error(`Command failed: ${[file, ...args].join(" ")}\n${se}`), { code, signal, killed: child.killed, cmd: [file, ...args].join(" ") });
    }
    if (e) { e.stdout = so; e.stderr = se; }
    cb && cb(e || null, so, se);
  };
  child.on("error", e => finish(e));
  child.on("close", (code, signal) => finish(null, code, signal));
  return child;
}

export function exec(cmd, options, cb) {
  if (typeof options === "function") { cb = options; options = {}; }
  options = options || {};
  const sh = typeof options.shell === "string" ? options.shell : "/bin/sh";
  return execFile(sh, ["-c", cmd], options, cb);
}

// Synchronous variants: output goes through temporary files (no select-based multiplexing).
let tmpSeq = 0;
function tmpName(tag) { return `/tmp/.nxnode-${os.getpid()}-${Date.now()}-${tmpSeq++}.${tag}`; }

export function spawnSync(cmd, args, options) {
  if (!Array.isArray(args)) { options = args; args = []; }
  options = options || {};
  let argv = [cmd, ...(args || []).map(String)];
  if (options.shell) argv = shellArgs([cmd, ...(args || [])].join(" "), options.shell);
  const env = envList(options.env);
  const file = which(argv[0], env.PATH);
  if (!file) {
    const error = Object.assign(new Error(`spawnSync ${argv[0]} ENOENT`), { code: "ENOENT", errno: -2, syscall: "spawnSync " + argv[0], path: argv[0] });
    return { pid: 0, output: [null, null, null], stdout: null, stderr: null, status: null, signal: null, error };
  }
  let stdio = options.stdio || "pipe";
  if (typeof stdio === "string") stdio = [stdio, stdio, stdio];
  const files = [];
  const fds = [0, 1, 2].map(i => {
    const o = stdio[i] ?? "pipe";
    if (o === "inherit" || o === i) return i;
    if (typeof o === "number") return o;
    if (o === "ignore") return os.open("/dev/null", i === 0 ? os.O_RDONLY : os.O_WRONLY);
    const name = tmpName(i);
    if (i === 0) {
      const f = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600);
      if (options.input !== undefined) writeAll(f, typeof options.input === "string" ? Buffer.from(options.input) : options.input);
      os.close(f);
      files.push(name);
      return os.open(name, os.O_RDONLY);
    }
    files[i] = name;
    return os.open(name, os.O_RDWR | os.O_CREAT | os.O_TRUNC, 0o600);
  });
  let status = null, signal = null, error;
  const t0 = Date.now();
  try {
    const pid = os.exec([file, ...argv.slice(1)], { block: false, usePath: false, file, env, cwd: options.cwd ? String(options.cwd) : undefined, stdin: fds[0], stdout: fds[1], stderr: fds[2] });
    for (;;) {
      const [p, st] = os.waitpid(pid, WNOHANG);
      if (p === pid) { ({ code: status, signal } = decodeStatus(st)); break; }
      if (options.timeout > 0 && Date.now() - t0 > options.timeout) { os.kill(pid, SIG[options.killSignal] ?? 15); }
      os.sleep(10);
    }
  } catch (e) { error = e; }
  // Close only the fds opened above; a numeric stdio entry is the caller's fd.
  for (let i = 0; i < 3; i++) if (fds[i] > 2 && typeof stdio[i] !== "number") os.close(fds[i]);
  const read = i => {
    if (!files[i]) return null;
    const f = std.open(files[i], "rb");
    const ab = f ? f.readAsArrayBuffer() : new ArrayBuffer(0);
    f && f.close();
    os.remove(files[i]);
    return Buffer.from(ab);
  };
  if (files[0]) os.remove(files[0]);
  let out = read(1), err = read(2);
  const enc = options.encoding && options.encoding !== "buffer" ? options.encoding : null;
  if (enc) { out = out && out.toString(enc); err = err && err.toString(enc); }
  return { pid: 0, output: [null, out, err], stdout: out, stderr: err, status, signal, error };
}

export function execFileSync(file, args, options) {
  if (!Array.isArray(args)) { options = args; args = []; }
  options = options || {};
  const r = spawnSync(file, args, { stdio: options.stdio ?? ["pipe", "pipe", "inherit"], ...options });
  if (r.error) throw r.error;
  if (r.status !== 0 || r.signal) {
    const e = Object.assign(new Error(`Command failed: ${[file, ...args].join(" ")}`), { status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr, output: r.output, pid: r.pid });
    throw e;
  }
  return r.stdout;
}

export function execSync(cmd, options) {
  options = options || {};
  const sh = typeof options.shell === "string" ? options.shell : "/bin/sh";
  return execFileSync(sh, ["-c", cmd], options);
}

export function fork() { throw new Error("child_process.fork is not supported"); }

export default { spawn, spawnSync, exec, execSync, execFile, execFileSync, fork, ChildProcess };
