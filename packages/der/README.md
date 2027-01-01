# @rattlebell/der

A strict reader of DER, the distinguished encoding rules of X.690, for hostile input. It takes the
one encoding DER allows for each value and refuses every other form of BER. It borrows the input,
allocates nothing, recurses nowhere, and says what is wrong and at which byte. No input aborts, and
no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`, the
rules of X.690 written as definitions:

- Every function but `read_optional_field` is total: none panics and each ends, so a `#[total]` caller can
  call them. `read_optional_field` runs code of its caller. It ends and does not panic if the same holds
  of `read`, of the `From` of `E`, of the drop of `read` where it is not called, and of the drop of the
  value `read` answers where it leaves bytes in the field. What a call of it from `#[total]` code asks of
  a project stands under ["The verified build"](../../CONTRIBUTING.md#the-verified-build) in
  CONTRIBUTING.md.
- Every read answers exactly the value or the error its definition gives, with the offset of the error,
  and moves to exactly the position the definition gives. On an error the position stays.
- `Display` of the errors, of `Tag`, and of `ObjectIdentifier` writes exactly the text of its definition
  for a plain `{}`, and fails only when its writer does.

From the same definitions, `lemmas/Laws.antt` proves what a caller relies on. The proofs of another
package import it from `Rattle.rattlebell__der.specs.Lemmas.Laws`:

- An element and what is left after it make up the bytes that were left before it.
- Every slice handed out lies in the outermost input, and every offset is an index of that input or its
  end.
- The bytes of an element are the one encoding DER has for its tag and contents, and that encoding is
  read back as the element, whatever follows it.
- The order `read_set` checks is the order of X.690, 11.6.

Not proven: that the definitions say what X.690 says, which a reader has to compare; that no function
allocates; the text `Display` writes for a hole with options such as `{:>60}`; and the text `Debug`
writes.

## Example

```rust
use rattlebell__der::{DerError, Limits, Reader};

/// 1.2.840.10045.4.3.2, ecdsa-with-SHA256, as its encoding.
const ECDSA_WITH_SHA256: &[u8] = &[0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02];

/// Whether the AlgorithmIdentifier `bytes` names ECDSA with SHA-256, which takes no parameters.
fn is_ecdsa_with_sha256(bytes: &[u8]) -> Result<bool, DerError> {
    let mut input = Reader::new(bytes, Limits::default());
    let mut fields = input.read_sequence()?;
    input.finish()?;
    if fields.read_object_identifier()?.as_bytes() != ECDSA_WITH_SHA256 {
        return Ok(false);
    }
    fields.finish()?;
    Ok(true)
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
  - `read_constructed(tag) -> Result<Reader<'a>, DerError>`: a `Reader` over the contents of the next
    element, one level deeper. It checks no order of the elements, and a primitive `tag` answers
    `UnexpectedTag` whatever tag the element has. `read_constructed(Tag::SET)` opens a SET of fields
    with different types, which you read field by field in the order of their tags.
  - `read_sequence()`, and `read_context_constructed(number)` for `[number]`: the same for their tag.
    An EXPLICIT field holds one element, so read it and call `finish`.
  - `read_set()`: the same for a SET OF, whose elements it checks to be in ascending order.
  - `read_optional_field(number, read) -> Result<Option<T>, E>`: what `read` makes of a `Reader` over
    the contents of the field `[number]` in constructed form, or `Ok(None)` when the next element has
    another tag or the reader is empty. It calls `finish` on the field itself. `read` is a method such
    as `Reader::read_small_integer` or a closure, and `E` any error with `From<DerError>`.
  - `read_octet_string_as_reader() -> Result<Reader<'a>, DerError>`: a `Reader` over the DER in the
    contents of an OCTET STRING, one level deeper, such as the value of an extension of a certificate.
  - `read_boolean() -> bool`, `read_null()`, `read_octet_string() -> &'a [u8]`,
    `read_bit_string() -> BitString<'a>`, `read_object_identifier() -> ObjectIdentifier<'a>`, each in
    a `Result`.
  - `read_unsigned_integer() -> &'a [u8]`: the magnitude, without the zero byte of the sign; zero is
    one byte 0x00. `read_small_integer() -> u64`. Both refuse a negative number.
  - A read that asks for one type answers `UnexpectedTag` for another tag, even when the contents of
    that element are bad.
- `read_integer_pair(bytes) -> Result<(&[u8], &[u8]), DerError>`: the magnitudes of the two numbers of a
  SEQUENCE of two INTEGERs that are not negative, which is the whole of `bytes`, such as an ECDSA
  signature or an RSA public key.
- `Element<'a> { tag, contents, encoding }`: `encoding` is the whole element with tag and length. To
  get the encoding of a SEQUENCE and its fields, copy the reader and call `read_element` on the copy.
- `Tag { class, is_constructed, number }`: constants such as `Tag::UTC_TIME`, and
  `Tag::context_primitive(number)` and `Tag::context_constructed(number)` for `[number]`.
- `ObjectIdentifier<'a>`: `from_bytes`, `as_bytes`, and `Display` in dotted form, such as `2.999.3`.
  Keep the encodings you look for in a `const` and compare them with `as_bytes()`.
- `BitString<'a>`: `as_bytes()`, `unused_bits()`, and `is_set(index)`, where bit 0 is the most
  significant bit of the first byte.
- `Limits`: `Limits::default()` (32 levels below the outermost reader), `with_max_depth(depth)`, and
  `max_depth()`.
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
  BIT STRING ends in a set bit, the fields of a SET that is no SET OF stand in the order of their tags,
  and the elements of an IMPLICIT SET OF ascend.
- A new `Reader` over the contents of an OCTET STRING counts its offsets and its depth from there. Open
  the DER in one with `read_octet_string_as_reader`, which keeps both.
- A tag number is at most `u32::MAX`, and a length below 2^64.
- A subidentifier of an OBJECT IDENTIFIER over 128 bits is printed as its hexadecimal octets in
  brackets, such as `1.2.[ff...7f]`. A subidentifier is one arc, but the first one is the second arc
  plus 80 when the first arc is 2.

## License

Apache License 2.0, see [LICENSE](LICENSE).
