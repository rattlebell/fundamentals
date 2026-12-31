# Changelog

What changed for a user of `rattlebell__aead` in each release, the newest first.

## 0.2.0

### Breaking changes

- promise an end, no panic, and one result for every Aead (#108)

Direct calls of the three ciphers stay as they are. A project that proves a call of `new`, `seal`, or `open` writes a
closure that calls the method where it handed it over as a function value, such as `Aes256Gcm::seal`, and runs
`bell prove --default-tactic` once if it has no `proofs/Lib.antt`. Your own implementation of `Aead` gives `algorithm`
without an `Option` and `keyed` in place of `new_gives`, and proves three members about `clone()`, as the README says
under "Another implementation".

## 0.1.1

### Features

- prove every function total and each cipher equal to its standard (#69)

## 0.1.0

### Features

- add the package rattlebell__aead (#42)
