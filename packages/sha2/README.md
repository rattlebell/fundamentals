# @rattlebell/sha2

The SHA-2 hash functions of FIPS 180-4: SHA-224, SHA-256, SHA-384, and SHA-512. Each is a state that implements the
trait `Digest`, which takes a message in parts of any length and answers its digest, or does both in one call. No
input aborts, and no function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

The code is written for clarity first. It makes no claim about timing side channels.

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
