# @rattlebell/sha1

The hash function SHA-1 of FIPS 180-4, one call or streaming, for old protocols alone. `Sha1` implements the trait
`Digest` of [`@rattlebell/sha2`](../sha2), so whatever takes a SHA-2 function takes it too, such as `Hmac<Sha1>` of
[`@rattlebell/hmac`](../hmac). No input aborts, and no function does IO.

**SHA-1 is broken for signatures.** Two messages with one digest can be made on purpose, since 2017 for a PDF and since
2020 with a prefix chosen for each. So never let a SHA-1 digest stand for a message in a signature, a certificate, or a
check against an attacker. This package is there for protocols that name SHA-1 and cannot change, such as the handshake
of WebSocket (RFC 6455), where the digest guards nothing. A new design takes `Sha256` of `@rattlebell/sha2`. No hash
function here is for passwords.

The code is written for clarity first. It makes no claim about timing side channels.

## What is proven

`bell check` proves these claims, which the contracts state in the words of `specs/`, with SHA-1 written from the
standard in `specs/Fips180.antt`:

- Every function is total: none aborts and each ends, so a `#[total]` caller can call them.
- `Sha1` answers exactly the digest of FIPS 180-4, which the specs call `sha1`. That holds for one call and for a
  message in parts, however it is split, and a clone goes on from the same message as its original.

Not proven: that the specs say what the standard says, which a reader has to compare, and anything about time. Past the
length under [Limits](#limits), the specs follow the code instead of the standard.

### For the proofs of a caller

- `Rattle.rattlebell__sha1.specs` holds the digest `sha1` and `sha1_function`, the ghost member `function` of `Sha1`.
  `Took sha1_function message state` of [`@rattlebell/sha2`](../sha2) says that a state took a message.
- `length-sha1` of `Rattle.rattlebell__sha1.specs.Lemmas.Laws` says that a digest is 20 bytes long. A proof also sees
  the values of `Sha1::OUTPUT_LEN` and `Sha1::BLOCK_LEN`, 20 and 64.
- A function generic over `Digest` promises what the README of [`@rattlebell/sha2`](../sha2) says. Called with `Sha1`,
  its `hash message` is `sha1 message`.

## Example

```rust
use rattlebell__sha1::{Digest, Sha1};

let digest = Sha1::digest(b"abc");
assert_eq!(digest.len(), 20);
assert_eq!(digest[0], 0xa9);

let mut state = Sha1::new();
state.update(b"a");
state.update(b"bc");
assert_eq!(state.finalize(), digest);
```

## API

- `Sha1`: a hash in progress, with `Clone` and the lawful `Eq`, `Ord`, and `Hash`. The digest is `[u8; 20]`, and a block
  is 64 bytes. It derives no `Debug`, which would print the buffered message bytes into whatever logs it. The comparison
  of two states is not constant-time, so do not compare a state that took a secret.
- `Digest`: the trait of `rattlebell__sha2`, exported here too, so a user of `Sha1` alone needs no second dependency.
  The README of [`@rattlebell/sha2`](../sha2) lists its items.

## Limits

FIPS 180-4 takes messages shorter than 2^64 bits, which is every message up to 2^61 - 1 bytes. Past that the length
wraps instead of aborting, and the digest is not one the standard defines. Nothing refuses input: every byte string
within that length is a message.

## License

Apache License 2.0, see [LICENSE](LICENSE).
