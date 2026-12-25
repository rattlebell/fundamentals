# @rattlebell/hmac

HMAC, the keyed hash of RFC 2104, over each SHA-2 hash function of
[`@rattlebell/sha2`](../sha2): HMAC-SHA-224, HMAC-SHA-256, HMAC-SHA-384, and HMAC-SHA-512. One
generic `Hmac<H>` takes a message in parts or in one call, and `verify` checks a received tag. Any
other hash function that implements the `Digest` of `@rattlebell/sha2` works too, such as `Sha1` of
[`@rattlebell/sha1`](../sha1) for an old protocol. No input aborts, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`. They
hold for HMAC-SHA-224, HMAC-SHA-256, HMAC-SHA-384, and HMAC-SHA-512, with every key and every
message up to the lengths under [Limits](#limits):

- Every function is total: none aborts and each ends, so a `#[total]` caller can call them.
- `finalize` and `mac` return exactly the tag section 2 of RFC 2104 defines for the key and the
  message, which `specs/Rfc2104.antt` writes from the RFC as `hmac`. The message is every part
  taken, joined in order, so it does not matter how it is split, and a clone goes on from the same
  key and message as its original.
- `verify` returns `Ok(())` exactly when the tag is that one, and `Err(TagMismatch)` for every
  other.
- `Display` of `TagMismatch` writes exactly its text for a plain `{}`, and fails only when its
  writer does.

Of another hash function, this holds as far as its implementation of `Digest` promises what it
computes. Of one that promises nothing, nothing is proven.

Not proven: that `specs/Rfc2104.antt` says what the RFC says, which a reader has to compare;
anything about timing; the text `Display` writes for a hole with options such as `{:>60}`, and the
text `Debug` writes; and that the memory suffices.

### For the proofs of a caller

- `Rattle.rattlebell__hmac.specs` holds the words of the contracts. `hmac hash size key message` is
  the tag over the hash function `hash` with blocks of `size` bytes.
  `Took H-Digest hash key message state` says that `state` is keyed with `key` and has taken
  `message`, and `Computes H-Digest hash` that `hash` gives the bytes of each digest of `H`.
- Every contract but that of `update` asks for `Computes`. `computes` of
  `Rattle.rattlebell__hmac.specs.Lemmas.Laws` proves it for the functions of `@rattlebell/sha2`, and
  for any other that promises its digest in their words, `Starts`, `Takes`, and `Answers`. So a
  caller of `Hmac::<Sha256>::mac` learns `result ≡ hmac sha256 64 key data`.
- A function generic over `H: Digest` passes the premise on: it promises its result for every `hash`
  with `Computes H-Digest hash`. `Digest` promises nothing of the clone of a state, so one that
  clones an `Hmac<H>` asks for `core::clone::ExactClone` beside `Digest`.
- `Laws` also holds that a tag is as long as a digest, `length-hmac`, and that zeros behind a key
  change nothing while it fits in a block, `hmac-zeros`.

## Example

```rust
use rattlebell__hmac::{Hmac, TagMismatch};
use rattlebell__sha2::Sha256;

fn check(message: &[u8], tag: &[u8]) -> Result<(), TagMismatch> {
    let mut state = Hmac::<Sha256>::new(b"key");
    state.update(message);
    state.verify(tag)?;
    Ok(())
}

let tag = Hmac::<Sha256>::mac(b"key", b"message");
assert_eq!(check(b"message", &tag), Ok(()));
assert_eq!(check(b"massage", &tag), Err(TagMismatch));
```

## API

- `Hmac<H: Digest>`: a keyed state over a hash function `H`, which implements the `Digest` of
  `rattlebell__sha2`, with `Clone`. It holds state derived from the key, so it has no `Debug`, no
  comparison, and no `Hash`.
  - `Hmac::<H>::new(key: &[u8]) -> Hmac<H>`: keys a state with a key of any length; a key longer
    than the block of `H` is hashed first.
  - `update(&mut self, data: &[u8])`: takes the next part of the message.
  - `finalize(self) -> H::Output`: the tag, `H::OUTPUT_LEN` bytes.
  - `verify(self, tag: &[u8]) -> Result<(), TagMismatch>`: `Ok(())` when `tag` is the tag of the
    message taken.
  - `Hmac::<H>::mac(key: &[u8], data: &[u8]) -> H::Output`: the tag in one call.
- `TagMismatch`: the error of `verify`, a unit struct with `Display` and the lawful `Eq`, `Ord`, and
  `Hash`.

## Limits

- `verify` refuses a tag of another length than `H::OUTPUT_LEN`, so it checks no truncated tag;
  truncate the output of `finalize` and compare it yourself if a protocol asks for that.
- `verify` is written to take the same steps for every tag of the right length: it reads every byte,
  folds the differences into one value, and looks at that value once at the end. No build can
  promise what the compiled code does about timing, so this is no proof against a timing side
  channel.
- No key is refused: the empty key and a key of any length give a tag, as RFC 2104 allows. RFC 2104
  advises a key of at least `H::OUTPUT_LEN` bytes.
- A message has at most 2^61 - 65 bytes for SHA-224 and SHA-256, and 2^125 - 129 for SHA-384 and
  SHA-512: FIPS 180-4 hashes one block more, which holds the key. A key has at most 2^61 - 1 and
  2^125 - 1 bytes. Past that the length field of the hash wraps instead of aborting, and the specs of
  `@rattlebell/sha2` follow the code instead of the standard.
- RFC 2104 needs a hash function whose output is no longer than its block. `Digest` asks that of
  every implementation, and no contract proves it. For a longer digest of a long key, the code and
  `specs/Rfc2104.antt` cut the digest to the block, which no RFC defines.
- The key and the keyed states are not erased from memory when a state ends.

## License

Apache License 2.0, see [LICENSE](LICENSE).
