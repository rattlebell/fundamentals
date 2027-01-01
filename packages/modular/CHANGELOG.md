# Changelog

What changed for a user of `rattlebell__modular` in each release, the newest first.

## 0.2.0

### Breaking changes

- name each result whole in its contract (#120)

Calls stay as they are, but a project that calls `sum_of_multiples` from `#[total]` or `#[never_panics]` code and has no
`proofs/Lib.antt` runs `bell prove --default-tactic` once. A proof that reads the contract of `sum_of_multiples`, or of
any function of `Modulus` but `to_be_bytes`, inside the postcondition of a closure writes `.ensures.value` in place of
`.ensures`.

## 0.1.1

### Features

- prove the arithmetic modulo an odd number (#63)

## 0.1.0

### Features

- add the package rattlebell__modular (#27)
