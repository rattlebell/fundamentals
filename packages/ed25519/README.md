# @rattlebell/ed25519

The check of Ed25519 signatures of RFC 8032, over the SHA-512 of [`@rattlebell/sha2`](../sha2). It has
no signing and no key generation. No input aborts, and no function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

## Example

```rust
use rattlebell__ed25519::{InvalidSignature, KeyError, PublicKey};

// The key and the signature of the empty message of RFC 8032, 7.1, TEST 1.
let key = PublicKey::from_bytes(&[
    0xd7, 0x5a, 0x98, 0x01, 0x82, 0xb1, 0x0a, 0xb7, 0xd5, 0x4b, 0xfe, 0xd3, 0xc9, 0x64, 0x07, 0x3a,
    0x0e, 0xe1, 0x72, 0xf3, 0xda, 0xa6, 0x23, 0x25, 0xaf, 0x02, 0x1a, 0x68, 0xf7, 0x07, 0x51, 0x1a,
])
.unwrap();
let signature = [
    0xe5, 0x56, 0x43, 0x00, 0xc3, 0x60, 0xac, 0x72, 0x90, 0x86, 0xe2, 0xcc, 0x80, 0x6e, 0x82, 0x8a,
    0x84, 0x87, 0x7f, 0x1e, 0xb8, 0xe5, 0xd9, 0x74, 0xd8, 0x73, 0xe0, 0x65, 0x22, 0x49, 0x01, 0x55,
    0x5f, 0xb8, 0x82, 0x15, 0x90, 0xa3, 0x3b, 0xac, 0xc6, 0x1e, 0x39, 0x70, 0x1c, 0xf9, 0xb4, 0x6b,
    0xd2, 0x5b, 0xf5, 0xf0, 0x59, 0x5b, 0xbe, 0x24, 0x65, 0x51, 0x41, 0x43, 0x8e, 0x7a, 0x10, 0x0b,
];
assert_eq!(key.verify(b"", &signature), Ok(()));
assert_eq!(key.verify(b"message", &signature), Err(InvalidSignature));

assert_eq!(PublicKey::from_bytes(&[0xff; 32]), Err(KeyError::YNotReduced));
```

## API

- `PublicKey`: a point of the curve that was decoded once, with `Clone`, `Copy`, `Debug`, and the
  lawful `Eq`, `Ord`, and `Hash`. It orders by the bytes of its encoding.
  - `PublicKey::from_bytes(&[u8; 32]) -> Result<PublicKey, KeyError>`: decodes a key by RFC 8032,
    5.1.3. Each point has one encoding, and any other is refused.
  - `as_bytes(&self) -> &[u8; 32]`: the encoding.
  - `verify(&self, message: &[u8], signature: &[u8]) -> Result<(), InvalidSignature>`: checks a
    signature by RFC 8032, 5.1.7.
- `KeyError`: `YNotReduced` for a `y` at or above 2^255 - 19, `NotOnCurve` for a `y` that no point has,
  or `NegativeZero` for an `x` of 0 with the sign bit set; `InvalidSignature`: a unit struct that names
  no reason. Both have `Display` and the lawful `Eq`, `Ord`, and `Hash`.

## Limits

- A signature is 64 bytes, its `S` is below the order of the base point, and its `R` is the one encoding
  of a point, so nobody can turn a signature into another one of the same message without the private
  key.
- The equation is checked without the cofactor, which RFC 8032 allows, and with the hash reduced modulo
  the order. A checker with the cofactor takes some signatures this one refuses, which whoever made the
  key can craft on purpose. So where several parties have to agree on what is valid, let all of them use
  the same check.
- A key of small order is taken, as RFC 8032 does not refuse it. A signature under such a key proves
  nothing about a message: anyone can make one, and one signature can hold for many messages. A caller
  who takes keys from strangers binds the key itself into what is signed.
- Ed25519ctx, Ed25519ph, and Ed448 are not there.
- The whole message is needed at once, and the work grows with its length, so bound a length that comes
  from a peer.
- The keys, the messages, and the signatures are public, so the code branches on them, and its time
  tells what they are. Rattle proves nothing about timing. The package takes no secret and keeps none,
  so there is none to erase from memory.
- The code was not audited.

## License

Apache License 2.0, see [LICENSE](LICENSE).
