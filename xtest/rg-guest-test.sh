#!/bin/sh
# Guest test: run the cli.js argument sets of rg on /usr/local/openstep-pkg. Outputs in /tmp/rgout.
# Compare on the Mac: copy /usr/local/openstep-pkg and /tmp/rgout (tar, ./guest get), then run rg-guest-cmp.sh.
P=/usr/local/openstep-pkg
G="--hidden --glob !.git --glob !.svn --glob !.hg --glob !.bzr --glob !.jj --glob !.sl --max-columns 500"
rm -rf /tmp/rgout; mkdir /tmp/rgout; cd /me
t() { name=$1; shift; rg "$@" > /tmp/rgout/$name.out 2> /tmp/rgout/$name.err; e=$?; n=`wc -l < /tmp/rgout/$name.out`; echo "$name exit=$e lines=$n :: $*"; }
t version --version
t l $G -l configure $P
t c $G -c -i make $P
t n $G -n 'openssl|zlib' $P
t ctx $G -n -C 2 'openssl' $P --glob '*.sh'
t ab $G -n -A 1 -B 3 'set -e' $P
t type $G -l --type sh 'PKG' $P
t multi $G -n -U --multiline-dotall 'configure.*?make' $P
t single $G -n 'pkg' $P/build-helpers.sh
t none $G -n zzqqnomatch $P
t missing $G -n foo /nonexistent
t glob --files --glob '**/*.sh' --sort=modified --no-ignore --hidden $P
t globsub --files --glob 'openstep-pkg/bash/*' --sort=modified --no-ignore --hidden $P
t files --files --hidden $P
t filesidx --files --follow --hidden --glob '!.git/' --glob '!.svn/' --glob '!.hg/' --glob '!.bzr/' --glob '!.jj/' --glob '!.sl/' $P
t md --files --hidden --follow --no-ignore --glob '*.md' $P
t orphan --files --hidden --no-ignore --max-depth 4 --glob .orphaned_at $P
