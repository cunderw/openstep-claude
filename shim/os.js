// os.js: Node `os` module.
import * as nx from "nx";
import process from "./process.js";

const uname = nx.uname();
const user = nx.userInfo();

export const EOL = "\n";
export const devNull = "/dev/null";
export function platform() { return process.platform; }
// process.platform stays "linux" for cli.js code paths. type() and version() report the real system;
// cli.js puts `${type()} ${release()}` in the prompt's "OS Version" line ("OPENSTEP 4.2").
export function type() { return uname.sysname; }
export function release() { return uname.release; }
export function version() { return `${uname.sysname} ${uname.release}` + (uname.sysname === "OPENSTEP" ? ` (NeXT Mach ${uname.release})` : ""); }
export function arch() { return process.arch; }
export function machine() { return uname.machine; }
export function hostname() { return uname.nodename; }
export function homedir() { return process.env.HOME || user.homedir; }
export function tmpdir() { return (process.env.TMPDIR || "/tmp").replace(/\/$/, "") || "/tmp"; }
export function endianness() { return "LE"; }
export function uptime() { return Math.floor(performance.now() / 1000); }
export function loadavg() { return [0, 0, 0]; }
export function totalmem() { return 512 * 1024 * 1024; }
export function freemem() { return 256 * 1024 * 1024; }
export function availableParallelism() { return 1; }
export function cpus() { return [{ model: "Pentium", speed: 1000, times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 } }]; }
export function networkInterfaces() { return { lo0: [{ address: "127.0.0.1", netmask: "255.0.0.0", family: "IPv4", mac: "00:00:00:00:00:00", internal: true, cidr: "127.0.0.1/8" }] }; }
export function userInfo() { return { uid: user.uid, gid: user.gid, username: process.env.USER || user.username, homedir: homedir(), shell: process.env.SHELL || user.shell }; }
export function getPriority() { return 0; }
export function setPriority() {}
export const constants = {
  signals: { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGILL: 4, SIGTRAP: 5, SIGABRT: 6, SIGKILL: 9, SIGBUS: 10, SIGSEGV: 11, SIGPIPE: 13, SIGALRM: 14, SIGTERM: 15, SIGURG: 16, SIGSTOP: 17, SIGTSTP: 18, SIGCONT: 19, SIGCHLD: 20, SIGTTIN: 21, SIGTTOU: 22, SIGIO: 23, SIGXCPU: 24, SIGXFSZ: 25, SIGVTALRM: 26, SIGPROF: 27, SIGWINCH: 28, SIGUSR1: 30, SIGUSR2: 31 },
  errno: { ENOENT: 2, EACCES: 13, EEXIST: 17, EINVAL: 22, EPIPE: 32, EAGAIN: 35 },
  priority: { PRIORITY_LOW: 19, PRIORITY_NORMAL: 0, PRIORITY_HIGH: -14 },
};
export default { EOL, devNull, platform, type, release, version, arch, machine, hostname, homedir, tmpdir, endianness, uptime, loadavg, totalmem, freemem, availableParallelism, cpus, networkInterfaces, userInfo, getPriority, setPriority, constants };
