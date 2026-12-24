# @rattlebell/base64

Base64 and base64url text of bytes and back: RFC 4648, sections 4 and 5. A `Config` names the alphabet and whether
padding is written and demanded; `STANDARD` and `URL_SAFE_NO_PAD` are the two common ones. Decoding is strict and
canonical, so every text it takes is the one text `encode` writes for its bytes. Bad input is an `Err`, never a
panic, and no function does IO.

Its functions are total: `bell check` proves that none panics and that each ends, so a `#[total]` caller can call them.
"What is proven" below says what else their contracts state.

## Example

```rust
use rattlebell__base64::{decode, encode, DecodeError, URL_SAFE_NO_PAD};

assert_eq!(encode(b"foobar"), "Zm9vYmFy");
assert_eq!(decode("Zm8="), Ok(b"fo".to_vec()));
assert_eq!(URL_SAFE_NO_PAD.encode(&[0xfb, 0xff]), "-_8");
assert_eq!(decode("Zh=="), Err(DecodeError::NonZeroTrailingBits { index: 1, byte: b'h' }));
```

## API

- `encode(bytes: &[u8]) -> String` and `decode(text: &str) -> Result<Vec<u8>, DecodeError>`: base64 in `STANDARD`.
- `Config { alphabet: Alphabet, padded: bool }`, with the lawful `Eq`, `Ord`, and `Hash`:
  - `Config::encode(&self, bytes: &[u8]) -> String`: four symbols per three bytes, padded with `=` when `padded`.
  - `Config::decode(&self, text: &str) -> Result<Vec<u8>, DecodeError>`: the bytes of the one text `encode` writes.
- `STANDARD`: the standard alphabet with padding. `URL_SAFE_NO_PAD`: the URL-safe alphabet without padding.
- `Alphabet`, with the lawful `Eq`, `Ord`, and `Hash`: `Standard` (`+`, `/`) or `UrlSafe` (`-`, `_`).
- `DecodeError`, with `Display` and the lawful `Eq`, `Ord`, and `Hash`; the first check that fails is reported:
  - `InvalidByte { index, byte }`: a byte neither in the alphabet nor `=`.
  - `MisplacedPadding { index }`: a symbol follows the `=` at `index`.
  - `InvalidLength { symbols }`: the symbols leave one over a multiple of four, which no encoding writes.
  - `UnexpectedPadding { index }`: padding in a config without it.
  - `MissingPadding { expected }`: no padding in a config that demands it.
  - `WrongPaddingCount { index, count, expected }`: padding of another count than the last group needs.
  - `NonZeroTrailingBits { index, byte }`: the last symbol sets bits past the last byte, as `"Zh=="` does.

## What is proven

For both alphabets, with and without padding, and for all inputs:

- `decode` gives back the bytes of every text `encode` wrote for them: `decode(&encode(bytes)) == Ok(bytes)`.
- `encode` writes the text RFC 4648 defines, byte for byte, and its length is known from the count of bytes.
- `decode` takes a text only when it is the one `encode` writes for the bytes it returns.
- Any other text gives the one `DecodeError` that "API" above names for it, with the index, the byte, and the counts it
  holds. The contract leaves no second answer for any text.
- `Display` of `DecodeError` writes exactly the text `shown` gives for the error for a plain `{}`, and fails only when
  its writer does. A later version may word a text anew.

The contracts stand beside the functions in `src/`, in the words of `specs/Lib.antt`. `lemmas/Laws.antt` holds what
follows for the proofs of a caller, such as that two lists of bytes never have the same text. Import it from
`Rattle.rattlebell__base64.specs.Lemmas.Laws`.

Not proven: the text `Display` writes for a hole with options such as `{:>60}`, the text `Debug` writes, and that the
memory suffices.

## Limits

- No whitespace or line break is skipped, so MIME text with line breaks every 76 symbols is refused.
- No other alphabet and no lenient mode: a text that is not canonical in its config is an `Err`.
- The work is linear in the length of the text. `decode` reserves three bytes per four bytes of the text and two more
  for a last group without padding; `encode` reserves four symbols per three bytes and four more for the last group.

## License

Apache License 2.0, see [LICENSE](LICENSE).
