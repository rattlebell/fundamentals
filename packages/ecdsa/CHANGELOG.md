# Changelog

What changed for a user of `rattlebell__ecdsa` in each release, the newest first.

## 0.2.0

### Breaking changes

- state the exact result of verify for every hash function (#110)

Only proofs are affected: a proof passes no hash function and no `Computes` any more, and takes `Computes` and
`computes` from `rattlebell__sha2`. The hash function comes from `rattlebell__sha2`, so a project raises that to
`^0.2.0` along with this package.

## 0.1.1

### Features

- prove the check of a signature against FIPS 186-5 (#85)

## 0.1.0

### Features

- add the package rattlebell__ecdsa (#49)
