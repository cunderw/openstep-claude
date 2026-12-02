#!/bin/zsh
# rg-cmp.sh CWD SORTMODE ARGS... : run vendored rg and nxrg, compare stdout and exit code.
# RG: the ripgrep binary in the cli.js package. NXNODE: the Mac build of nxnode (host/build-mac.sh).
TOP=$(cd "$(dirname "$0")/.." && pwd)
V=${RG:-$TOP/pkg/package/vendor/ripgrep/arm64-darwin/rg}
N=${NXNODE:-$TOP/build/mac/nxnode}
J=$(cd "$(dirname "$0")/../tools" && pwd)/rg.js
S=${TMPDIR:-/tmp}
cd "$1"; mode=$2; shift 2
if [ "$mode" = sort ]; then
  $V "$@" >| $S/a.out 2>| $S/a.err; ea=$?; LC_ALL=C sort -o $S/a.out $S/a.out
  $N $J "$@" >| $S/b.out 2>| $S/b.err; eb=$?; LC_ALL=C sort -o $S/b.out $S/b.out
else
  $V --sort path "$@" >| $S/a.out 2>| $S/a.err; ea=$?
  $N $J "$@" >| $S/b.out 2>| $S/b.err; eb=$?
fi
if cmp -s $S/a.out $S/b.out && [ $ea = $eb ]; then echo "OK   ($(wc -l <$S/a.out | tr -d ' ') lines, exit $ea) $*"
else echo "DIFF (exit rg=$ea nxrg=$eb) $*"; diff $S/a.out $S/b.out | head -${DL:-10}; head -3 $S/a.err $S/b.err; fi
