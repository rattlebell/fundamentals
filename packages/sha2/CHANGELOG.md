# Changelog

What changed for a user of `rattlebell__sha2` in each release, the newest first.

## 0.2.0

### Breaking changes

- state the exact result of every hash method (#107)

Direct calls of the four hash functions stay as they are. A project that proves a call of `new`, `update`, or `finalize`
writes a closure where it handed the method over as a function value, `|state, part| state.update(part)` in place of
`Sha256::update`, and runs `bell prove --default-tactic` once if it has no `proofs/Lib.antt`. Your own proof uses the
words the README names under "For the proofs of a caller" in place of `Hashed`, `Starts`, `Takes`, and `Sha256Took`.

Your own hash function follows "Another hash function" in the README: an implementation of `Digest` or `Compress` gives
the new ghost members and does not replace `digest`, a call of `hash_functions!` starts with `#[partial]`, and the root
of the crate does not say `#![dialect(Rust)]`.

## 0.1.2

### Features

- prove that the package is total and returns the digests of FIPS 180-4 (#60)

## 0.1.1

### Features

- let another package build a hash function on the block engine (#34)

## 0.1.0

### Features

- add the package rattlebell__sha2 (#6)
