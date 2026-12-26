#!/usr/bin/env bash
# The verified build of every package and of the test program: bell check with the bell package.json pins, the compiler
# tests/rattlebell.json pins, and tests/rattlebell.lock as it stands. rattlebell.com proves a published version with that
# compiler too, but below a program of its own and with the versions that are newest then: a pass here is no promise that
# the platform accepts. The arguments go to bell check. Once the install is through, the exit status is the one of bell
# check, which https://rattlebell.com/docs/checking explains under "Exit status".
set -eu
. "$(dirname "$0")/common.sh"

find_bell
cd "$root/tests"
"$bell" install --frozen-lockfile
# exec makes bell the process that Ctrl-C reaches, so it still reports what it decided.
exec "$bell" check "$@"
