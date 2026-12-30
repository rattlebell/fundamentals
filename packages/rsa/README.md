# @rattlebell/rsa

The check of RSA signatures of RFC 8017, PKCS#1 v1.5 and PSS, over the SHA-2 hash functions of
[`@rattlebell/sha2`](../sha2). It has no signing, no encryption, and no key generation. No input
aborts, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none aborts and each ends, so a `#[total]` caller can call them.
- `SizeLimits::new` and `PublicKey::new` accept exactly the values the [API](#api) names, and answer
  the first rule a refused one breaks. The two numbers a key was made from fix it, so the same numbers
  make equal keys. `is_within` answers whether the modulus is within the limits.
- `verify_pkcs1_v15` returns `Ok(())` exactly when the signature is as long as the modulus, is a number
  below it, and opens to the encoding EMSA-PKCS1-v1_5 of the message, and `Err(InvalidSignature)` for
  every other. This holds for `Sha256`, `Sha384`, and `Sha512`, with the DER encoding of the DigestInfo
  that names each.
- `verify_pss` returns `Ok(())` exactly when the signature is as long as the modulus, is a number below
  it, and opens to an encoding EMSA-PSS of the message with some salt of `salt_length` bytes, and
  `Err(InvalidSignature)` for every other. This holds for `Sha224`, `Sha256`, `Sha384`, and `Sha512`.
- A signature opens to its power modulo the modulus, RSAVP1 of RFC 8017, on the numbers themselves.
- `Display` of each error writes exactly its text for a plain `{}`, and fails only when its writer does.

Of another hash function, the two checks hold with the digest that its implementation of `Digest` names.
`Digest` asks for digests of `OUTPUT_LEN` bytes, and no contract proves it. For one that breaks this, the
words of `specs/` say what `verify_pss` answers, which no RFC defines.

Not proven: that `specs/` says what the RFC says, which a reader has to compare; anything about how hard
it is to forge a signature; anything about timing; the text `Display` writes for a hole with options
such as `{:>60}`, and the text `Debug` writes; and that the memory suffices.

### For the proofs of a caller

- `Rattle.rattlebell__rsa.specs` holds the words of the contracts.
  `SignsPkcs1V15 hash key message signature prefix` and
  `SignsPss hash key message signature digest_size salt_size` say that `signature` is one of `message`
  under `key`, over the hash function `hash`, and `pkcs1_v15` and `pss` are the encodings.
- No contract has a premise, and each gives one result. Those of the two checks hold for every `D`, over
  the hash function `hash_bytes D-Digest.function`, which gives the bytes of each digest of `D`. For
  `Sha256` that is `sha256` of `@rattlebell/sha2` by definition, and so for its siblings. A function
  generic over `D: Digest` names its hash function the same way, and `computes` of
  `Rattle.rattlebell__sha2.specs.Lemmas.Messages` leads from there to any `hash` that gives the bytes of
  a known digest.
- `PublicKey::new` answers `key_from n e`, the key of the numbers `n` and `e`. `modulus_of` of it is `n`
  by `modulus-key_from` of `Rattle.rattlebell__rsa.specs.Lemmas.Laws`, and `exponent_of` of it is `e` by
  definition.
- `pss` masks with `pss_mask`, which is the `mgf1` of the RFC by `pss_mask-is-mgf1` of `Laws` where
  digests have `digest_size` bytes, and at least one. `length-sha256` and its siblings in
  `Rattle.rattlebell__sha2.specs.Lemmas.Digests` prove that length.
- `sha256-digest_info`, `sha384-digest_info`, and `sha512-digest_info` of `Laws` say that
  `DIGEST_INFO_PREFIX` before a digest is the DER encoding of its DigestInfo, and `length-pkcs1_v15`
  that an encoding has the length asked for.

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
- A message has at most 2^61 - 1 bytes for SHA-224 and SHA-256, and 2^125 - 1 for SHA-384 and SHA-512,
  as FIPS 180-4 asks. Past that the length field of the hash wraps instead of aborting, and the specs of
  `@rattlebell/sha2` follow the code instead of the standard.
- `PublicKey::new` cannot tell whether a modulus is the product of two primes, or whether anyone knows
  its factors.
- A modulus below 2048 bits is too weak for a new key; admit one only for old data.
- The code was not audited.

## License

Apache License 2.0, see [LICENSE](LICENSE).
