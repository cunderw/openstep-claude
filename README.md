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

## Layout

| Path | Content |
|---|---|
| `host/nxnode.c` | QuickJS host. `nxnode SCRIPT.mjs\|.qbc [args]`, `nxnode --compile IN.mjs OUT.qbc`. |
| `host/nx.c` | Native module `nx`: TCP and name lookup, TLS 1.2 client (BearSSL), hashes and HMAC, random bytes, file and user functions. |
| `host/trust_anchors.h` | Root CA certificates for TLS. |
| `host/build-mac.sh` | Builds `build/mac/nxnode` for tests on the Mac. |
| `shim/` | Node compatibility layer: process, fs, child_process, crypto, os, path, util, url, streams, events, timers, fetch over `nx`, web globals, an Intl subset. |
| `bin/bundle.mjs` | Bundles `cli.js` with `shim/` into `build/claude.mjs` (esbuild). |
| `install/claude` | Launcher. Install it in the guest as `/usr/local/bin/claude`. |
| `install/sha256sum`, `install/sha256sum.js` | `sha256sum` for the guest: a wrapper and a QuickJS script. openstep-pkg needs it. |
| `xtest/` | Test scripts: `smoke.js`, `math.js`, `tls.js`, `spawn-entry.js`. |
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
$NXGUEST 'mkdir -p /usr/local/lib/claude && cp /me/build/nxnode/nxnode /me/build/claude.qbc /usr/local/lib/claude/'
$NXGUEST put $PWD/install/claude /usr/local/bin/claude
$NXGUEST put $PWD/install/sha256sum.js /usr/local/lib/claude/sha256sum.js
$NXGUEST put $PWD/install/sha256sum /usr/local/bin/sha256sum
$NXGUEST 'chmod 755 /usr/local/bin/claude /usr/local/bin/sha256sum'
```

After each rebuild, copy `nxnode` and `claude.qbc` again.
The launcher sets `TERM`, `HOME` and `PATH`. It sets `SHELL` to `/usr/local/bin/bash` if that file exists.
[openstep-dotfiles](https://github.com/cunderw/openstep-dotfiles) contains the bash setup.

Start Claude Code from a Mac terminal through the guest PTY: `$NXGUEST shell`, then `claude`.
OPENSTEP Terminal.app has no UTF-8, so the user interface needs a Mac terminal or an xterm-compatible guest terminal.

## Tests

- On the Mac: `host/build-mac.sh` builds `build/mac/nxnode`. Then `build/mac/nxnode build/claude.mjs --version`.
  `NXNODE_PLATFORM=darwin` makes cli.js use the Mac Keychain login (Mac tests only).
- `xtest/smoke.js` and `xtest/math.js`: JavaScript number, date and math checks. Run them with `nxnode` in the guest and compare with the Mac.
- `xtest/tls.js [HOST]`: TLS handshake and an HTTP GET.
- `xtest/spawn-entry.js`: child_process with bash. Bundle it with
  `NX_ENTRY=xtest/spawn-entry.js NX_OUT=build/spawn-test.mjs node bin/bundle.mjs`.

## Notes

- Random numbers: OPENSTEP has no `/dev/random`. The generator mixes timing jitter with `$HOME/.nxnode-seed`
  (64 bytes, replaced on each start). Put 64 random bytes from the Mac there before the first start.
- `http.createServer` works (OAuth callback server). Outgoing `http.request` is not supported. cli.js uses fetch.
- Start-up time in the guest: about 12 s from bytecode, about 62 s from source.

## Dependencies

| Dependency | Version | Licence | How you get it |
|---|---|---|---|
| [quickjs-ng](https://github.com/quickjs-ng/quickjs) | upstream commit `a36054a06bd66be22fc1d138e8b9a33791d8ac7e` plus the OPENSTEP changes (fork commit `622c89e`) | MIT | Git submodule `quickjs-ng/` ([cunderw/quickjs](https://github.com/cunderw/quickjs), branch `openstep`). Without git: `fetch-deps.sh` gets upstream and applies the patch. |
| [BearSSL](https://www.bearssl.org) | commit `7bea48e5e850ab4cafbe68d3765cdaba13a86d6f` | MIT | `fetch-deps.sh` |
| musl 1.2.5, stb_sprintf | see openstep-xtools | MIT | openstep-xtools |
| npm packages (esbuild, buffer, events, readable-stream and others) | `package-lock.json` | MIT and others | `npm ci` |
| Claude Code `cli.js` | 2.1.112 | © Anthropic PBC, all rights reserved | `fetch-cli.sh` |

The patch changes three quickjs-ng files (`cutils.h`, `quickjs-libc.c`, `quickjs.c`). It adds `__NeXT__` to the
platform checks: no pthreads, no threads, clock-based entropy, `sighandler_t` and `environ`, `st_atime` fields and no `closefrom`.

`host/trust_anchors.h` contains public root CA certificates. It came from the macOS file `/etc/ssl/cert.pem`
through BearSSL's `brssl ta`. To make it again:

```sh
third_party/bearssl/build/brssl ta /etc/ssl/cert.pem > host/trust_anchors.h
```

## Licence

MIT for the code in this repository. See `LICENSE`. Claude Code (`cli.js`) is not covered.
Dependencies keep their own licences.
