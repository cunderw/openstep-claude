#!/bin/sh
# Guest test: nxnode must give the tty back with the modes it had before the start.
# It runs xtest/rawmode-entry.js on a pty (ntrec from openstep-nexterm/tools) and compares
# "stty everything" before and after. A tty left raw makes "ls" print a staircase in the shell.
# Bundle on the Mac: NX_ENTRY=xtest/rawmode-entry.js NX_OUT=build/rawmode.mjs node bin/bundle.mjs
# Usage (guest, as root): rawmode-test.sh NTREC NXNODE RAWMODE.mjs [MODE]
# MODE (see rawmode-entry.js):
#   (none)    setRawMode true, false, true, exit. The tty must be as before.
#   sig       as above, but the script ends with SIGTERM while the tty is raw (nxnode rc is 143).
#   mid       the tty must be as before while the process is alive, after setRawMode(false).
#   isig      Ctrl-C (0x03) in raw mode must reach the program as a byte and must not kill it.
#   isigback  Ctrl-C after setRawMode(false) must send SIGINT to the program.
# The last line is RAWMODE-PASS or RAWMODE-FAIL.
NTREC=$1; NXNODE=$2; MJS=$3; MODE=$4
D=/tmp/rawmode-$$
mkdir $D && chmod 777 $D || exit 1
# The guest sh has no printf. ntrec reads \x03 itself, so echo must not change the text.
case "$MODE" in
isig|isigback)
  echo 'expect READY 30' > $D/script
  echo 'send \x03' >> $D/script
  echo 'exit 60' >> $D/script ;;
*) echo "exit 60" > $D/script ;;
esac
chmod 644 $D/script
# isigback: Ctrl-C sends SIGINT to the whole foreground group. The wrapper shell ignores it,
# so that the shell can write the rc file. nxnode sets its own handler over the ignore.
pre=
if [ "$MODE" = isigback ]; then pre="trap '' 2; "; fi
# stty prints to stderr and reads the modes of fd 1, so fd 1 must be the tty (1<&0).
$NTREC -s 80x24 -u me -d $D -i $D/script -o $D/out /bin/sh -c \
  "${pre}stty everything 2>&1 1<&0 | sed -n 2,5p > $D/before; $NXNODE $MJS $MODE $D/res; echo rc=\$? > $D/rc; stty everything 2>&1 1<&0 | sed -n 2,5p > $D/after"
echo "nxnode `cat $D/rc 2>&1`"
echo "before:"; cat $D/before
echo "after:"; cat $D/after
ok=1
# The run must also end the way the entry script asks: 0, or 143 (SIGTERM) with "sig".
# Without this check, an nxnode that cannot start leaves the tty untouched and passes.
rcwant=rc=0; if [ "$MODE" = sig ]; then rcwant=rc=143; fi
if [ -s $D/before ] && cmp -s $D/before $D/after && [ "`cat $D/rc 2>/dev/null`" = "$rcwant" ]; then :; else ok=0; fi
# mid: the tty seen while the process was alive must be the tty from before the start.
if [ "$MODE" = mid ]; then
  echo "mid:"; cat $D/res 2>&1
  if [ -s $D/res ] && cmp -s $D/before $D/res; then :; else ok=0; fi
fi
# isig: the program read the byte 0x03. isigback: the program got SIGINT.
want=
if [ "$MODE" = isig ]; then want="byte 3"; fi
if [ "$MODE" = isigback ]; then want=SIGINT; fi
if [ -n "$want" ]; then
  echo "res: `cat $D/res 2>&1`"
  if [ "`cat $D/res 2>/dev/null`" = "$want" ]; then :; else ok=0; fi
fi
if [ $ok = 1 ]; then r=PASS; else r=FAIL; fi
rm -rf $D
echo RAWMODE-$r
