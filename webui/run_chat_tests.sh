#!/bin/bash
# Copyright (c) 2026-2027 CIYAM Developers
#
# Distributed under the MIT/X11 software license, please refer to the file license.txt
# in the root project directory or http://www.opensource.org/licenses/mit-license.php.

# NOTE: Runs the chat, console, accounts, Home and modules tests and diffs the output against the captured
# expected output, following the same ".new" against ".tst" convention as the
# regression suite in "tests". Needs neither a running server nor a browser.
#
# Usage:  ./run_chat_tests.sh              run and compare
#         ./run_chat_tests.sh -recapture   replace the expected output

cd "$(dirname "$0")" || exit 1

# NOTE: Each suite prints a deterministic transcript, diffed against its captured ".tst".
# Every suite runs even when an earlier one fails, so one run reports them all.
overall=0

for test_name in chat_parse_test console_parse_test account_parse_test home_parse_test ciyam_modules_test; do
 if [ ! -f $test_name.js ]; then
  echo "Error: Did not find '$test_name.js'."
  overall=1
  continue
 fi

 node $test_name.js > $test_name.new 2>&1
 test_status=$?

 # NOTE: A failing check is said out loud, not only in the exit status - a capture recaptured with a "FAIL" in it
 # would otherwise go on matching quietly (found 2026-10-10).
 if [ $test_status -ne 0 ]; then
  echo "Error: '$test_name' has failing checks:"
  grep -A2 "^FAIL" $test_name.new
 fi

 if [ "$1" = "-recapture" ]; then
  mv $test_name.new $test_name.tst
  echo "Recaptured '$test_name.tst'."
  [ $test_status -ne 0 ] && overall=1
  continue
 fi

 if [ ! -f $test_name.tst ]; then
  echo "Error: Did not find '$test_name.tst' (use -recapture to create it)."
  rm -f $test_name.new
  overall=1
  continue
 fi

 if diff -q $test_name.tst $test_name.new >/dev/null; then
  rm -f $test_name.new
  echo "Output matches '$test_name.tst'."
 else
  echo "Error: Output differs from '$test_name.tst':"
  diff $test_name.tst $test_name.new
  overall=1
 fi

 [ $test_status -ne 0 ] && overall=1
done

exit $overall
