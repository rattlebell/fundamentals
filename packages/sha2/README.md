# @rattlebell/sha2

The SHA-2 hash functions of FIPS 180-4: SHA-224, SHA-256, SHA-384, and SHA-512. Each is a state that implements the
trait `Digest`, which takes a message in parts of any length and answers its digest, or does both in one call. No
input aborts, and no function does IO.

The code is written for clarity first. It makes no claim about timing side channels.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none aborts and each ends, so a `#[total]` caller can call them.
- `Sha224`, `Sha256`, `Sha384`, and `Sha512` answer exactly the digest of FIPS 180-4, which `specs/` writes from the
  standard as `sha224`, `sha256`, `sha384`, and `sha512`. That holds for one call and for a message in parts, however it
  is split, and a clone goes on from the same message as its original.
- `Engine` hands any `Compress` the message with the padding of section 5.1, one block after another, and `finish`
  returns the last hash value.
- Every method of `Digest` and `Compress` ends, never panics, and gives one result for one input, whatever implements
  them. The traits demand it, so a function generic over them can promise the same.

Not proven: that an implementation of `Digest` keeps the two rules on `OUTPUT_LEN` that the trait names, and anything
about time. Past the lengths under [Limits](#limits), the specs follow the code instead of the standard.

### For the proofs of a caller

- `Digest` has two ghost members. `function` is the hash function on values: `started` is the state after `new`,
  `absorbed state part` that after `update`, `answer state` what `finalize` gives, `hash message` what `digest` gives,
  and `bytes digest` what `as_ref()` reads. `laws` says how they hang together: `joins`, that two parts in a row are
  one; `begins`, that the empty message changes nothing at the start; `answers`, that a state that took a message
  answers its `hash`; and `clones` and `reads`, that `clone()` of a state gives an equal one, that `as_ref()` of a
  digest reads its bytes, and that the two end and never panic.
- For the four functions, `hash message` is `sha224 message`, `sha256 message`, `sha384 message`, or `sha512 message`
  of `Rattle.rattlebell__sha2.specs`. So `Sha256::digest(data)` promises `result ≡ sha256 data.now`, and the laws put
  the parts of a stream together, as in `grind (auto, laws.joins, laws.answers)` with
  `laws = sha256-impl-crate-Digest-for-Sha256-members.laws` of `Rattle.rattlebell__sha2.contracts`.
- `Took function message state` says that `state` took `message`, for a contract over a hash in progress.
  `took-nothing`, `took-more`, and `answer-is` of `Rattle.rattlebell__sha2.specs.Lemmas.Messages` carry it from `new`
  to `finalize`.
- A function generic over `H: Digest` names its result by `H-Digest.function`, and states `total_if { ⊤ }` and
  `panics_only_if { ⊥ }` where it hands each state on. One that lets a state go out of scope runs its `Drop`, of which
  the trait can promise nothing, so it states `total_if { (state : _) → H-Drop.drop-total_if this-call state }` and
  `panics_only_if { (state : _) × H-Drop.drop-allows this-call state panic }`.
- `Computes H-Digest.function hash` says that `hash` gives the bytes of each digest. `computes` of the same lemmas
  proves it for each function that `hash_functions!` writes, and `digest-is` and `digest-of` go from a digest to the
  bytes read of it.
- A call of `new`, `update`, `finalize`, or `compress` leaves a goal that the default tactic closes. A project without
  `proofs/Lib.antt` runs `bell prove --default-tactic` once to get it. None of the four can be handed over as a
  function value: write the closure `|state, part| state.update(part)` in place of `Sha256::update`.
- `Rattle.rattlebell__sha2.specs.Lemmas.Digests` holds the length of each digest. `Lemmas.Engines` holds what follows
  for an `Engine`: `absorbed-joins`, that the split of a message changes nothing, and `finished-is`, that `finish`
  answers `chained` over `padded` of the message, for a caller that uses `Engine` without the macro.

### Another hash function

- An implementation of `Digest` gives `function` and proves `laws`; one of `Compress` gives `compressed`, the hash value
  after one more block. `bell check` refuses one that may panic, run for ever, or give two results for one input.
- `hash_functions!` writes both for a function of FIPS 180-4. The package that calls it gives `function` and
  `compressed` in its `specs/Impls.antt` and proves `laws` in its `proofs/Impls.antt`, one application of `lawful` of
  `Rattle.rattlebell__sha2.specs.Lemmas.HashFunctions` per function, as [`@rattlebell/sha1`](../sha1) does.
- The root of a crate that implements one of the traits does not say `#![dialect(Rust)]`, or `bell check` refuses the
  implementation. Each module says it at its own head instead.

## Example

```rust
use rattlebell__sha2::{Digest, Sha256};

let digest = Sha256::digest(b"abc");
assert_eq!(digest.as_ref().len(), Sha256::OUTPUT_LEN);
assert_eq!(digest[0], 0xba);

let mut state = Sha256::new();
state.update(b"a");
state.update(b"bc");
assert_eq!(state.finalize(), digest);
```

## API

- `Digest`, the trait of every state:
  - `const BLOCK_LEN: usize`: the block length in bytes.
  - `const OUTPUT_LEN: usize`: the digest length in bytes, at most `BLOCK_LEN`.
  - `type Output: AsRef<[u8]> + Copy`: the digest, an array of `OUTPUT_LEN` bytes; `as_ref()` reads it as `&[u8]`.
  - `new() -> Self`: a hash of the empty message.
  - `update(&mut self, part: &[u8])`: takes the next part of the message.
  - `finalize(self) -> Self::Output`: the digest of every part taken, in order.
  - `digest(data: &[u8]) -> Self::Output`: the digest of `data` in one call, which no implementation replaces.
- `Sha224`, `Sha256`, `Sha384`, `Sha512`: the four states, with `Clone` and the lawful `Eq`, `Ord`, and `Hash`. The
  digest is `[u8; 28]`, `[u8; 32]`, `[u8; 48]`, and `[u8; 64]`, and a block is 64 bytes for the first two and 128 for
  the others. A plain hash state is no secret, so it keeps the lawful traits (rule 2 of CONTRIBUTING); it derives no
  `Debug`, which would print the buffered message bytes into whatever logs it. The comparison of two states is not
  constant-time, so do not compare a state that took a secret.
- `hash_functions!`: the way to add another hash function of FIPS 180-4, such as SHA-1. It writes a state such as the
  four from its word, its initial hash value, the length of its digest, and a function with its rounds. The doc of the
  macro names each argument and what a module holds after the call.
- `Engine<H: Compress<N>, const N: usize>`: a hash in progress, which `hash_functions!` stands on. It cuts the message
  into blocks of `N` bytes and pads its end as section 5.1 says. It has the traits of the four states, as far as `H` has
  them.
  - `new(initial: H) -> Engine<H, N>`: a hash of the empty message, from the initial hash value. It is there for an `N`
    of 64 and of 128, the block lengths of the standard; an engine of another length does not build.
  - `update(&mut self, data: &[u8])`: takes the next part of the message.
  - `finish(self) -> H`: the hash value after the padded end of the message.
- `Compress<const N: usize>`, the trait of a hash value `H` over blocks of `N` bytes:
  - `compress(&mut self, block: &[u8; N])`: advances the hash value by one block.

## Limits

FIPS 180-4 takes messages shorter than 2^64 bits for SHA-224 and SHA-256, and shorter than 2^128 bits for SHA-384 and
SHA-512. The length field holds the bit length modulo 2^64 and 2^128. So every message up to 2^61 - 1 bytes, and
2^125 - 1 bytes, gets the digest of the standard; past that the length wraps instead of aborting, and the digest is not
one the standard defines. Nothing refuses input: every byte string within these lengths is a message.

## License

Apache License 2.0, see [LICENSE](LICENSE).
