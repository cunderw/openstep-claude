#!/bin/sh
# Guest test: nxnode must give the tty back with the modes it had before the start.
# It runs xtest/rawmode-entry.js on a pty (ntrec from openstep-nexterm/tools) and compares
# "stty everything" before and after. A tty left raw makes "ls" print a staircase in the shell.
# Bundle on the Mac: NX_ENTRY=xtest/rawmode-entry.js NX_OUT=build/rawmode.mjs node bin/bundle.mjs
# Usage (guest, as root): rawmode-test.sh NTREC NXNODE RAWMODE.mjs [sig]
# With "sig" the script ends with SIGTERM while the tty is raw (nxnode rc is 143).
# The last line is RAWMODE-PASS or RAWMODE-FAIL.
NTREC=$1; NXNODE=$2; MJS=$3; MODE=$4
D=/tmp/rawmode-$$
mkdir $D && chmod 777 $D || exit 1
echo "exit 60" > $D/script
chmod 644 $D/script
# stty prints to stderr and reads the modes of fd 1, so fd 1 must be the tty (1<&0).
$NTREC -s 80x24 -u me -d $D -i $D/script -o $D/out /bin/sh -c \
  "stty everything 2>&1 1<&0 | sed -n 2,5p > $D/before; $NXNODE $MJS $MODE; echo rc=\$? > $D/rc; stty everything 2>&1 1<&0 | sed -n 2,5p > $D/after"
echo "nxnode `cat $D/rc`"
echo "before:"; cat $D/before
echo "after:"; cat $D/after
# The run must also end the way the entry script asks: 0, or 143 (SIGTERM) with "sig".
# Without this check, an nxnode that cannot start leaves the tty untouched and passes.
want=rc=0; if [ "$MODE" = sig ]; then want=rc=143; fi
if [ -s $D/before ] && cmp -s $D/before $D/after && [ "`cat $D/rc`" = "$want" ]; then r=PASS; else r=FAIL; fi
rm -rf $D
echo RAWMODE-$r
