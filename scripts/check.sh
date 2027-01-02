#!/usr/bin/env bash
# The check of the repository that builds and tests, the same on a machine and in CI, with no
# argument: the tests of the scripts themselves pass; every package is wired into the test program,
# carries the root LICENSE, and passes the local rules of a publish; then the test program builds and
# runs. Exit 0 is a pass. scripts/check-verified-build.sh is the other check.
set -eu
. "$(dirname "$0")/common.sh"

finish() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "check.sh: step \"$step\" failed" >&2
  fi
  exit "$status"
}
trap finish EXIT

step="test the scripts"
# From root, since node would take a mark of a glob in the path of the checkout for one too, and pass with no test run.
(cd "$root" && node --test 'scripts/**/*.test.mjs')

step="find bell"
find_bell

for dir in "$root"/packages/*/; do
  name=$(basename "$dir")

  step="wire packages/$name into the test program"
  node -e '
    const [manifest, name] = process.argv.slice(1);
    const dependency = (require(manifest).dependencies ?? {})["rattlebell__" + name];
    process.exit(dependency?.path === "../packages/" + name ? 0 : 1);
  ' "$root/tests/rattlebell.json" "$name" ||
    fail "packages/$name: tests/rattlebell.json has no dependency rattlebell__$name with the path ../packages/$name"
  # The whole line as main writes it, so a call in a comment or of a longer name does not count. The build
  # refuses the call without its mod line.
  grep -Fqx "    $name::run();" "$root/tests/src/main.rt" ||
    fail "packages/$name: tests/src/main.rt does not call $name::run(); on a line of its own"

  step="compare the LICENSE of packages/$name with the root LICENSE"
  cmp -s "$root/LICENSE" "$dir/LICENSE" ||
    fail "packages/$name/LICENSE is missing or differs from the root LICENSE"

  # Packs the package in memory and checks it by the rules of a publish, with no login, no request, and no file.
  step="check packages/$name as a publish would"
  (cd "$dir" && "$bell" publish --dry-run)
done

cd "$root/tests"
step="bell install"
"$bell" install
step="build and run the test program"
"$bell" run
echo "check.sh: every package passed"
