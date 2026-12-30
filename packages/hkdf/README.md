# @rattlebell/hkdf

HKDF, the key derivation of RFC 5869, over each SHA-2 hash function of [`@rattlebell/sha2`](../sha2).
It turns a secret of high entropy, such as the shared secret of a key agreement, into one
pseudorandom key and derives a key for each use from it. Any other hash function that implements the
`Digest` of `@rattlebell/sha2` works too, such as `Sha1` of [`@rattlebell/sha1`](../sha1) for an old
protocol. No input aborts, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`. The first two hold for
every hash function `H`, the next three for SHA-224, SHA-256, SHA-384, and SHA-512, with every salt, key, info, and
input key material up to the lengths under [Limits](#limits):

- Every function is total: none aborts and each ends, so a `#[total]` caller can call them.
- Every function of `Hkdf` has exactly one result for each input, which its contract names.
- The state `extract` returns holds exactly the pseudorandom key section 2.2 of RFC 5869 defines for the salt and the
  input key material, and that of `from_pseudorandom_key` exactly the key it is given.
- `expand` returns `Ok` for each length of at most 255 digests, with exactly the output section 2.3 defines for the key,
  the info, and the length, and `Err(OutputTooLong)` for every other. `specs/Rfc5869.antt` writes both sections from
  the RFC.
- `derive_key` returns exactly the first block of that output, which is the output as long as a digest.
- `Display` of `OutputTooLong` writes exactly its text for a plain `{}`, and fails only when its writer does.

The three hold for another hash function too, with the digest that its implementation of `Digest` names, once that has
`OUTPUT_LEN` bytes. Where it has not, which breaks the rules of `Digest`, an `Ok` of `expand` is the start of the 255
blocks there are, and a length that they do not fill is an `Err(OutputTooLong)` too.

Not proven: that `specs/Rfc5869.antt` says what the RFC says, which a reader has to compare; anything about timing; that
the keys are hard to guess, which rests on the hash function; the text `Display` writes for a hole with options such as
`{:>60}`, and the text `Debug` writes; and that the memory suffices.

### For the proofs of a caller

- `Rattle.rattlebell__hkdf.specs` holds the words of the contracts.
  `holding H-Digest.function H-Digest.BLOCK_LEN key` is the state that holds the pseudorandom key `key`.
  `tag H-Digest.function state message` is the digest of HMAC for `message` under the key of `state`, and
  `tag_bytes H-Digest.function state message` its bytes.
- `extract hash size salt input_key_material` is the key of section 2.2 over a hash function `hash` with blocks of
  `size` bytes. `block mac info number`, `blocks mac info count`, and `expand mac info digest_size length` are the block
  T(`number`), the first `count` blocks, and the output of section 2.3, where `mac` is HMAC under the pseudorandom key.
  `IsLength digest_size length` says that an output may have `length` bytes.
- No contract has a premise. Each names one result for every `H: Digest`, so a function generic over `H` needs no bound
  beside `Digest`.
- Two laws of `Rattle.rattlebell__hkdf.specs.Lemmas.Laws` lead from there to RFC 5869, for a `state` that holds `key`.
  By `expand-is`, `expand` refuses no length that `IsLength` allows and answers
  `expand (hmac hash size key) info digest_size length`, with the `hmac` of `@rattlebell/hmac`. By `derive_key-is`, the
  bytes of what `derive_key` returns are that output with the length of a digest.
- Both ask for three facts of the hash function. `Computes H-Digest.function hash` of `@rattlebell/sha2` says that
  `hash` gives the bytes of each digest; `computes` of `Rattle.rattlebell__hmac.specs.Lemmas.Laws` proves it for the
  functions of `@rattlebell/sha2`. `H-Digest.laws` holds of every `H: Digest`. The length of a digest is a fact such as
  `length-sha256` of `Rattle.rattlebell__sha2.specs.Lemmas.Digests`.
- The contract of `extract` names the hash function `hash_bytes H-Digest.function`, a word of `@rattlebell/hmac` for the
  bytes of each digest. `Computes` says that it gives the same bytes as `hash`.
- `Laws` also holds `tag_bytes-is`, that `tag_bytes H-Digest.function state` is `hmac hash size key`, for a digest of
  any length; `expand-one_digest`, that T(1) is the output as long as a digest; `expand-start`, that a shorter output is
  the start of a longer one; `length-expand`, that an output is as long as asked for; and `extract-no_salt`, that the
  empty salt gives the key of a salt of zeros.

## Example

```rust
use rattlebell__hkdf::{Hkdf, OutputTooLong};
use rattlebell__sha2::Sha256;

/// The keys of the two directions of a session, from the secret both sides share.
fn session_keys(shared_secret: &[u8], salt: &[u8]) -> Result<(Vec<u8>, Vec<u8>), OutputTooLong> {
    let hkdf = Hkdf::<Sha256>::extract(salt, shared_secret);
    Ok((hkdf.expand(b"example v1 client to server", 32)?, hkdf.expand(b"example v1 server to client", 32)?))
}

let (to_server, to_client) = session_keys(&[7; 32], b"a random salt").unwrap();
assert_eq!(to_server.len(), 32);
assert!(to_server != to_client);

let hkdf = Hkdf::<Sha256>::extract(b"", &[7; 32]);
assert_eq!(hkdf.expand(b"", 255 * 32 + 1), Err(OutputTooLong));
```

## API

- `Hkdf<H>`: one pseudorandom key over a hash function `H`, which implements the `Digest` of
  `rattlebell__sha2`, with `Clone`. It holds state derived from the key, so it has no `Debug`, no
  comparison, and no `Hash`.
  - `Hkdf::<H>::extract(salt: &[u8], input_key_material: &[u8]) -> Hkdf<H>`: the step HKDF-Extract.
  - `Hkdf::<H>::from_pseudorandom_key(key: &H::Output) -> Hkdf<H>`: skips that step for a key that
    is pseudorandom already.
  - `expand(&self, info: &[u8], length: usize) -> Result<Vec<u8>, OutputTooLong>`: the step
    HKDF-Expand.
  - `derive_key(&self, info: &[u8]) -> H::Output`: the first `H::OUTPUT_LEN` bytes of `expand`, with
    no error.
- `OutputTooLong`: the error of `expand`, a unit struct with `Display` and the lawful `Eq`, `Ord`, and
  `Hash`.

## Salt and info

- The salt makes the extracted key independent of other uses of the same input. It need not be
  secret; random bytes are best, and the empty salt is allowed. The caller brings them: the package
  makes no random bytes.
- The info names the use of an output, such as the protocol, its version, and the direction. The same
  key and the same info always give the same output, so give every use an info of its own. Where it is
  put together from parts, write the length of each part in front of it, so two uses never read alike.

## Limits

- The input key material has to hold enough entropy. A password does not: use a slow password hash,
  such as Argon2, for one.
- An output has at most 255 times `H::OUTPUT_LEN` bytes, as RFC 5869 says: 8160 with SHA-256.
- The salt is the key of an HMAC, and the input key material and the info are part of its messages, so the lengths under
  "Limits" of [`@rattlebell/hmac`](../hmac) hold for them. Past those, the specs follow the code instead of the RFC.
- Rattle proves nothing about timing, and no build can promise what the compiled code does about it.
  The steps depend on the lengths of the inputs and not on their bytes, which is no proof against a
  timing side channel. The code was not audited.
- Keys and states are not erased from memory when they end.

## License

Apache License 2.0, see [LICENSE](LICENSE).
