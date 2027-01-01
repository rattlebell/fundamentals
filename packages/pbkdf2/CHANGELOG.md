# Changelog

What changed for a user of `rattlebell__pbkdf2` in each release, the newest first.

## 0.2.1

### Features

- promise an end and no panic of derive for every hash function (#118)

## 0.2.0

### Breaking changes

- state the exact result of derive for every hash function (#114)

Only proofs are affected: `IsHash`, `is-hash`, and `is-sha224` to `is-sha512` are gone, and the law `derived-is-pbkdf2`
leads from a derived key to RFC 8018. The hash function comes from `rattlebell__sha2`, so a project raises that to
`^0.2.0` along with this package.

## 0.1.1

### Features

- prove derive total and its key equal to PBKDF2 of RFC 8018 (#80)

## 0.1.0

### Features

- add the package rattlebell__pbkdf2 (#24)
