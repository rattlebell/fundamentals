# @rattlebell/hmac

HMAC, the keyed hash of RFC 2104, over each SHA-2 hash function of
[`@rattlebell/sha2`](../sha2): HMAC-SHA-224, HMAC-SHA-256, HMAC-SHA-384, and HMAC-SHA-512. One
generic `Hmac<H>` takes a message in parts or in one call, and `verify` checks a received tag. Any
other hash function that implements the `Digest` of `@rattlebell/sha2` works too, such as `Sha1` of
[`@rattlebell/sha1`](../sha1) for an old protocol. No input aborts, and no function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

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
- RFC 2104 needs a hash function whose output is no longer than its block, which every implementation
  of `Digest` promises.
- The key and the keyed states are not erased from memory when a state ends.

## License

Apache License 2.0, see [LICENSE](LICENSE).
