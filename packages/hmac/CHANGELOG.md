# Changelog

What changed for a user of `rattlebell__hmac` in each release, the newest first.

## 0.2.0

### Breaking changes

- state the exact result of every function (#109)

Only proofs are affected: `Computes` and `Took` come from the specs of `rattlebell__sha2` now, and the laws
`hmac-computes`, `tag-is`, and `read-is` lead from a tag to RFC 2104. The hash function comes from `rattlebell__sha2`,
so a project raises that to `^0.2.0` along with this package.

## 0.1.1

### Features

- prove every function total and each tag equal to RFC 2104 (#71)

## 0.1.0

### Features

- add the package rattlebell__hmac (#7)
