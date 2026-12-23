# @rattlebell/der

A strict reader of DER, the distinguished encoding rules of X.690, for hostile input. It takes the
one encoding DER allows for each value and refuses every other form of BER. It borrows the input,
allocates nothing, recurses nowhere, and says what is wrong and at which byte. No input aborts, and
no function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

## Example

```rust
use rattlebell__der::{DerError, Limits, Reader, Tag};

/// 1.2.840.10045.4.3.2, ecdsa-with-SHA256, as its encoding.
const ECDSA_WITH_SHA256: &[u8] = &[0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02];

/// Whether the AlgorithmIdentifier `bytes` names ECDSA with SHA-256.
fn is_ecdsa_with_sha256(bytes: &[u8]) -> Result<bool, DerError> {
    let mut input = Reader::new(bytes, Limits::default());
    let mut fields = input.read_sequence()?;
    input.finish()?;
    let algorithm = fields.read_object_identifier()?;
    fields.read_optional(Tag::NULL)?;
    fields.finish()?;
    Ok(algorithm.as_bytes() == ECDSA_WITH_SHA256)
}
```

## API

- `Reader<'a>`: a position in the elements of a borrowed slice, with `Copy`. It moves only when a
  read succeeds.
  - `Reader::new(bytes, limits)`: a reader at the start of the outermost input.
  - `is_empty()`, and `finish()`, an `Err` when bytes are left.
  - `peek_tag() -> Result<Option<Tag>, DerError>`: the next tag, `Ok(None)` at the end, and an `Err`
    for a malformed tag.
  - `read_element() -> Result<Element<'a>, DerError>`: the next element, whatever its tag is.
  - `read_optional(tag) -> Result<Option<Element<'a>>, DerError>`: `Ok(None)` when the next element
    has another tag or the reader is empty.
  - `read_sequence()`, `read_set()`, `read_explicit(number)`: a `Reader` over the contents, one
    level deeper. `read_set` reads a SET OF and checks the order of its elements.
  - `read_boolean() -> bool`, `read_null()`, `read_octet_string() -> &'a [u8]`,
    `read_bit_string() -> BitString<'a>`, `read_object_identifier() -> ObjectIdentifier<'a>`, each in
    a `Result`.
  - `read_unsigned_integer() -> &'a [u8]`: the magnitude, without the zero byte of the sign; zero is
    one byte 0x00. `read_small_integer() -> u64`. Both refuse a negative number.
- `Element<'a> { tag, contents, encoding }`: `encoding` is the whole element with tag and length. To
  get the encoding of a SEQUENCE and its fields, copy the reader and call `read_element` on the copy.
- `Tag { class, is_constructed, number }`: constants such as `Tag::UTC_TIME`, and
  `Tag::context_primitive(number)` and `Tag::context_constructed(number)` for `[number]`.
- `ObjectIdentifier<'a>`: `from_bytes`, `as_bytes`, and `Display` in dotted form, such as `2.999.3`.
  Keep the encodings you look for in a `const` and compare them with `as_bytes()`.
- `BitString<'a>`: `as_bytes()`, `unused_bits()`, and `is_set(index)`, where bit 0 is the most
  significant bit of the first byte.
- `Limits { max_depth }`: how many levels a reader may open below the outermost one, 32 by default.
- `DerError { kind, offset }`: `offset` counts from the start of the outermost input, also when a
  nested reader answers it. `DerErrorKind` names each fault.

Every type has the lawful `Eq`, `Ord`, and `Hash`, and the errors and `Tag` have `Display`.

## Limits

- A read checks one element. What is nested in it is checked when you read it, so read every nested
  reader to its end and call `finish` on each.
- The contents of BOOLEAN, INTEGER, ENUMERATED, BIT STRING, NULL, and OBJECT IDENTIFIER are checked
  by every read. The contents of other types, such as the characters of a string, the digits of a
  time, or a REAL, are handed out as they stand. So are the contents of an IMPLICIT field, whose tag
  does not say the type.
- Rules that need the ASN.1 type stay with you: a field equal to its DEFAULT has to be absent, a named
  BIT STRING ends in a set bit, and the fields of a SET that is no SET OF stand in the order of their
  tags.
- A new `Reader` over the contents of an OCTET STRING counts its offsets and its depth from there.
- A tag number is at most `u32::MAX`, and a length below 2^64.
- An arc of an OBJECT IDENTIFIER over 128 bits is printed as the hexadecimal octets of its
  subidentifier in brackets, such as `1.2.[ff...7f]`.

## License

Apache License 2.0, see [LICENSE](LICENSE).
