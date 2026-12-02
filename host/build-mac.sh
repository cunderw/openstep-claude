#!/bin/sh
# Build nxnode for macOS (development host).
set -e
cd "$(dirname "$0")/.."
Q=quickjs-ng; B=third_party/bearssl
mkdir -p build/mac
cc -O2 -g -D_GNU_SOURCE -DQJS_VERSION_SUFFIX='""' -I$Q -I$B/inc -Ihost -w -o build/mac/nxnode \
  host/nxnode.c host/nx.c $Q/quickjs.c $Q/libregexp.c $Q/libunicode.c $Q/dtoa.c $Q/quickjs-libc.c \
  $B/build/libbearssl.a -lm
echo built build/mac/nxnode
