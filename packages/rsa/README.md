# @rattlebell/rsa

The check of RSA signatures of RFC 8017, PKCS#1 v1.5 and PSS, over the SHA-2 hash functions of
[`@rattlebell/sha2`](../sha2). It has no signing, no encryption, and no key generation. No input
aborts, and no function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

## Example

```rust
use rattlebell__rsa::{InvalidSignature, KeyError, PublicKey, SizeLimits};
use rattlebell__sha2::Sha256;

/// Reads a key of 2048 to 8192 bits from its two numbers, big-endian.
fn read_key(modulus: &[u8], exponent: &[u8]) -> Result<PublicKey, KeyError> {
    PublicKey::new(modulus, exponent, SizeLimits::default())
}

/// Checks a signature by RSASSA-PSS with SHA-256 and a salt as long as the digest.
fn check(key: &PublicKey, message: &[u8], signature: &[u8]) -> Result<(), InvalidSignature> {
    key.verify_pss::<Sha256>(message, signature, 32)
}

assert_eq!(read_key(&[0x0f], &[1, 0, 1]), Err(KeyError::ModulusSize));

let modulus = [0xff; 256];
let key = read_key(&modulus, &[1, 0, 1]).unwrap();
assert_eq!(check(&key, b"message", &[0; 256]), Err(InvalidSignature));
```

## API

- `PublicKey`: a modulus and an exponent that were checked, with `Clone`, `Debug`, and the lawful
  `Eq`, `Ord`, and `Hash`. It orders by the modulus as a number, then by the exponent.
  - `PublicKey::new(modulus: &[u8], exponent: &[u8], limits: SizeLimits) -> Result<PublicKey, KeyError>`:
    both numbers are big-endian with any count of leading zeros. The modulus is odd and within
    `limits`; the exponent is odd, at least 3, and has at most 64 bits.
  - `is_within(&self, limits: SizeLimits) -> bool`: whether the modulus is within other limits.
  - `verify_pkcs1_v15::<D: Pkcs1Digest>(&self, message, signature) -> Result<(), InvalidSignature>`:
    checks a signature by RSASSA-PKCS1-v1_5.
  - `verify_pss::<D: Digest>(&self, message, signature, salt_length: usize) -> Result<(), InvalidSignature>`:
    checks a signature by RSASSA-PSS with MGF1 over the same `D` and a salt of exactly `salt_length`
    bytes.
- `SizeLimits`: the counts of bits a modulus may have, with `Clone`, `Copy`, `Debug`, and the lawful
  `Eq`, `Ord`, and `Hash`. `SizeLimits::default()` is 2048 to 8192 bits.
  - `SizeLimits::new(min_bits: usize, max_bits: usize) -> Result<SizeLimits, SizeLimitsError>`: both
    included, and neither outside 1024 to 8192 bits.
  - `SizeLimits::widest() -> SizeLimits`: 1024 to 8192 bits, to read a key before it is known which
    sizes to admit.
- `Pkcs1Digest`: a `Digest` of `rattlebell__sha2` that a PKCS#1 v1.5 signature can name, which
  `Sha256`, `Sha384`, and `Sha512` are.
- `KeyError`: `ModulusSize`, `EvenModulus`, `ExponentTooSmall`, `ExponentTooLarge`, or `EvenExponent`;
  `SizeLimitsError`: `MinimumAboveMaximum` or `OutOfRange`; `InvalidSignature`: a unit struct that
  names no reason. Each has `Display` and the lawful `Eq`, `Ord`, and `Hash`.

## Limits

- PKCS#1 v1.5 is for certificates and old protocols. Use PSS for a new one.
- SHA-1 and MD5 are broken for signatures. `Pkcs1Digest` has no implementation for them, but
  `verify_pss` takes any `Digest`, so do not pass it a broken one, such as `Sha1` of `rattlebell__sha1`.
- A signature has exactly the length of the modulus in bytes and is a number below it.
- `verify_pkcs1_v15` takes the one encoding RFC 8017 prescribes, so it refuses a DigestInfo without its
  NULL, which the RFC lets a verifier accept.
- `verify_pss` takes no other hash function for MGF1 than that of the message, and it does not find out
  the length of the salt by itself.
- The keys, the messages, and the signatures are public, so the code branches on them, and its time
  tells what they are. Rattle proves nothing about timing. The package takes no secret and keeps none,
  so there is none to erase from memory.
- `PublicKey::new` cannot tell whether a modulus is the product of two primes, or whether anyone knows
  its factors.
- A modulus below 2048 bits is too weak for a new key; admit one only for old data.
- The code was not audited.

## License

Apache License 2.0, see [LICENSE](LICENSE).
