// process.js: the Node `process` object.
import { EventEmitter } from "events/events.js";
import { Readable, Writable } from "readable-stream/lib/ours/browser.js";
import * as nx from "nx";
import { os, std, writeAll } from "./core.js";

const PLATFORM = std.getenv("NXNODE_PLATFORM") || "linux";
const NODE_VERSION = "22.12.0";

const env = new Proxy(Object.assign(Object.create(null), std.getenviron()), {
  set(t, k, v) { v = String(v); t[k] = v; try { std.setenv(k, v); } catch {} return true; },
  deleteProperty(t, k) { delete t[k]; try { std.unsetenv(k); } catch {} return true; },
  defineProperty(t, k, d) { t[k] = String(d.value); try { std.setenv(k, String(d.value)); } catch {} return true; },
});

const exe = (() => { try { return os.exePath() || "/usr/local/bin/nxnode"; } catch { return "/usr/local/bin/nxnode"; } })();
const args = typeof scriptArgs !== "undefined" ? scriptArgs : [];

function winSize(fd) {
  try { const r = os.ttyGetWinSize(fd); if (r && r[0] > 0) return r; } catch {}
  return null;
}

// ---------- stdio ----------

function makeWritable(fd) {
  const w = new Writable({
    decodeStrings: false,
    write(chunk, enc, cb) {
      try { writeAll(fd, typeof chunk === "string" ? chunk : chunk); cb(); } catch (e) { cb(e); }
    },
  });
  // Node writes to TTYs and files synchronously; keep that so output order matches.
  const origWrite = w.write.bind(w);
  w.write = function (chunk, enc, cb) {
    if (typeof enc === "function") { cb = enc; enc = undefined; }
    try {
      if (chunk instanceof Uint8Array || typeof chunk === "string") writeAll(fd, chunk);
      else return origWrite(chunk, enc, cb);
      if (cb) queueMicrotask(() => cb(null));
    } catch (e) { if (cb) queueMicrotask(() => cb(e)); else w.emit("error", e); return false; }
    return true;
  };
  w.fd = fd;
  w.isTTY = os.isatty(fd) || undefined;
  w._type = w.isTTY ? "tty" : "fs";
  if (w.isTTY) {
    const update = () => { const s = winSize(fd); w.columns = s ? s[0] : 80; w.rows = s ? s[1] : 24; };
    update();
    w.getWindowSize = () => [w.columns, w.rows];
    w.getColorDepth = () => (env.COLORTERM === "truecolor" ? 24 : /256/.test(env.TERM || "") ? 8 : 4);
    w.hasColors = (n = 16) => n <= 2 ** w.getColorDepth();
    w.cursorTo = (x, y, cb) => { writeAll(fd, y === undefined ? `\x1b[${x + 1}G` : `\x1b[${y + 1};${x + 1}H`); cb && cb(); return true; };
    w.moveCursor = (dx, dy, cb) => { let s = ""; if (dx) s += dx > 0 ? `\x1b[${dx}C` : `\x1b[${-dx}D`; if (dy) s += dy > 0 ? `\x1b[${dy}B` : `\x1b[${-dy}A`; writeAll(fd, s); cb && cb(); return true; };
    w.clearLine = (dir, cb) => { writeAll(fd, dir < 0 ? "\x1b[1K" : dir > 0 ? "\x1b[0K" : "\x1b[2K"); cb && cb(); return true; };
    w.clearScreenDown = cb => { writeAll(fd, "\x1b[0J"); cb && cb(); return true; };
    w._updateSize = () => { const c = w.columns, r = w.rows; update(); if (c !== w.columns || r !== w.rows) w.emit("resize"); };
  }
  w._destroy = (err, cb) => cb(err);
  return w;
}

