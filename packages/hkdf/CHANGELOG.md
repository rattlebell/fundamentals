# Changelog

What changed for a user of `rattlebell__hkdf` in each release, the newest first.

## 0.2.0

### Breaking changes

- state the exact result of every function (#113)

Only proofs are affected: `holding`, `tag`, and `tag_bytes` take the place of `HoldsKey` and `Reads`, and the laws
`expand-is` and `derive_key-is` lead from a key to RFC 5869. `block`, `blocks`, and `expand` take `mac`, the HMAC under
the key, in place of `hash`, `size`, and `key`. The hash function comes from `rattlebell__sha2`, so a project raises
that to `^0.2.0` along with this package.

## 0.1.1

### Features

- prove every function against RFC 5869 (#79)

## 0.1.0

### Features

- add the package rattlebell__hkdf (#46)
