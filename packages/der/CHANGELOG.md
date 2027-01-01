# Changelog

What changed for a user of `rattlebell__der` in each release, the newest first.

## 0.2.0

### Breaking changes

- state when read_optional_field ends and when it panics (#117)

Calls stay as they are, but a project that calls `read_optional_field` from `#[total]` or `#[never_panics]` code and has
no `proofs/Lib.antt` runs `bell prove --default-tactic` once.

## 0.1.2

### Features

- prove what each read answers (#62)

## 0.1.1

### Features

- read DER inside an OCTET STRING, an optional field, and a pair of integers (#51)

## 0.1.0

### Features

- add the package rattlebell__der (#30)
