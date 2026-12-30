# @rattlebell/rand

Not for secrets: this generator is predictable by design. Anyone who sees a few of its outputs can compute every
output before and after them, so never use it for keys, tokens, passwords, nonces, or anything an attacker may not
guess.

A seeded pseudorandom generator for simulations, tests, games, and sampling: xoshiro256** of Blackman and Vigna, with
the stream of their reference implementation. It draws words, floats in [0, 1), bytes, integers in a range without
modulo bias, and Fisher-Yates shuffles. Bad input is an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/Lib.antt`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them. That a draw from a range
  ends rests on the full period of the generator, which is proven too.
- `from_seed` returns the state of four outputs of SplitMix64, and `next_u64` returns the word and takes the step of
  xoshiro256**, both as their authors define them. No generator is ever all zero.
- `from_state` takes every state but the all-zero one as it is, and `state` gives it back.
- `next_u32`, `next_f64`, and `fill_bytes` return exactly the upper half, the upper 53 bits over 2^53, and the
  little-endian bytes of the next words. The float lies in [0, 1).
- `in_range` and `in_range_inclusive` return a value of their range: the one the method of Lemire takes from the first
  word it does not reject. For a range without a value they return the error that fits and draw nothing.
- `shuffle` returns a permutation: the one of Fisher and Yates with these draws.
- Each function that draws also names the state it leaves, so the draws after it are known as well.
- `Display` of both errors writes exactly the text of the error for a plain `{}`, and fails only when its writer does.
  The derived `Debug` of the generator and of both errors writes exactly its text for a plain `{:?}`.

`lemmas/Laws.antt` holds what follows for the proofs of a caller: the contracts of `next_f64`, of the ranges, and
of the shuffle each leave one result, two seeds never give one state, and two states never give one stream. The stream
comes back to a state after 2^256 - 1 words and not before, and it passes every state but the all-zero one. Import it
from `Rattle.rattlebell__rand.specs.Lemmas.Laws`.

Not proven: that the values are spread evenly or look random, and the text `Display` and `Debug` write for a hole with
options such as `{:>60}` or `{:#?}`.

## Example

```rust
use rattlebell__rand::{RangeError, Xoshiro256StarStar};

let mut generator = Xoshiro256StarStar::from_seed(42);
let die = generator.in_range_inclusive(1, 6).unwrap();
assert!((1..=6).contains(&die));

let mut cards = [1, 2, 3, 4, 5];
generator.shuffle(&mut cards);

assert_eq!(generator.in_range(5, 5), Err(RangeError::Empty { start: 5, end: 5 }));
```

## API

- `Xoshiro256StarStar`, with the lawful `Eq`, `Ord`, and `Hash` of its state, and `Clone`, which forks the stream:
  - `from_seed(seed: u64) -> Xoshiro256StarStar`: the state from four outputs of SplitMix64, never all zero.
  - `from_state(state: [u64; 4]) -> Result<Xoshiro256StarStar, StateError>`: the state as given.
  - `state(&self) -> [u64; 4]`: the state, to save the stream and resume it by `from_state`.
  - `next_u64(&mut self) -> u64` and `next_u32(&mut self) -> u32`: the next word, or its upper half.
  - `next_f64(&mut self) -> f64`: a float in [0, 1) with 53 random bits.
  - `fill_bytes(&mut self, bytes: &mut [u8])`: the next words in little-endian order.
  - `in_range(&mut self, start: u64, end: u64) -> Result<u64, RangeError>`: a value of `start..end`.
  - `in_range_inclusive(&mut self, low: u64, high: u64) -> Result<u64, RangeError>`: a value of `low..=high`.
  - `shuffle<T>(&mut self, items: &mut [T])`: Fisher and Yates, each order as likely.
- `StateError`, with `Display` and the lawful `Eq`, `Ord`, and `Hash`:
  - `AllZero`: the four words are zero, a state the generator never leaves.
- `RangeError`, with `Display` and the lawful `Eq`, `Ord`, and `Hash`:
  - `Empty { start, end }`: the half-open range has no value, since `start` is not below `end`.
  - `Reversed { low, high }`: the closed range has no value, since `low` is above `high`.

## Limits

- No randomness of the operating system: the caller gives the seed. A seed from the clock or a counter is fine for a
  simulation and useless against an adversary.
- Ranges are of `u64` alone; map a signed or a smaller range onto one by hand. A range draws by the multiply and reject
  of Lemire, so a draw may take more than one word, and a range of one value still takes one.
- A refused range draws nothing, and a slice of no or one element shuffles without a draw.
- No jump ahead and no streams in parallel yet: fork a stream with `Clone`, or seed each with its own number.

## License

Apache License 2.0, see [LICENSE](LICENSE).
