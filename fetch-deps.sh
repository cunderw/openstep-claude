#!/bin/sh
# fetch-deps.sh: get BearSSL and quickjs-ng at the versions this port uses.
#   third_party/bearssl  BearSSL commit 7bea48e (MIT). Also builds it for the Mac (libbearssl.a, brssl).
#   quickjs-ng           quickjs-ng commit a36054a (MIT) plus patches/quickjs-ng-openstep.patch.
#                        Normally quickjs-ng/ is a git submodule (git submodule update --init).
#                        This step runs only if quickjs-ng/ is empty.
set -e
top="$(cd "$(dirname "$0")" && pwd)"
cd "$top"

bearssl=7bea48e5e850ab4cafbe68d3765cdaba13a86d6f
if [ ! -d third_party/bearssl/.git ]; then
  mkdir -p third_party
  git clone -q https://www.bearssl.org/git/BearSSL third_party/bearssl
fi
git -C third_party/bearssl checkout -q $bearssl
make -C third_party/bearssl -j8 >/dev/null

quickjs=a36054a06bd66be22fc1d138e8b9a33791d8ac7e
if [ ! -e quickjs-ng/quickjs.c ]; then
  git init -q quickjs-ng
  git -C quickjs-ng fetch -q --depth 1 https://github.com/quickjs-ng/quickjs.git $quickjs
  git -C quickjs-ng checkout -q FETCH_HEAD
  git -C quickjs-ng apply "$top/patches/quickjs-ng-openstep.patch"
fi
echo "dependencies ready"