function makeStdin() {
  let reading = false;
  const r = new Readable({
    read() {
      if (reading) return;
      reading = true;
      os.setReadHandler(0, () => {
        const buf = new ArrayBuffer(4096);
        const n = os.read(0, buf, 0, buf.byteLength);
        // EAGAIN (35, 11) and EINTR (4) are not end of input. Before, they ended stdin, and
        // cli.js then exits with code 129 ("orphan_detected") within 30 s, without a message.
        if (n === -35 || n === -11 || n === -4) return;
        if (n <= 0) { os.setReadHandler(0, null); reading = false; r.push(null); return; }
        if (!r.push(new Uint8Array(buf, 0, n))) { os.setReadHandler(0, null); reading = false; }
      });
    },
    destroy(err, cb) { os.setReadHandler(0, null); reading = false; cb(err); },
  });
  r.fd = 0;
  r.isTTY = os.isatty(0) || undefined;
  r.isRaw = false;
  r.setRawMode = mode => {
    if (!r.isTTY) return r;
    if (mode && !r.isRaw) { os.ttySetRaw(0); r.isRaw = true; }
    else if (!mode && r.isRaw) { try { nx.ttyRestore && nx.ttyRestore(0); } catch {} r.isRaw = false; }
    return r;
  };
  r.ref = () => r;
  r.unref = () => r;
  // Pausing must stop the fd handler so that the event loop can finish.
  const origPause = r.pause.bind(r);
  r.pause = () => { origPause(); os.setReadHandler(0, null); reading = false; return r; };
  return r;
}

// NXNODE_EXIT_LOG=FILE: append one record per process.exit (time, pid, code, stdio state, caller).
function logExit(code) {
  const file = std.getenv("NXNODE_EXIT_LOG");
  if (!file) return;
  try {
    const f = std.open(file, "a");
    if (!f) return;
    const st = `stdin.readable=${stdin ? stdin.readable : "-"} stdout.writable=${stdout ? stdout.writable : "-"}`;
    const where = (new Error().stack || "").split("\n").slice(1, 9).join("\n");
    f.puts(`${new Date().toISOString()} pid=${os.getpid()} exit=${code} ${st}\n${where}\n`);
    f.close();
  } catch {}
}

// ---------- process ----------

const process = new EventEmitter();
process.setMaxListeners(0);
let exitCode;
let exiting = false;

Object.assign(process, {
  title: "node",
  version: "v" + NODE_VERSION,
  versions: { node: NODE_VERSION, v8: "12.4.254.21-node.21", uv: "1.49.2", modules: "127", quickjs: "ng" },
  release: { name: "node", lts: "Jod" },
  arch: "ia32",
  platform: PLATFORM,
  argv: [exe, ...args],
  argv0: "node",
  execArgv: [],
  execPath: exe,
  env,
  pid: os.getpid(),
  ppid: nx.getppid(),
  config: { variables: {} },
  features: { inspector: false, tls: true, typescript: false },
  allowedNodeEnvironmentFlags: new Set(),
  get exitCode() { return exitCode; },
  set exitCode(v) { exitCode = v; },
  cwd() { const [d, e] = os.getcwd(); if (e) throw new Error("cwd failed"); return d; },
  chdir(d) { const e = os.chdir(String(d)); if (e) { const err = new Error(`ENOENT: no such file or directory, chdir '${d}'`); err.code = "ENOENT"; throw err; } },
  umask(m) { return nx.umask(m); },
  getuid() { return nx.userInfo().uid; },
  geteuid() { return nx.userInfo().uid; },
  getgid() { return nx.userInfo().gid; },
  getegid() { return nx.userInfo().gid; },
  getgroups() { return [nx.userInfo().gid]; },
  hrtime: Object.assign(function hrtime(prev) {
    const t = performance.now();
    let s = Math.floor(t / 1000), ns = Math.floor((t % 1000) * 1e6);
    if (prev) { s -= prev[0]; ns -= prev[1]; if (ns < 0) { s--; ns += 1e9; } }
    return [s, ns];
  }, { bigint: () => BigInt(Math.floor(performance.now() * 1e6)) }),
  uptime() { return performance.now() / 1000; },
  memoryUsage: Object.assign(() => ({ rss: 64e6, heapTotal: 48e6, heapUsed: 32e6, external: 1e6, arrayBuffers: 1e6 }), { rss: () => 64e6 }),
  resourceUsage() { return { userCPUTime: 0, systemCPUTime: 0, maxRSS: 65536 }; },
  cpuUsage(prev) { const u = Math.floor(os.cputime ? os.cputime() : performance.now() * 1000); return prev ? { user: u - prev.user, system: 0 } : { user: u, system: 0 }; },
  constrainedMemory() { return 0; },
  availableMemory() { return 256e6; },
  nextTick(fn, ...a) { queueMicrotask(() => fn(...a)); },
  emitWarning(w, type) {
    if (env.NODE_NO_WARNINGS === "1") return;
    const msg = typeof w === "string" ? w : w && w.message;
    process.emit("warning", typeof w === "string" ? Object.assign(new Error(w), { name: type || "Warning" }) : w);
    if (env.NXNODE_WARNINGS) std.err.puts(`(node) ${type || "Warning"}: ${msg}\n`);
  },
  binding() { throw new Error("process.binding is not supported"); },
  kill(pid, sig = "SIGTERM") {
    const n = typeof sig === "number" ? sig : signals[sig] ?? 15;
    const r = os.kill(pid, n);
    if (r < 0) { const e = new Error("kill ESRCH"); e.code = "ESRCH"; throw e; }
    return true;
  },
  exit(code) {
    if (code !== undefined) exitCode = code;
    logExit(exitCode ?? 0);
    if (!exiting) {
      exiting = true;
      try { process.emit("exit", exitCode ?? 0); } catch {}
    }
    std.out.flush(); std.err.flush();
    std.exit(Number(exitCode ?? 0) | 0);
  },
  abort() { std.exit(134); },
  reallyExit(code) { std.exit(code | 0); },
  setUncaughtExceptionCaptureCallback() {},
  hasUncaughtExceptionCaptureCallback() { return false; },
  setSourceMapsEnabled() {},
  report: { getReport: () => ({ header: { glibcVersionRuntime: undefined } }) },
});

