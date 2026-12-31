# Changelog

What changed for a user of `rattlebell__rsa` in each release, the newest first.

## 0.2.0

### Breaking changes

- state the exact result of every function (#111)

Only proofs are affected: a proof passes no hash function, no `Computes`, and no digest length any more, and takes
`Computes` and `computes` from `rattlebell__sha2`. The hash function comes from `rattlebell__sha2`, so a project raises
that to `^0.2.0` along with this package.

## 0.1.1

### Features

- prove that each check accepts exactly the signatures of RFC 8017 (#82)

### Fixes

- answer an error for a hash function without output and a modulus too long to count (#81)

## 0.1.0

### Features

- add the package rattlebell__rsa (#48)
