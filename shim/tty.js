// tty.js: Node `tty` module.
import { os } from "./core.js";
import process from "./process.js";
export function isatty(fd) { try { return !!os.isatty(fd); } catch { return false; } }
export class ReadStream { constructor(fd) { return process.stdin; } }
export class WriteStream { constructor(fd) { return fd === 2 ? process.stderr : process.stdout; } }
export default { isatty, ReadStream, WriteStream };
