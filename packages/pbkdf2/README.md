# @rattlebell/pbkdf2

PBKDF2, the key derivation of RFC 8018, section 5.2, over [`@rattlebell/hmac`](../hmac) with each SHA-2 hash function
of [`@rattlebell/sha2`](../sha2). One function fills a key of any length from a password, a salt, and a count of
iterations. Bad input is an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`. The first two hold for
every hash function `H`, the third for SHA-224, SHA-256, SHA-384, and SHA-512:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them. `derive` lets a state of `H`
  go out of scope, so for a hash function of your own its `Drop` has to end without a panic too.
- `derive` refuses a count of 0, a key of no byte, and a key longer than 2^32 - 1 times `H::OUTPUT_LEN` bytes, each with
  its error under [API](#api), and leaves the key as it was.
- For every other input it answers `Ok(())`, and up to the lengths under [Limits](#limits) the key holds exactly the
  bytes section 5.2 of RFC 8018 defines for the password, the salt, the count, and the length of the key.
  `specs/Rfc8018.antt` writes them from the RFC as `pbkdf2`, over the `hmac` of [`@rattlebell/hmac`](../hmac).
- `Display` of `DeriveError` writes exactly its text for a plain `{}`, and fails only when its writer does.

The third holds for another hash function too, with the digest that its implementation of `Digest` names, once that has
`OUTPUT_LEN` bytes. For one whose digests have another length the RFC defines no key, and `specs/Derived.antt` says
exactly what `derive` gives: with longer digests `Ok(())` and a key that takes the first `OUTPUT_LEN` bytes of each
block, with shorter ones what [Limits](#limits) tells.

Not proven: that `specs/Rfc8018.antt` says what the RFC says, which a reader has to compare; anything about timing; the
text `Display` writes for a hole with options such as `{:>60}`, and the text `Debug` writes; and that the memory
suffices.

### For the proofs of a caller

- `Rattle.rattlebell__pbkdf2.specs` holds the words of the contract. `outcome size iterations length` says which input
  `derive` refuses, and with which error. For any other, `derived prf salt size iterations key` is its answer beside the
  key it leaves in place of `key`, where `prf` is `prf_of H-Digest.function H-Digest.BLOCK_LEN password`: HMAC under the
  password over the hash function of `H`.
- No clause has a premise on `H`, and each names one answer and one key. So a function generic over `H: Digest` states
  its result in the same words, and its `total_if` and `panics_only_if` as the README of
  [`@rattlebell/sha2`](../sha2) says for one that lets a state go out of scope.
- `derived-is-pbkdf2` of `Rattle.rattlebell__pbkdf2.specs.Lemmas.Laws` leads from there to RFC 8018. Where each output
  of `prf` has `size` bytes, and `size` is at least 1, the answer is `Ok(())` and the key
  `pbkdf2 prf salt size iterations (length key)`. `length-hmac` of `@rattlebell/hmac` gives that length from the length
  of a digest, which `length-sha256` and its siblings of `@rattlebell/sha2` prove. So a caller of `derive::<Sha256>`
  that is not refused learns `result ≡ Ok tt` and
  `key.new ≡ pbkdf2 (hmac sha256 64 password.now) salt.now 32 iterations (length key.old)`.
- `Laws` also holds that `pbkdf2` has the length asked for, `length-pbkdf2`; that a shorter key is the start of a longer
  one, `shorter-pbkdf2`; and that zeros behind a password change nothing while it fits in a block of the hash function,
  `pbkdf2-zeros`.

## Example

```rust
use rattlebell__pbkdf2::{derive, DeriveError};
use rattlebell__sha2::Sha256;

let mut key = [0u8; 20];
assert_eq!(derive::<Sha256>(b"password", b"salt", 4096, &mut key), Ok(()));
assert_eq!(key[..4], [0xc5, 0xe4, 0x78, 0xd5]);
assert_eq!(derive::<Sha256>(b"password", b"salt", 0, &mut key), Err(DeriveError::ZeroIterations));
```

To check a password later, store the salt, the count, and a tag under the derived key, and let `verify` of
`rattlebell__hmac` compare it, which reads every byte whatever they are:

```rust
use rattlebell__hmac::{Hmac, TagMismatch};
use rattlebell__pbkdf2::derive;
use rattlebell__sha2::Sha256;

fn check(password: &[u8], salt: &[u8], iterations: u32, stored: &[u8]) -> Result<(), TagMismatch> {
    let mut key = [0u8; 32];
    derive::<Sha256>(password, salt, iterations, &mut key).map_err(|_| TagMismatch)?;
    let mut state = Hmac::<Sha256>::new(&key);
    state.update(b"password check"); // the same text when you store it, with `finalize` for `verify`
    state.verify(stored)
}
```

## API

- `derive<H: Digest>(password: &[u8], salt: &[u8], iterations: u32, key: &mut [u8]) -> Result<(), DeriveError>`: fills
  `key`, whose length is the length derived, with `H` a hash function of `rattlebell__sha2`.
- `DeriveError`: `ZeroIterations`, `EmptyKey`, or `KeyTooLong { length }` for more than 2^32 - 1 outputs of `H`, each
  refused by RFC 8018. It has `Display` and the lawful `Eq`, `Ord`, and `Hash`. On an error the key is left as it was,
  but for a hash function that breaks the rules of `Digest`, see [Limits](#limits).

## What the caller brings

- **The salt**, random bytes of its own for each password, 16 of them or more. The package makes no random bytes.
- **The count of iterations.** The work grows with it, so take the largest your program can wait for, and bound one that
  comes from outside. For a password to store, OWASP advised 600,000 with SHA-256 in 2023.

## Limits

- **Rattle proves nothing about timing, and this code is not audited.** It is written with no branch and no index that
  depends on a byte of the password or of the key, but no build can promise what the compiled code does. The time does
  tell the length of a password longer than the block of the hash function.
- **PBKDF2 takes little memory**, so hardware made for it tries many passwords at once. For a new password store, take a
  function that needs memory, such as Argon2; PBKDF2 is for the protocols and the formats that name it.
- **A password and the same password with zero bytes after it give one key** while both fit the block of the hash
  function, since HMAC pads a short key with them.
- **Each `H::OUTPUT_LEN` bytes of the key cost the whole work again**, for you but not for an attacker who needs only the
  first. Derive no more than one output, and expand it by another function if you need more.
- **A hash function of your own has to keep the rules of `Digest`.** For one with an output shorter than its
  `OUTPUT_LEN`, `derive` never panics, but it gives no key of RFC 8018: it answers `KeyTooLong` at the first block that
  begins with too short a tag, with the blocks before it written, and it does not check the tags after the first of a
  block.
- With SHA-224 and SHA-256, a password has at most 2^61 - 1 bytes and a salt at most 2^61 - 69, by the limits of
  [`@rattlebell/hmac`](../hmac). Past that, the specs of [`@rattlebell/sha2`](../sha2) follow the code instead of the
  standard.
- The password, the key, and what lies between are not erased from memory.

## License

Apache License 2.0, see [LICENSE](LICENSE).
