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

Not proven: that an implementation of `Digest` keeps the two rules on `OUTPUT_LEN` that the trait names, and anything
about time. Past the lengths under [Limits](#limits), the specs follow the code instead of the standard.

An implementation of `Digest` or `Compress` says what its results are through the ghost members `starts`, `takes`, and
`answers`, or `compresses`. Of the results of one that gives none, nothing is proven. So a function generic over
`Digest` learns only as much as the hash function it is called with promises.

### For the proofs of a caller

- `Rattle.rattlebell__sha2.specs` holds the names of the contracts: the four digests, and `Sha224Took` to `Sha512Took`,
  which say that a state is a hash in progress over a message. `Took`, `Chained`, and `padded` say the same of `Engine`.
- A function generic over `H: Digest` promises
  `Hashed H-Digest.starts H-Digest.takes H-Digest.answers message result`. Its proof puts the parts together with
  `no_step` and `one_more` of `Rattle.std.specs.System.Io.Streams`, or `joined_steps` of
  `Rattle.std.specs.Lemmas.Streams`. One that clones a state asks for `core::clone::ExactClone` beside `Digest`.
- `hashed-is` of `Rattle.rattlebell__sha2.specs.Lemmas.Messages` reads such a promise at one of the four functions, as
  `result ≡ sha256 message`. Beside it, `Lemmas.Digests` holds the length of each digest, and `Lemmas.Engines` that two
  engines over one message are equal, where the compression allows one result for each block, as that of the four
  functions does.
- `Lemmas.HashFunctions` proves the code that `hash_functions!` writes, and names what its loops keep. A package that
  calls the macro gives the ghost members of its implementations in `specs/Impls.antt`, as this one does.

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
  - `update(&mut self, data: &[u8])`: takes the next part of the message.
  - `finalize(self) -> Self::Output`: the digest of every part taken, in order.
  - `digest(data: &[u8]) -> Self::Output`: the digest of `data` in one call.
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
