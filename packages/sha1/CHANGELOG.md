# Changelog

What changed for a user of `rattlebell__sha1` in each release, the newest first.

## 0.2.0

### Breaking changes

- follow the exact contracts of rattlebell__sha2 0.2.0 (#107)

Direct calls stay as they are. A project that proves a call of `new`, `update`, or `finalize` writes a closure where it
handed the method over as a function value, `|state, part| state.update(part)` in place of `Sha1::update`, and runs
`bell prove --default-tactic` once if it has no `proofs/Lib.antt`. A proof uses `Took sha1_function` with the `Took` of
`rattlebell__sha2` in place of `Sha1Took`. A project that names `rattlebell__sha2` too raises it to `^0.2.0` along with
this package.

## 0.1.1

### Features

- prove every function total and each digest equal to FIPS 180-4 (#68)

## 0.1.0

### Features

- add the package rattlebell__sha1 (#36)
