#!/bin/zsh
# rg-guest-cmp.sh NAME SORT ARGS... : run real rg on the guest tree copy; compare with the guest nxrg output.
# RG: the ripgrep binary in the cli.js package.
V=${RG:-$(cd "$(dirname "$0")/.." && pwd)/pkg/package/vendor/ripgrep/arm64-darwin/rg}
X=${RGCMP:?set RGCMP to a dir with local/openstep-pkg, rgout/ and me/}
name=$1; mode=$2; shift 2
cd $X/me
args=("${(@)argv//\/usr\/local\/openstep-pkg/$X/local/openstep-pkg}")
if [ $mode = sort ]; then $V "${args[@]}" 2>/dev/null | sed "s|$X/local|/usr/local|g" | LC_ALL=C sort >| $X/$name.rg; e=${pipestatus[1]}; LC_ALL=C sort $X/rgout/$name.out >| $X/$name.nx
else $V --sort path "${args[@]}" 2>/dev/null | sed "s|$X/local|/usr/local|g" >| $X/$name.rg; e=${pipestatus[1]}; cp $X/rgout/$name.out $X/$name.nx; fi
if cmp -s $X/$name.rg $X/$name.nx; then echo "OK   $name ($(wc -l < $X/$name.rg | tr -d ' ') lines, rg exit $e)"; else echo "DIFF $name (rg exit $e)"; diff $X/$name.rg $X/$name.nx | head -8; fi
