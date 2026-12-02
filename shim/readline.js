// readline.js: minimal Node `readline`.
import { EventEmitter } from "./events.js";
export class Interface extends EventEmitter {
  constructor(input, output, completer, terminal) {
    super();
    if (input && !input.on && input.input) ({ input, output, terminal } = input);
    this.input = input; this.output = output; this.terminal = !!terminal; this.line = ""; this.closed = false;
    let buf = "";
    this._onData = d => {
      buf += typeof d === "string" ? d : d.toString("utf8");
      let i;
      while ((i = buf.search(/\r?\n/)) >= 0) { const l = buf.slice(0, i); buf = buf.slice(buf[i] === "\r" ? i + 2 : i + 1); this.emit("line", l); }
    };
    this._onEnd = () => { if (buf) this.emit("line", buf); buf = ""; this.close(); };
    if (input) { input.on("data", this._onData); input.on("end", this._onEnd); }
  }
  setPrompt(p) { this._prompt = p; }
  getPrompt() { return this._prompt || ""; }
  prompt() { if (this.output) this.output.write(this._prompt || ""); }
  question(q, opts, cb) { if (typeof opts === "function") cb = opts; if (this.output) this.output.write(q); this.once("line", cb); }
  write(d) { if (this.output) this.output.write(d); }
  pause() { this.input && this.input.pause && this.input.pause(); return this; }
  resume() { this.input && this.input.resume && this.input.resume(); return this; }
  close() { if (this.closed) return; this.closed = true; if (this.input) { this.input.off("data", this._onData); this.input.off("end", this._onEnd); this.input.pause && this.input.pause(); } this.emit("close"); }
  getCursorPos() { return { rows: 0, cols: 0 }; }
  async *[Symbol.asyncIterator]() {
    const q = []; let wake = null, done = false;
    this.on("line", l => { q.push(l); wake && wake(); });
    this.on("close", () => { done = true; wake && wake(); });
    for (;;) { while (q.length) yield q.shift(); if (done) return; await new Promise(r => (wake = r)); wake = null; }
  }
}
export function createInterface(...a) { return new Interface(...a); }
export function emitKeypressEvents() {}
export function clearLine(s, dir, cb) { s.write(dir < 0 ? "\x1b[1K" : dir > 0 ? "\x1b[0K" : "\x1b[2K"); cb && cb(); return true; }
export function clearScreenDown(s, cb) { s.write("\x1b[0J"); cb && cb(); return true; }
export function cursorTo(s, x, y, cb) { if (typeof y === "function") { cb = y; y = undefined; } s.write(y === undefined ? `\x1b[${x + 1}G` : `\x1b[${y + 1};${x + 1}H`); cb && cb(); return true; }
export function moveCursor(s, dx, dy, cb) { let o = ""; if (dx) o += dx > 0 ? `\x1b[${dx}C` : `\x1b[${-dx}D`; if (dy) o += dy > 0 ? `\x1b[${dy}B` : `\x1b[${-dy}A`; s.write(o); cb && cb(); return true; }
export const promises = { createInterface: (...a) => { const i = new Interface(...a); const q = i.question.bind(i); i.question = s => new Promise(r => q(s, r)); return i; }, Interface };
export default { Interface, createInterface, emitKeypressEvents, clearLine, clearScreenDown, cursorTo, moveCursor, promises };
