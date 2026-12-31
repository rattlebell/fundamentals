# Changelog

What changed for a user of `rattlebell__sha1` in each release, the newest first.

## 0.2.0

### Breaking changes

- follow the exact contracts of rattlebell__sha2 0.2.0 (#107)

Calls stay as they are. A proof uses `Took sha1_function` with the `Took` of `rattlebell__sha2` in place of `Sha1Took`,
and a project without `proofs/Lib.antt` runs `bell prove --default-tactic` once. A project that names `rattlebell__sha2`
too raises it to `^0.2.0` along with this package.

## 0.1.1

### Features

- prove every function total and each digest equal to FIPS 180-4 (#68)

## 0.1.0

### Features

- add the package rattlebell__sha1 (#36)
