# openstep-claude

Run Claude Code 2.1.112 inside OPENSTEP 4.2 (Intel).
Version 2.1.112 is the last release of Claude Code that is pure JavaScript (`cli.js`).
This repository contains a QuickJS host (`nxnode`) and a Node compatibility layer (`shim/`).
Together they run `cli.js` in the guest.

## Claude Code is not in this repository

`cli.js` is © Anthropic PBC. All rights reserved.
This repository does not include `cli.js` and does not redistribute it.
`fetch-cli.sh` downloads `@anthropic-ai/claude-code@2.1.112` from npm on your own computer.
Your use of Claude Code is subject to Anthropic's legal agreements: https://code.claude.com/docs/en/legal-and-compliance.
Do not publish `build/claude.mjs` or `claude.qbc`. Both contain `cli.js`.

## Sibling repositories

| Repository | Content |
|---|---|
| [openstep-qemu-env](https://github.com/cunderw/openstep-qemu-env) | QEMU start scripts and the `guest` control script. |
| [openstep-xtools](https://github.com/cunderw/openstep-xtools) | Cross toolchain (clang on the Mac, assembler and linker in the guest). |
| [openstep-claude](https://github.com/cunderw/openstep-claude) | This repository. |
| [openstep-dotfiles](https://github.com/cunderw/openstep-dotfiles) | bash setup and a cron job runner for the guest. |
| [openstep-clipsync](https://github.com/cunderw/openstep-clipsync) | Shared clipboard for the Mac and the guest. |

## Layout

| Path | Content |
|---|---|
| `host/nxnode.c` | QuickJS host. `nxnode SCRIPT.mjs\|.qbc [args]`, `nxnode --compile IN.mjs OUT.qbc`. |
| `host/nx.c` | Native module `nx`: TCP and name lookup, TLS 1.2 client (BearSSL), hashes and HMAC, random bytes, file and user functions. |
| `host/trust_anchors.h` | Root CA certificates for TLS. |
| `host/build-mac.sh` | Builds `build/mac/nxnode` for tests on the Mac. |
| `shim/` | Node compatibility layer: process, fs, child_process, crypto, os, path, util, url, streams, events, timers, fetch over `nx`, web globals, an Intl subset. |
| `bin/bundle.mjs` | Bundles `cli.js` with `shim/` into `build/claude.mjs` (esbuild). |
| `tools/claude` | Launcher. Install it in the guest as `/usr/local/bin/claude`. |
| `tools/rg.js`, `tools/rg` | A ripgrep subset in JavaScript for the Grep and Glob tools, and its wrapper. |
| `tools/which` | A POSIX `which`. It replaces `/usr/ucb/which` for cli.js. |
| `tools/sha256sum`, `tools/sha256sum.js` | `sha256sum` for the guest: a wrapper and a QuickJS script. openstep-pkg needs it. |
| `xtest/` | Test scripts: `smoke.js`, `math.js`, `tls.js`, `spawn-entry.js`, and the `rg` tests `rg-*.sh`. |
| `quickjs-ng/` | Git submodule: [cunderw/quickjs](https://github.com/cunderw/quickjs), branch `openstep` (quickjs-ng with the OPENSTEP changes). |
| `patches/quickjs-ng-openstep.patch` | The same OPENSTEP changes as a patch against upstream quickjs-ng. |
| `fetch-cli.sh` | Downloads Claude Code 2.1.112 from npm into `pkg/package/`. |
| `fetch-deps.sh` | Gets BearSSL and quickjs-ng at the pinned versions. |

## Requirements

- A Mac with Node.js and npm (for esbuild), clang, git and make.
- A running OPENSTEP 4.2 guest from [openstep-qemu-env](https://github.com/cunderw/openstep-qemu-env).
- [openstep-xtools](https://github.com/cunderw/openstep-xtools), set up as its README tells you.

Put the three repositories side by side:

```sh
git clone https://github.com/cunderw/openstep-qemu-env
git clone https://github.com/cunderw/openstep-xtools
git clone --recursive https://github.com/cunderw/openstep-claude
```

## Build

Run these commands in `openstep-claude`:

```sh
./fetch-cli.sh            # cli.js into pkg/package/
git submodule update --init   # quickjs-ng/ (if you did not clone with --recursive)
./fetch-deps.sh           # BearSSL into third_party/
npm ci                    # esbuild and npm polyfills

X=../openstep-xtools
export NXGUEST=$PWD/../openstep-qemu-env/guest
export NXBUILD_DIR=$PWD/build

node bin/bundle.mjs                                   # build/claude.mjs
$X/bin/mkcompat                                       # build/nxcompat/*.s
Q=quickjs-ng; B=third_party/bearssl
$X/bin/nxbuild nxnode -O2 -D_GNU_SOURCE -DQJS_VERSION_SUFFIX='""' -DBR_AES_X86NI=0 -DBR_SSE2=0 -DBR_RDRAND=0 \
  -DBR_POWER8=0 -DBR_INT128=0 -DBR_UMUL128=0 -DBR_USE_UNIX_TIME=1 -I$Q -I$B/inc -I$B/src -Ihost -- \
  host/nxnode.c host/nx.c $Q/quickjs.c $Q/libregexp.c $Q/libunicode.c $Q/dtoa.c $Q/quickjs-libc.c \
  $(find $B/src -name '*.c') build/nxcompat/*.s
$NXGUEST put $PWD/build/claude.mjs /me/build/claude.mjs
$NXGUEST 'cd /me/build && nxnode/nxnode --compile claude.mjs claude.qbc'   # about 60 s
```

`nxbuild` links in the guest at `/me/build/nxnode/nxnode`. Set `NXGUEST_DIR` for a different guest directory.

## Install in the guest

```sh
$NXGUEST 'for d in /usr/local/lib/claude /usr/local/lib/claude/bin; do [ -d $d ] || mkdir $d; done'
$NXGUEST 'cp /me/build/nxnode/nxnode /me/build/claude.qbc /usr/local/lib/claude/'
$NXGUEST put $PWD/tools/claude /usr/local/bin/claude
$NXGUEST put $PWD/tools/rg /usr/local/bin/rg
$NXGUEST put $PWD/tools/rg.js /usr/local/lib/claude/rg.js
$NXGUEST put $PWD/tools/which /usr/local/lib/claude/bin/which
$NXGUEST put $PWD/tools/sha256sum /usr/local/bin/sha256sum
$NXGUEST put $PWD/tools/sha256sum.js /usr/local/lib/claude/sha256sum.js
$NXGUEST 'cd /usr/local && chmod 755 bin/claude bin/rg bin/sha256sum lib/claude/bin/which && chmod 644 lib/claude/rg.js lib/claude/sha256sum.js'
```

OPENSTEP `mkdir` has no `-p`. Guest root has umask 077, so set the modes after each copy.
After each rebuild, copy `nxnode` and `claude.qbc` again. Back up the old files first.

The launcher does these steps:

- It sets `TERM`, `HOME` and `SHELL` (`/usr/local/bin/bash` if that file exists).
- It puts `/usr/local/lib/claude/bin` (the POSIX `which`) and `/usr/local/bin` first in `PATH`.
- It sets `USE_BUILTIN_RIPGREP=0`, so cli.js uses `/usr/local/bin/rg`.
- It sets `CLAUDE_CODE_GLOB_TIMEOUT_SECONDS=120` (you can override it).
- It stops when root runs it with the `HOME` of another user. Files that root makes in `~/.claude` lock that user out.
  Run `claude` as the owner of `HOME`, or set `HOME` to a directory of root.
- It does not set model IDs. Anthropic's API gates newer models by client version. For a newer model, the server
  answers "Claude Code 2.1.112 does not support this model; version 2.1.280 or newer is required".
  So 2.1.112 uses its built-in defaults: `opus` is `claude-opus-4-7`, `sonnet` is `claude-sonnet-4-6`,
  and `haiku` is `claude-haiku-4-5-20251001`. We do not fake the client version.
- It sets `NXNODE_EXIT_LOG` to `$HOME/.claude/nxnode-exit.log` (you can override it).
[openstep-dotfiles](https://github.com/cunderw/openstep-dotfiles) contains the bash setup.

Start Claude Code from a Mac terminal through the guest PTY: `$NXGUEST shell`, then `claude`.
OPENSTEP Terminal.app has no UTF-8, so the user interface needs a Mac terminal or an xterm-compatible guest terminal.

## Tests

- On the Mac: `host/build-mac.sh` builds `build/mac/nxnode`. Then `build/mac/nxnode build/claude.mjs --version`.
  `NXNODE_PLATFORM=darwin` makes cli.js use the Mac Keychain login (Mac tests only).
- `xtest/smoke.js` and `xtest/math.js`: JavaScript number, date and math checks. Run them with `nxnode` in the guest and compare with the Mac.
- `xtest/tls.js [HOST]`: TLS handshake and an HTTP GET.
- Network tests (bundle the `*-entry.js` files with `NX_ENTRY=xtest/NAME.js NX_OUT=build/NAME.mjs node bin/bundle.mjs`):
  - `hello-entry.js`: the two connectivity GETs of cli.js, in parallel.
  - `starve-entry.js`, `starve2-entry.js`: fetch while an interval timer is always overdue (the event loop fix).
  - `fdreuse-entry.js`: a fetch that reuses the fd number of a closed child pipe.
  - `reset-entry.js URL...` with `rstserver.py PORT N`: fetch when the server resets the first N connections.
  - `tlsstall.js HOST STALL_MS [PHASE]`: a TLS GET with the event loop blocked during the handshake.
- `xtest/rawmode-test.sh NTREC NXNODE build/rawmode.mjs [sig]`: guest test. nxnode must give the tty back with its old modes after
  `setRawMode` true/false/true and exit, or with `sig` after SIGTERM. `NTREC` is `tools/ntrec` of openstep-nexterm.
  Bundle `xtest/rawmode-entry.js` with `NX_ENTRY`. The last line is `RAWMODE-PASS` or `RAWMODE-FAIL`.
- `xtest/rejection-entry.js listener|late|none`: unhandled promise rejections (bundle it with `NX_ENTRY`).
  `listener` and `late` exit with code 0; `none` prints the stack and exits with code 1.
- `xtest/spawnfile-entry.js SHELL 'COMMAND'`: the Bash tool pattern of cli.js. The child writes into a file that the
  parent opened with `O_APPEND`, and the parent reads the file after the exit. Bundle it with `NX_ENTRY`.
- `xtest/spawn-entry.js`: child_process with bash. Bundle it with
  `NX_ENTRY=xtest/spawn-entry.js NX_OUT=build/spawn-test.mjs node bin/bundle.mjs`.

## Grep and Glob (rg.js)

cli.js runs `rg` (ripgrep) for its Grep and Glob tools. The npm package has no ripgrep binary for OPENSTEP.
`tools/rg.js` is a ripgrep 14.1.1 subset in JavaScript. It runs on nxnode.

- cli.js finds `rg` with `which rg`. `/usr/ucb/which` is a csh script: it reads `~/.cshrc` and always exits 0.
  When it finds nothing, it prints "no rg in ...", and cli.js then uses that text as the command. `tools/which` replaces it.
- The subset: `--files`, `-l`, `-c`, `-n`, `-i`, `-A/-B/-C`, `-e`, `-U --multiline-dotall`, `--glob`, `--type`,
  `--hidden`, `--no-ignore`, `--no-ignore-vcs`, `--follow`, `--max-depth`, `--max-columns`, `--sort=modified`, `--version`.
  It reads `.gitignore` (only in a git work tree), `.ignore`, `.rgignore` and `.git/info/exclude`.
- Gaps: it does not read the global git excludes file. In a file with invalid UTF-8, `.` also matches the invalid bytes.
  `--sort=modified` orders files with the same mtime (millisecond) by path.
  Negated POSIX classes (`[[:^alpha:]]`), negated nested classes and the flags `x` and `U` stop with exit 2.
- The startup loader of `.claude/*.md` files gives `rg` 3 s. Under a high guest load, one call timed out once.
- The `--type` table is the list of default file types from ripgrep 14.1.1 (MIT or Unlicense).

Tests:

- `xtest/rg-cmp.sh CWD sort|nosort ARGS...` compares the output and exit code of `rg.js` with the ripgrep binary
  in the cli.js package, on the Mac. It needs `build/mac/nxnode` and `pkg/package` (or set `NXNODE` and `RG`).
- `xtest/rg-guest-test.sh` runs the cli.js argument sets in the guest on `/usr/local/openstep-pkg`. Outputs go to `/tmp/rgout`.
- `xtest/rg-guest-cmp.sh` compares those outputs with ripgrep on a Mac copy of the same tree (set `RGCMP`).
  On 2026-12-02 all 15 guest outputs were byte-identical to ripgrep.

## os.readdir in the guest (fixed)

Older nxnode builds returned wrong names from `os.readdir`, so `fs.readdirSync` was wrong too.
The sysroot `struct dirent` has `d_off` before `d_fileno`, but libc `readdir` returns the 4.3BSD `struct direct`.
Each name therefore started 4 bytes late.

The fix is in openstep-xtools: `nxcompat/include/dirent.h` sends every `readdir` call to `nx_readdir()`,
which converts the entry. Rebuild nxcompat (`mkcompat`) and nxnode to get it. `os.readdir` then returns correct names.

`rg.js` uses plain `os.readdir`. It keeps a UFS directory reader only as a fallback when `readdir` is broken
(an nxnode built without the fix). That fallback works on UFS only; on another file system `rg` exits 2.
In the guest, `rg.js` with the fixed `readdir` matched ripgrep in 15 of 15 cases.

Tests: `xtest/readdir.js DIR` prints `os.readdir` and the shim's `fs.readdirSync` for DIR.
`xtest/readdir-entry.js DIR` checks `fs.readdirSync` and `withFileTypes` (bundle it with `NX_ENTRY`).

## Status (2026-12-02)

- On the Mac, `build/mac/nxnode build/claude.mjs -p "..."` answers with a Max login.
- In the guest, interactive login works with a Max login (OAuth URL and "Paste code").
  The REPL works, and model turns with Opus 4.7 work.
- On 2026-12-02, a logged-in guest run (haiku, as `me`) used Read, Bash and WebFetch, and they worked.
  The Bash tool output was empty until the `fstat` fix (`/dev/fd`, see the notes).
- Start-up in the guest takes about 12 s from bytecode.
- Not done: Grep and Glob in a guest model turn. The sweep below ran on the Mac.

## Tool status (2026-12-02)

The sweep ran on the Mac with `build/mac/nxnode` and the haiku model. Grep and Glob ran through `rg.js`.

| Tool | Result | Note |
|---|---|---|
| Read (text) | OK | Needed the `base64url` fix in the guest. |
| Read (PNG up to 2000x2000 px) | OK | |
| Read (PNG larger than 2000 px) | Fails | Resizing needs `sharp` (native). |
| Read (PDF) | OK | |
| Write, Edit | OK | |
| Glob, Grep | OK | `rg.js` |
| Bash | OK | |
| TodoWrite | OK | |
| NotebookEdit | OK | |
| Agent/Task | OK | |
| WebFetch | OK after a fix | The trust anchors did not have SSL.com TLS ECC Root CA 2022. |
| MultiEdit, LS | n/a | Not in 2.1.112. |

## Notes

- Native errors: quickjs-ng makes every `InternalError` uncatchable, and the process exits even inside `try`.
  Never use `JS_ThrowInternalError` in native code. `nx` throws a plain `Error` with Node fields
  (`message` "read ECONNRESET", `code`, `errno`, `syscall`).
- Event loop: the quickjs-ng fork alternates timer turns and I/O turns in `quickjs-libc.c`, and it serves ready fds
  round robin. Upstream starves sockets while a timer is overdue. A TLS handshake that stalls about 13 s is
  dropped by the server.
- `NXNODE_NET_LOG=FILE` appends one line per fetch connection event (connect, read, handshake, error) with times.
- zlib: the shim has no zlib, but it gives stub classes (for example `zlib.Inflate`). pngjs calls
  `util.inherits(X, zlib.Inflate)` when cli.js loads it. Without the stub classes, that call failed and the interactive mode hung.
- Unhandled promise rejections work as in Node: without an `unhandledRejection` listener, nxnode prints the stack
  to stderr and exits with code 1. cli.js installs its own listener, so inside `claude` you do not see them.
  Set `NXNODE_DEBUG_REJECTIONS=1` to print each unhandled rejection to stderr.
- OS name: `os.type()` returns `OPENSTEP`, and `os.version()` returns `OPENSTEP 4.2 (NeXT Mach 4.2)`.
  The environment block of the prompt thus shows "OS Version: OPENSTEP 4.2".
  `process.platform` stays `linux`, because code paths in cli.js depend on it.
- `/dev/fd`: OPENSTEP has no `/dev/fd`, and qjs:os has no `fstat`. The shim's `fstatSync` used `/dev/fd/N`, so it
  returned size 0 for every fd. The Bash tool reads its output file by size, so all its output was lost.
  Now `openSync` records the path of each fd, `fstatSync` stats that path, and `lseek` gives the size of a regular file.
- `NXNODE_EXIT_LOG=FILE` appends one record per `process.exit`: the time, the pid, the exit code, the stdio state
  and the caller. Use it to find the cause of a silent exit.
- stdin: a `read()` that returns `EAGAIN` or `EINTR` is not the end of input. The shim waits for the next read event.
  Before this fix, stdin ended, and cli.js exited with code 129 ("orphan_detected") within 30 s, without a message.
- tty and `O_NONBLOCK`: OPENSTEP ignores `O_NONBLOCK` in `open()` on a tty. Ink opens `/dev/tty` that way at exit
  to drain it, so each read blocked until a key press, and `/exit` hung. Non-blocking mode belongs to the tty,
  and stdin and the shell share it. So `fs.readSync` sets it only around each read of such an fd.
- `rmdir`: OPENSTEP libc `remove()` only unlinks, and it fails on a directory. Thus `fs.rmdirSync` failed with `EPERM`.
  The openstep-xtools nxcompat layer gives `nx_remove()`, which follows POSIX. Rebuild nxcompat and nxnode to get it.
- Intl: the spec lets you call `Intl.DateTimeFormat`, `Intl.NumberFormat` and `Intl.Collator` without `new`,
  and cli.js does. An ES class throws then, so the shim wraps these three in a Proxy that adds `new`.
- Time zone: `Intl.DateTimeFormat().resolvedOptions().timeZone` uses `$TZ`. Without `$TZ`, it uses the target of
  `/etc/localtime` or `/etc/zoneinfo/localtime`. Without that link, it uses the current UTC offset as an `Etc/GMT` zone.
- `base64url`: the `buffer` package (feross/buffer 6) does not know this encoding, and the Read tool failed with
  "Unknown encoding: base64url". `shim/buffer.js` adds it as in Node. The global `Buffer` comes from this file.
- Images: the Read tool reads images up to 2000x2000 px. A larger image fails, because cli.js resizes it with `sharp`.
  `sharp` is a native module, and the guest does not have it.
- Random numbers: OPENSTEP has no `/dev/random`. The generator mixes timing jitter with `$HOME/.nxnode-seed`
  (64 bytes, replaced on each start). Put 64 random bytes from the Mac there before the first start.
- `http.createServer` works (OAuth callback server). Outgoing `http.request` is not supported. cli.js uses fetch.
- Start-up time in the guest: about 12 s from bytecode, about 62 s from source.

## Dependencies

| Dependency | Version | Licence | How you get it |
|---|---|---|---|
| [quickjs-ng](https://github.com/quickjs-ng/quickjs) | upstream commit `a36054a06bd66be22fc1d138e8b9a33791d8ac7e` plus the OPENSTEP changes (fork commit `36f549a`) | MIT | Git submodule `quickjs-ng/` ([cunderw/quickjs](https://github.com/cunderw/quickjs), branch `openstep`). Without git: `fetch-deps.sh` gets upstream and applies the patch. |
| [BearSSL](https://www.bearssl.org) | commit `7bea48e5e850ab4cafbe68d3765cdaba13a86d6f` | MIT | `fetch-deps.sh` |
| musl 1.2.5, stb_sprintf | see openstep-xtools | MIT | openstep-xtools |
| npm packages (esbuild, buffer, events, readable-stream and others) | `package-lock.json` | MIT and others | `npm ci` |
| Claude Code `cli.js` | 2.1.112 | © Anthropic PBC, all rights reserved | `fetch-cli.sh` |

The patch changes four quickjs-ng files (`cutils.h`, `quickjs-libc.c`, `quickjs.c`, `docs/docs/stdlib.md`). It adds `__NeXT__` to the
platform checks: no pthreads, no threads, clock-based entropy, `sighandler_t` and `environ`, `st_atime` fields and no `closefrom`.
It also makes the POSIX event loop fair: timer turns alternate with I/O turns, and ready fds are served round robin.
`os.ttySetRaw` saves the tty modes on the first raw call after the start or after a `os.ttyRestore`. It clears `ISIG`, so Ctrl-C arrives as the byte 0x03 (as in Node). `os.ttyRestore(fd)` puts the saved modes back. The process restores them at exit
and on the default action of SIGINT, SIGTERM and SIGHUP. `process.stdin.setRawMode(false)` calls `os.ttyRestore`.

`host/trust_anchors.h` contains 181 public root CA certificates from the Mozilla CA bundle, made with BearSSL's `brssl ta`.
The macOS file `/etc/ssl/cert.pem` does not have newer roots, for example SSL.com TLS ECC Root CA 2022
(example.com and Cloudflare use it). So use the Mozilla bundle, for example from Homebrew `ca-certificates`
or [curl's cacert.pem](https://curl.se/docs/caextract.html). To make the file again:

```sh
third_party/bearssl/build/brssl ta "$(brew --prefix)/etc/ca-certificates/cert.pem" > host/trust_anchors.h
```

## Licence

MIT for the code in this repository. See `LICENSE`. Claude Code (`cli.js`) is not covered.
Dependencies keep their own licences.
