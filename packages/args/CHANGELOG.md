# Changelog

What changed for a user of `rattlebell__args` in each release, the newest first.

## 0.2.0

### Breaking changes

- say when parse can panic and what every result of it rests on (#119)

Calls stay as they are, but a project that calls `parse` from `#[never_panics]` code and has no `proofs/Lib.antt` runs
`bell prove --default-tactic` once, as one that calls it from `#[total]` code did before. A proof that takes `Reads`
apart finds its fields in another order: the arguments that were taken, the iterator behind them, `Yields`, the result,
and last how the reading stopped. One that goes through the law `parses_list` stays as it is.

## 0.1.1

### Features

- prove what the parser, the matches, and the usage text give (#61)

## 0.1.0

### Features

- add the package rattlebell__args (#9, #15)
