# Changelog

What changed for a user of `rattlebell__ecdsa` in each release, the newest first.

## 0.3.0

### Breaking changes

- state a signature by the `integer_pair_of` of rattlebell__der 0.2.0 (#117)

Calls and proofs stay as they are, but a project that names `rattlebell__der` for the `integer_pair_of` in `IsSignature`
and in the law `in_range` raises it to `^0.2.0` along with this package. One that names `rattlebell__modular` raises
that to `^0.2.0` too.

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
