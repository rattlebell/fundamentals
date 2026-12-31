# Changelog

What changed for a user of `rattlebell__sha2` in each release, the newest first.

## 0.2.0

### Breaking changes

- state the exact result of every hash method (#107)

Calls of the four hash functions stay as they are, but a project that proves a call of `new`, `update`, or `finalize`
and has no `proofs/Lib.antt` runs `bell prove --default-tactic` once. Your own implementation of `Digest` or `Compress`
gives the new ghost members and does not replace `digest`, your own call of `hash_functions!` starts with `#[partial]`,
and your own proof uses the words the README names under "For the proofs of a caller" in place of `Hashed`, `Starts`,
`Takes`, and `Sha256Took`.

## 0.1.2

### Features

- prove that the package is total and returns the digests of FIPS 180-4 (#60)

## 0.1.1

### Features

- let another package build a hash function on the block engine (#34)

## 0.1.0

### Features

- add the package rattlebell__sha2 (#6)
