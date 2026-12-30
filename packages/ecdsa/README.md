# @rattlebell/ecdsa

The check of ECDSA signatures of FIPS 186-5 over the curves P-256 and P-384, with the SHA-2 hash
functions of [`@rattlebell/sha2`](../sha2). It has no signing and no key generation. No input aborts,
and no function does IO.

## Example

```rust
use rattlebell__ecdsa::{Curve, InvalidSignature, KeyError, PublicKey};
use rattlebell__sha2::Sha256;

// The key and the signature of "sample" with SHA-256 of RFC 6979, A.2.5.
let key = PublicKey::from_sec1(Curve::P256, &[
    0x04, 0x60, 0xfe, 0xd4, 0xba, 0x25, 0x5a, 0x9d, 0x31, 0xc9, 0x61, 0xeb, 0x74, 0xc6, 0x35, 0x6d,
    0x68, 0xc0, 0x49, 0xb8, 0x92, 0x3b, 0x61, 0xfa, 0x6c, 0xe6, 0x69, 0x62, 0x2e, 0x60, 0xf2, 0x9f,
    0xb6, 0x79, 0x03, 0xfe, 0x10, 0x08, 0xb8, 0xbc, 0x99, 0xa4, 0x1a, 0xe9, 0xe9, 0x56, 0x28, 0xbc,
    0x64, 0xf2, 0xf1, 0xb2, 0x0c, 0x2d, 0x7e, 0x9f, 0x51, 0x77, 0xa3, 0xc2, 0x94, 0xd4, 0x46, 0x22,
    0x99,
])
.unwrap();
let signature = [
    0x30, 0x46, 0x02, 0x21, 0x00, 0xef, 0xd4, 0x8b, 0x2a, 0xac, 0xb6, 0xa8, 0xfd, 0x11, 0x40, 0xdd,
    0x9c, 0xd4, 0x5e, 0x81, 0xd6, 0x9d, 0x2c, 0x87, 0x7b, 0x56, 0xaa, 0xf9, 0x91, 0xc3, 0x4d, 0x0e,
    0xa8, 0x4e, 0xaf, 0x37, 0x16, 0x02, 0x21, 0x00, 0xf7, 0xcb, 0x1c, 0x94, 0x2d, 0x65, 0x7c, 0x41,
    0xd4, 0x36, 0xc7, 0xa1, 0xb6, 0xe2, 0x9f, 0x65, 0xf3, 0xe9, 0x00, 0xdb, 0xb9, 0xaf, 0xf4, 0x06,
    0x4d, 0xc4, 0xab, 0x2f, 0x84, 0x3a, 0xcd, 0xa8,
];
assert_eq!(key.verify::<Sha256>(b"sample", &signature), Ok(()));
assert_eq!(key.verify::<Sha256>(b"message", &signature), Err(InvalidSignature));

assert_eq!(PublicKey::from_sec1(Curve::P256, &[0x04; 65]), Err(KeyError::NotOnCurve));
```

## API

- `Curve`: `P256` or `P384`, with `Clone`, `Copy`, `Debug`, and the lawful `Eq`, `Ord`, and `Hash`.
- `PublicKey`: a point of its curve that was checked, with `Clone`, `Debug`, and the lawful `Eq`, `Ord`,
  and `Hash`. It orders by the curve, then by the coordinates as numbers, x first.
  - `PublicKey::from_sec1(curve: Curve, bytes: &[u8]) -> Result<PublicKey, KeyError>`: reads the
    uncompressed point of SEC 1, 2.3.4: 0x04, x, and y, 65 bytes for P-256 and 97 for P-384.
  - `curve(&self) -> Curve`: the curve of the key.
  - `verify::<D: Digest>(&self, message: &[u8], signature: &[u8]) -> Result<(), InvalidSignature>`:
    checks a signature by FIPS 186-5, 6.4.2. The signature is the DER encoding of
    `SEQUENCE { r INTEGER, s INTEGER }`, as certificates and TLS have it. Every hash function of
    `rattlebell__sha2` goes with either curve; a digest longer than the order counts with its leftmost
    bytes.
