# @rattlebell/hkdf

HKDF, the key derivation of RFC 5869, over each SHA-2 hash function of [`@rattlebell/sha2`](../sha2).
It turns a secret of high entropy, such as the shared secret of a key agreement, into one
pseudorandom key and derives a key for each use from it. Any other hash function that implements the
`Digest` of `@rattlebell/sha2` works too, such as `Sha1` of [`@rattlebell/sha1`](../sha1) for an old
protocol. No input aborts, and no function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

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
- Rattle proves nothing about timing, and no build can promise what the compiled code does about it.
  The steps depend on the lengths of the inputs and not on their bytes, which is no proof against a
  timing side channel. The code was not audited.
- Keys and states are not erased from memory when they end.

## License

Apache License 2.0, see [LICENSE](LICENSE).
