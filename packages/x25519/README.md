# @rattlebell/x25519

X25519, the key agreement over Curve25519 of RFC 7748, sections 5 and 6.1. Two sides send each other a
public key of 32 bytes and reach the same secret. A public key that would make the secret all zeros is
an error. No input aborts, and no function does IO.

Its functions are total: `bell check` proves that none panics and that each ends, so a `#[total]` caller
can call them. It proves their results too, over the function `x25519` of `specs/Lib.antt`, which writes
out the pseudocode of RFC 7748, section 5:

- `public_key` gives `x25519` of the private key and the base point 9.
- `agree` gives `x25519` of the private key and the bytes of the peer, and `LowOrderPoint` exactly when
  that value is all zeros.
- `from_bytes` and `as_bytes` keep every byte, and `LowOrderPoint` shows its text.

`lemmas/Laws.antt` holds what a proof about an exchange can build on, for any two private keys: both
sides reach the same secret, neither public key is all zeros, and `agree` refuses neither. Nothing is
proven about how hard a secret is to guess, nor about timing, as the limits below say.

## Example

```rust
use rattlebell__x25519::{LowOrderPoint, PrivateKey, PublicKey};

/// What to send to the peer, and the secret shared with the peer that sent `peer`. `random` is fresh
/// for each exchange.
fn exchange(random: [u8; 32], peer: [u8; 32]) -> Result<([u8; 32], [u8; 32]), LowOrderPoint> {
    let private_key = PrivateKey::from_bytes(random);
    let secret = private_key.agree(&PublicKey::from_bytes(peer))?;
    Ok((*private_key.public_key().as_bytes(), *secret.as_bytes()))
}

let ours = PrivateKey::from_bytes([1; 32]);
let theirs = PrivateKey::from_bytes([2; 32]);
let (sent, secret) = exchange([1; 32], *theirs.public_key().as_bytes()).unwrap();
assert_eq!(sent, *ours.public_key().as_bytes());
assert_eq!(theirs.agree(&PublicKey::from_bytes(sent)).ok().map(|secret| *secret.as_bytes()), Some(secret));

assert_eq!(exchange([1; 32], [0; 32]).err(), Some(LowOrderPoint));
```

## API

- `PrivateKey`: with `Clone`. It is a secret, so it has no `Debug`, no comparison, and no `Hash`.
  - `from_bytes([u8; 32]) -> PrivateKey`: takes every value; X25519 fixes five bits itself.
  - `public_key(&self) -> PublicKey`: what to send to the peer.
  - `agree(&self, peer: &PublicKey) -> Result<SharedSecret, LowOrderPoint>`: the shared secret.
- `PublicKey`: 32 bytes, with `Copy`, `Debug`, and the lawful `Eq`, `Ord`, and `Hash` over the bytes.
  - `from_bytes([u8; 32]) -> PublicKey` and `as_bytes(&self) -> &[u8; 32]`.
- `SharedSecret`: with `Clone`, and like `PrivateKey` with nothing that shows or compares it.
  - `as_bytes(&self) -> &[u8; 32]`.
- `LowOrderPoint`: the error of `agree`, a unit struct with `Display` and the lawful `Eq`, `Ord`, and
  `Hash`.

## Limits

- The caller brings the random bytes of a private key from a source fit for keys, since the package
  does no IO.
- A shared secret is no key. Derive the keys from it with a function such as HKDF, together with both
  public keys, as RFC 7748 advises.
- An exchange alone does not tell who the peer is. A protocol has to check that, as TLS does with a
  certificate.
- The top bit of a public key is ignored, as RFC 7748 says, so every point has at least two encodings,
  which are different `PublicKey` values with the same shared secret. A number at or above the prime is
  taken modulo it, which gives the points below 19 two more. Do not use a public key as a unique name.
- The ladder is written to take the same steps for every private key: no branch and no index depends
  on it. Rattle proves nothing about timing, and no build can promise what the compiled code does
  about it, so this is no proof against a timing side channel. The code was not audited.
- Keys and secrets are not erased from memory when they end.
- It has no X448 and no signatures.

## License

Apache License 2.0, see [LICENSE](LICENSE).