const signals = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGUSR1: 30, SIGUSR2: 31, SIGPIPE: 13, SIGALRM: 14, SIGTERM: 15, SIGCHLD: 20, SIGCONT: 19, SIGSTOP: 17, SIGTSTP: 18, SIGWINCH: 28 };
process._signals = signals;

process.on("newListener", (name) => {
  if (typeof name === "string" && name in signals && name !== "SIGKILL" && name !== "SIGSTOP") {
    try {
      os.signal(signals[name], () => {
        if (name === "SIGWINCH") process.stdout._updateSize && process.stdout._updateSize();
        process.emit(name, name);
      });
    } catch {}
  }
});

// Unhandled promise rejections, as in Node: nxnode's rejection tracker calls __nxOnRejection.
// A rejection that is still unhandled when the current task ends goes to the 'unhandledRejection'
// listeners. With no listener, the stack goes to fd 2 and the process exits with code 1.
const pendingRejections = new Map();
let rejectionCheck = false;
function checkRejections() {
  rejectionCheck = false;
  for (const [promise, reason] of pendingRejections) {
    pendingRejections.delete(promise);
    if (process.listenerCount("unhandledRejection") > 0) {
      try { process.emit("unhandledRejection", reason, promise); } catch {}
      continue;
    }
    let text;
    try { text = (reason && reason.stack) ? `${reason.stack}` : `${reason}`; } catch { text = "(unprintable reason)"; }
    if (reason instanceof Error && text.indexOf(reason.message) < 0) text = `${reason.name}: ${reason.message}\n${text}`;
    try { writeAll(2, `Unhandled promise rejection: ${text}\n`); } catch {}
    process.exit(1);
  }
}
globalThis.__nxOnRejection = (promise, reason, handled) => {
  if (handled) { pendingRejections.delete(promise); return; }
  pendingRejections.set(promise, reason);
  if (!rejectionCheck) { rejectionCheck = true; os.setTimeout(checkRejections, 0); }
};

let stdout, stderr, stdin;
Object.defineProperty(process, "stdout", { get: () => (stdout ??= makeWritable(1)), configurable: true });
Object.defineProperty(process, "stderr", { get: () => (stderr ??= makeWritable(2)), configurable: true });
Object.defineProperty(process, "stdin", { get: () => (stdin ??= makeStdin()), configurable: true });
Object.defineProperty(process, "mainModule", { value: undefined, configurable: true });

// SIGWINCH keeps the terminal size current.
try {
  if (os.isatty(1)) os.signal(signals.SIGWINCH, () => { if (stdout && stdout._updateSize) stdout._updateSize(); process.emit("SIGWINCH", "SIGWINCH"); });
} catch {}

export default process;
export { process };
export const cwd = () => process.cwd();
export { env }; export const argv = process.argv, platform = process.platform, pid = process.pid, arch = process.arch;
export const exit = c => process.exit(c), nextTick = (...a) => process.nextTick(...a), hrtime = process.hrtime;
export const emitWarning = (...a) => process.emitWarning(...a), kill = (...a) => process.kill(...a), versions = process.versions;
