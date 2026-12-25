# @rattlebell/url

URI references of RFC 3986: an absolute URI such as `http://a/b?q#f` or a relative reference such as `../g`. `parse`
keeps each part as written and refuses what the RFC does not take, `Url` shows itself as section 5.3 recomposes it, and
`Url::join` resolves a reference by section 5.2. Percent-encoding over named sets, and the pairs of a form-encoded
query, come with it. Bad input is an `Err`, never a panic, and no function does IO.

Every function is total, and every public one states what it returns; `bell check` proves both, as [Proofs](#proofs)
says.

## Example

```rust
use rattlebell__url::{form_decode, parse, Host, ParseError, Part};

let url = parse("foo://example.com:8042/over/there?name=ferret#nose").unwrap();
assert_eq!(url.scheme(), Some("foo"));
assert_eq!(url.host(), Some(&Host::Name(String::from("example.com"))));
assert_eq!(url.port(), Some(8042));
assert_eq!(url.to_string(), "foo://example.com:8042/over/there?name=ferret#nose");

let base = parse("http://a/b/c/d;p?q").unwrap();
assert_eq!(base.join(&parse("../g").unwrap()).to_string(), "http://a/b/g");

assert_eq!(form_decode("name=ferret"), Ok(vec![(String::from("name"), String::from("ferret"))]));
assert_eq!(parse("http://a b/"), Err(ParseError::InvalidByte { part: Part::Host, offset: 8, byte: b' ' }));
```

## API

- `parse(text: &str) -> Result<Url, ParseError>`: an absolute URI or a relative reference; linear in the text.
- `Url`, with `Display` and the lawful `Eq`, `Ord`, and `Hash`; equality compares the parts as written, order goes part
  by part, a host by its kind first and an address by its number:
  - `scheme()`, `user_info()`, `host_str()`, `query()`, `fragment()`: `Option<&str>`, `None` when the part is absent.
  - `has_authority() -> bool`, `host() -> Option<&Host>`, `port() -> Option<u16>`, `path() -> &str`.
  - `join(&self, reference: &Url) -> Url`: the strict resolution of section 5.2, dot segments removed by 5.2.4.
- `Host`: `Ipv4(Ipv4Addr)`, `Ipv6(Ipv6Addr)` (of `std::net`), `Future(String)` for an IPvFuture literal,
  `Name(String)` for a registered name.
- `ParseError`, with `Display` and the lawful traits; each has the offset of its fault, and those about a byte or an
  escape name the `Part`:
  - `InvalidByte { part, offset, byte }`: a byte the part does not take.
  - `InvalidPercentEscape { part, offset }`: a `%` without two hexadecimal digits.
  - `InvalidIpLiteral { offset }`: brackets around no IPv6 address or IPvFuture, or no closing `]`.
  - `PortOutOfRange { offset }`: a port above 65535.
- `percent_encode(bytes: &[u8], set: EncodeSet) -> String` over `EncodeSet::Unreserved`, `PathSegment`, and
  `QueryComponent`; escapes in upper case. `QueryComponent` writes a space as `%20`, `form_encode` is the form
  encoding of HTML with `+`, and `form_decode` reads the pairs of either back.
- `percent_decode(text: &str) -> Result<Vec<u8>, EscapeError>`: escapes of either case; `EscapeError { offset }` is
  the first `%` without two hexadecimal digits.
- `form_decode(text: &str) -> Result<Vec<(String, String)>, FormDecodeError>` and
  `form_encode(pairs: &[(String, String)]) -> String`: `application/x-www-form-urlencoded`, `+` for a space.
- `FormDecodeError`: `InvalidEscape(EscapeError)` and `InvalidUtf8 { offset }`, the start of a name or value that is
  not UTF-8.

## Limits

- No normalisation: case, percent escapes, an empty port, and dot segments stay as written, so `HTTP://a` and `http://a`
  are two different `Url` values. Only `join` changes a path: it removes dot segments from the path of the target and,
  where its text would read as an authority or a scheme, puts `/.` or `./` before it, so it parses back to the same
  `Url`.
- No repair in the manner of browsers: a space, a backslash, a byte that is not ASCII, a `%` without two hexadecimal
  digits, a port that is no number or above 65535, and brackets around no IPv6 address or IPvFuture are an `Err`.
  Internationalised names (IRIs) must be percent-encoded first.
- An IPv6 zone such as `[fe80::1%25en0]` (RFC 6874) is refused, since RFC 3986 has none.
- Digits and dots that are no IPv4 address, such as `256.0.0.1` or `01.2.3.4`, are a registered name, as the RFC reads
  them.
- `Display` writes the user info in full, a password in it included, so do not log a `Url` that may carry one;
  `Debug` shows the user info as `***`. A `ParseError::InvalidByte` of any part may show a byte of a password, since
  a password that holds `@`, `/`, `?`, or `#` unescaped leaves its rest to the host, the port, the path, the query,
  or the fragment, as in `http://user:pa#ss@host`, whose `p` is refused as a byte of the port.
- No host is normalised or decoded, so equality of a `Host` or of `host_str()` must not decide access (an allow list,
  a block list, a guard against requests to inner addresses). A resolver reads alike what this package keeps apart:
  `%6Cocalhost` and `LOCALHOST` against `localhost`, `a.b.` against `a.b`, `127.1` and `0x7f.1` (names here, not
  `Ipv4`) against `127.0.0.1`, and `[::ffff:127.0.0.1]` against `127.0.0.1`.
- `join` does not decode `%2e`, so `%2e%2e/` is no dot segment: decode a joined path before you use it for a file or an
  access rule.
- `form_decode` refuses a bad escape and a name or value that is not UTF-8, where WHATWG keeps the bytes.

## Proofs

`bell check` accepts the package, without an axiom and without an unproven part. What that shows:

- **Every function is total** (`#![total]`): none panics and each ends, so a `#[total]` caller can call them all.
- **Exact results.** The `ensures` of `parse`, of `join` and the other methods of `Url`, and of the functions that
  encode and decode leaves one right result for each input, the error and its offset included. `Display` states its
  exact text for `Url`, `Part`, and each error. The definitions the contracts name stand in `specs/`, each module there
  for the one of its name under `src/`.
- **A `Url` is what its text reads as.** The text of a `Url`, parsed or joined, parses back to that `Url`. The clause
  `reads_back` of `parse`, `join`, and each method hands this to the proofs of a caller.
- **Laws a caller can cite**, in `lemmas/`. These names stay; any other lemma there is a step of a proof and may change:
  - `Percent.decoded_encoded` and `form_decoded_encoded`: decoding gives back the bytes that were encoded, also where
    `form_decode` reads what `QueryComponent` wrote.
  - `Percent.segment_fits` and `component_fits`: a `PathSegment` text fits a path and has no `/`, `?`, or `#`; a
    `QueryComponent` text fits a query and has no `&`, `=`, `+`, or `#`.
  - `Percent.utf8_bytes`: the bytes of a UTF-8 text are bytes, which the laws of `Percent` ask of a `&str`.
  - `Form.decoded_encoded` and `encoded_fits`: `form_decode` gives back the pairs that `form_encode` wrote, and their
    text fits a query.
  - `Url.shows_its_text` and `same_text`: a parsed `Url` shows the text it was read from, and two `Url` values with one
    text are equal.
  - `Valid.parts`: what each part of a `Url` holds.
  - `Graphic.shown_graphic`: the text of a `Url` is graphic ASCII, with no space and no line break.
  - `Resolve.joined_scheme`: `join` takes the scheme of the reference, else that of the base.
  - `DotSegments.no_dots_left`: what section 5.2.4 leaves of a path has no `.` or `..` segment.

What it does not show:

- That the definitions in `specs/` say what the RFC says. They follow its sections, and the tests hold its examples.
- What `Debug` writes, the `***` for the user info included; a test holds that.
- How long a call takes.

## License

Apache License 2.0, see [LICENSE](LICENSE).
