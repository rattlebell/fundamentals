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

Of another hash function, this holds with the digest that its implementation of `Digest` names.

Not proven: that `specs/Rfc2104.antt` says what the RFC says, which a reader has to compare;
anything about timing; the text `Display` writes for a hole with options such as `{:>60}`, and the
text `Debug` writes; and that the memory suffices.

### For the proofs of a caller

- `Rattle.rattlebell__hmac.specs` holds the words of the contracts. `hmac hash size key message` is
  the tag of RFC 2104 over the hash function `hash` with blocks of `size` bytes.
  `hmac_function H-Digest.function H-Digest.BLOCK_LEN key` is HMAC under `key` as one more
  `HashFunction` of `@rattlebell/sha2`: `new` answers its `started` and `mac` its `hash data`.
  `absorbed H-Digest.function state data` is `state` after `update`, and
  `answer H-Digest.function state` the tag that `finalize` answers.
  `hash_bytes H-Digest.function message` is the digest of `message` as its bytes.
- No contract has a premise. Each names one state, one tag, or one answer, for every `H: Digest`.
- `hmac-computes` of `Rattle.rattlebell__hmac.specs.Lemmas.Laws` leads from there to RFC 2104: the
  bytes of a tag are `hmac hash size key message` for every `hash` with `Computes` of
  `@rattlebell/sha2`, which says that `hash` gives the bytes of each digest. `computes` proves that
  for the functions of `@rattlebell/sha2`, and for any other whose `Digest` names a known digest. So
  a caller of `Hmac::<Sha256>::mac` learns `result ≡ hmac sha256 64 key data`.
- `Took (hmac_function H-Digest.function H-Digest.BLOCK_LEN key) message state`, with the `Took` of
  `@rattlebell/sha2`, says that `state` is keyed with `key` and has taken `message`. By
  `hmac-lawful` the lemmas of `Rattle.rattlebell__sha2.specs.Lemmas.Messages` hold of it:
  `took-nothing` after `new`, `took-more` after each `update`, and `answer-is` after `finalize`,
  whose tag is so the one of `mac`.
- `tag-is` of `Laws` gives the bytes that `verify` compares a tag with. `read-is` gives what a
  function generic over `H: Digest` reads of a tag through `as_ref`: `H-Digest.laws.reads` holds
  that `as_ref` reads the bytes of the tag, and `read-is` that those are `hmac hash size key
  message`.
- `Digest` demands that the clone of a state equals it, so a function that clones an `Hmac<H>` needs
  no bound beside `Digest`.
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
