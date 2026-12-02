#!/bin/sh
# fetch-cli.sh: download Claude Code 2.1.112 from npm into pkg/package/.
# cli.js is (c) Anthropic PBC. This repository does not include it or redistribute it.
# Its use is subject to Anthropic's terms (pkg/package/LICENSE.md after the download).
set -e
top="$(cd "$(dirname "$0")" && pwd)"
v=2.1.112
sum=84379969ea53a0e5fd231a8f77debe4c7cb17dd971f4809d10d33f9aeca5de09
mkdir -p "$top/pkg"
cd "$top/pkg"
[ -f anthropic-ai-claude-code-$v.tgz ] || npm pack @anthropic-ai/claude-code@$v --silent
echo "$sum  anthropic-ai-claude-code-$v.tgz" | shasum -a 256 -c -
rm -rf package
tar xzf anthropic-ai-claude-code-$v.tgz
echo "cli.js $v ready in $top/pkg/package"
