# @rattlebell/blake2

BLAKE2b, the hash function of [RFC 7693](https://www.rfc-editor.org/rfc/rfc7693) for 64-bit machines, with an output
of 1 to 64 bytes: BLAKE2b-256, BLAKE2b-512, and every length between. It hashes plainly, or under a key as a MAC,
with no HMAC around it, and `verify` checks a received tag. A message goes in in parts of any length. No input aborts,
and no function does IO.

The code is not audited.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/Rfc7693.antt`, a definition
of BLAKE2b written from the RFC:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `finalize` returns exactly the output RFC 7693 defines for the key, the output length, and every part taken, joined in
  order. So it does not matter how a message is split.
- `verify` returns `Ok(())` exactly when the tag is that output.
- `keyed` and `OutputLength::new` refuse exactly the lengths outside of 1 to 64 bytes, with the length in the error.
- An output is as long as its `OutputLength` says, 1 to 64 bytes.
- `Display` of the three errors writes exactly their text for a plain `{}`, and fails only when its writer does.

In a contract, a `Blake2b` is the function from the rest of the message to the output. `lemmas/Length.antt` holds the
length of an output for the proofs of a caller, who imports it from `Rattle.rattlebell__blake2.specs.Lemmas.Length`.

Not proven: that the specs say what the RFC says, which a reader has to compare; anything about timing; the text
`Display` writes for a hole with options such as `{:>60}`, and the text `Debug` writes; and that the memory suffices.

## Example

```rust
use rattlebell__blake2::{Blake2b, KeyLengthError, OutputLength, TagMismatch};

fn mac(message: &[u8]) -> Result<Blake2b, KeyLengthError> {
    let mut state = Blake2b::keyed(b"a key of 1 to 64 bytes", OutputLength::BYTES_32)?;
    state.update(message);
    Ok(state)
}

fn example() -> Result<(), KeyLengthError> {
    let mut state = Blake2b::new(OutputLength::BYTES_64);
    state.update(b"a");
    state.update(b"bc");
    let digest: Vec<u8> = state.finalize();
    assert_eq!(digest[..4], [0xba, 0x80, 0xa5, 0x3f]);

    let tag: Vec<u8> = mac(b"message")?.finalize();
    assert_eq!(mac(b"message")?.verify(&tag), Ok(()));
    assert_eq!(mac(b"massage")?.verify(&tag), Err(TagMismatch));
    Ok(())
}
```

Check a received tag with `verify`, never by comparing the output of `finalize` with `==`.

## API

- `Blake2b`: a hash in progress, with `Clone`. A keyed state is derived from its key, and a plain one may have taken a
  secret, so it has no `Debug`, no comparison, and no `Hash`.
  - `Blake2b::new(output_length: OutputLength) -> Blake2b`: a plain hash.
  - `Blake2b::keyed(key: &[u8], output_length: OutputLength) -> Result<Blake2b, KeyLengthError>`: a MAC under a key of
    1 to 64 bytes.
  - `update(&mut self, data: &[u8])`: takes the next part of the message.
  - `finalize(self) -> Vec<u8>`: the output for every part taken, in order.
  - `verify(self, tag: &[u8]) -> Result<(), TagMismatch>`: `Ok(())` when `tag` is the output for the message taken.
- `OutputLength`: the length of an output, 1 to 64 bytes. The length goes into the hash, so a short output is no prefix
  of a longer one.
  - `OutputLength::BYTES_32` and `OutputLength::BYTES_64`: BLAKE2b-256 and BLAKE2b-512.
  - `OutputLength::new(bytes: usize) -> Result<OutputLength, OutputLengthError>`: any other length.
  - `bytes(self) -> usize`: the length in bytes.
- `OutputLengthError { length }` and `KeyLengthError { length }`: a length of 0 or above 64 bytes.
- `TagMismatch`: the error of `verify`, a unit struct.

`OutputLength` and the three errors have `Debug` and the lawful `Eq`, `Ord`, and `Hash`; the errors have `Display`.

## Limits

- An empty key is refused. RFC 7693 defines the hash under it as the plain hash, which authenticates nothing.
- `verify` refuses a tag of another length than the output, so it checks no truncated tag.
- No branch and no index of the code depends on a byte of the key or the message, and `verify` reads every byte of a tag
  of the right length and decides once at the end. Rattle proves nothing about timing, and no build can promise what
  the compiled code does, so this is no proof against a timing side channel.
- The key and the states are not erased from memory when a state ends.
- RFC 7693 takes messages shorter than 2^128 bytes. The counter wraps past that instead of aborting.
- Left out: BLAKE2s, the tree mode, and the salt and the personalization of the parameter block, which the RFC leaves
  out too. `Blake2b` does not implement the trait `Digest` of [`@rattlebell/sha2`](../sha2), whose output has one length
  per type; as a MAC it needs no HMAC.
- A password needs a slow hash, not this one: take [Argon2](https://www.rfc-editor.org/rfc/rfc9106).

## License

Apache License 2.0, see [LICENSE](LICENSE).