- `KeyError`: `UnsupportedForm` for a first byte other than 0x04 and for no bytes, `WrongLength`,
  `CoordinateNotReduced` for a coordinate at or above the prime of the field, or `NotOnCurve`;
  `InvalidSignature`: a unit struct that names no reason. Both have `Display` and the lawful `Eq`,
  `Ord`, and `Hash`.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state. `specs/Lib.antt` says what they mean by a key, an
error, and a signature. It rests on `specs/Fips186.antt`, a definition of the two curves, the sum of two points, and the
equation of the check written from SP 800-186 and FIPS 186-5:

- Every function is total: none panics and each ends, `verify` for every `Digest`, so a `#[total]` caller can call them.
- `from_sec1` returns `Ok` exactly for the uncompressed encoding of a point of the curve, and the key holds that curve
  and that point. Any other bytes give the one `KeyError` that "API" above names for the first rule they break.
- `curve` returns the curve `from_sec1` took.
- `verify` returns `Ok(())` exactly when the signature is the DER encoding of a pair (r, s), both numbers are at least 1
  and below the order n, and the x of the point `[e/s]G + [r/s]Q` is r modulo n. Q is the point of the key, G the base
  point, and e the number in the leftmost 32 bytes of the digest for P-256 and the leftmost 48 for P-384. The point at
  infinity has no x, so it is refused. Everything else gives `Err(InvalidSignature)`. This holds for every hash function
  of `rattlebell__sha2`, and for another one with the digest that its implementation of `Digest` names.
- `Display` of both errors writes exactly their text for a plain `{}`, and fails only when its writer does. A later
  version may word a text anew.

The proof takes no fact about the curves on trust: it shows that the prime and the order of each are prime, that the
base point has that order, that the points form a group, and that the formula the code adds points with gives their sum.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, who imports it from
`Rattle.rattlebell__ecdsa.specs.Lemmas.Laws`: bytes have one result, both numbers of a signature are in range, and what
the signing of FIPS 186-5, 6.4.1 makes is a signature under the key of the signer.

The contract of `verify` has no premise. It names the digest as
`D-Digest.function.bytes (D-Digest.function.hash message)`, with the `function` that `Digest` of `rattlebell__sha2`
states. For `Sha256` that is `sha256 message` as it stands, and so for the other hash functions of that package. In a
proof that leaves `D` open, `Computes D-Digest.function hash` of `Rattle.rattlebell__sha2.specs` says that it is
`hash message`.

Not proven: that `specs/Fips186.antt` and `specs/Lib.antt` say what the standards say, which a reader has to compare;
that a signature is hard to forge; anything about timing; the text `Display` writes for a hole with options such as
`{:>60}`, and the text `Debug` writes; and that the memory suffices.

## Limits

- A signature (r, s) has a second valid form (r, n - s), where n is the order of the curve, and anyone
  can make one from the other. So do not use the bytes of a signature as a unique name, such as the key
  of a cache or of a list of what was seen.
- Compressed points are not read, nor the hybrid form of X9.62.
- A signature as the raw bytes of r and s, as JOSE and WebCrypto have it, is not read.
- P-521, secp256k1, and every other curve are not there.
- `verify` takes any `Digest`, so do not pass it a broken one, such as `Sha1` of `rattlebell__sha1`.
- `verify` takes any pair of a curve and a hash function. A protocol that fixes the pair, as TLS 1.3
  does, has to choose `D` by the curve of the key itself.
- The whole message is needed at once, and the work grows with its length, so bound a length that comes
  from a peer.
- The keys, the messages, and the signatures are public, so no step hides a value: the code branches on
  them, and its time tells what they are. Rattle proves nothing about timing. The package takes no
  secret and keeps none, so there is none to erase from memory.
- The code was not audited.

## License

Apache License 2.0, see [LICENSE](LICENSE).
