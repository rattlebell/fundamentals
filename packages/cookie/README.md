# @rattlebell/cookie

HTTP cookies on the side of a server: RFC 6265 and its successor, draft-ietf-httpbis-rfc6265bis-22. `Cookies` reads the
`Cookie` header, `SetCookie` writes `Set-Cookie` and refuses what a browser would silently ignore, `Jar` collects the
changes of one response, and `Signer` makes values a client cannot change unseen. Bad input is an `Err`, never a panic.
No function does IO: the caller brings the received header, the time, and the random bytes of a key.

Every function is total, and every public one states what it returns; `bell check` proves both, as
[What is proven](#what-is-proven) says.

## Example

```rust
use rattlebell__cookie::{Attributes, Cookies, Jar, SameSite, SetCookie, SetCookieError, Signer};

let signer = Signer::new(b"0123456789abcdef0123456789abcdef").unwrap();
let signed = signer.sign("__Host-user", b"42");

let attributes = Attributes {
    path: Some(String::from("/")),
    max_age: Some(3600),
    secure: true,
    http_only: true,
    same_site: Some(SameSite::Lax),
    ..Attributes::default()
};
let mut jar = Jar::new();
jar.set(SetCookie::new("__Host-user", &signed, &attributes).unwrap());
jar.set(SetCookie::removal("lang", &Attributes::default()).unwrap());
assert_eq!(jar.changes()[1].to_string(), "lang=; Expires=Thu, 01 Jan 1970 00:00:00 GMT");

let header = format!("lang=en-US; __Host-user={}", signed);
let cookies = Cookies::new(header.as_bytes());
assert_eq!(cookies.get("lang"), Some("en-US"));
let user = signer.verify("__Host-user", cookies.get("__Host-user").unwrap()).unwrap();
assert_eq!(user.value(), b"42");

let insecure = SetCookie::new("__Host-user", "42", &Attributes::default());
assert_eq!(insecure, Err(SetCookieError::SecureRequired));
```

## API

- `Cookies::new(header: &[u8]) -> Cookies`: the value of the `Cookie` header, borrowed. Join the headers of one HTTP/2
  request with `; ` first.
  - `get(&self, name: &str) -> Option<&str>`: the value of the first pair taken with exactly this name.
  - `pairs(&self) -> Pairs`: the iterator over every pair, each a `Result<Pair, PairError>`, so one bad pair takes no
    other away. `Pair` has `name()` and `value()`.
- `PairError { kind, offset }`, the offset in bytes of the header. `PairErrorKind`: `MissingName`, `ControlCharacter`,
  `InvalidUtf8`.
- `SetCookie`, with `Display` as the value of a `Set-Cookie` header:
  - `SetCookie::new(name: &str, value: &str, attributes: &Attributes) -> Result<SetCookie, SetCookieError>`.
  - `SetCookie::removal(name: &str, attributes: &Attributes) -> Result<SetCookie, SetCookieError>` deletes the cookie of
    that name, path, domain, and partition, so give the attributes it was set with.
  - `name()` and `value()`.
- `Attributes`, public fields and a `Default` that writes none: `path`, `domain`, `max_age` in seconds, `expires` (a
  `DateTime` of `rattlebell__datetime`), `secure`, `http_only`, `same_site` (`SameSite::Strict`, `Lax`, or `None`), and
  `partitioned`.
- `SetCookieError`, the first fault in this order: `EmptyName`, `InvalidName { index }`, `InvalidValue { index }`,
  `TooLong { length }` (name and value above 4096 bytes), `InvalidDomain { index }`, `InvalidPath { index }`,
  `PathTooLong { length }` (above 1024 bytes), `ZeroMaxAge`, `ExpiresTooEarly` (before 1601), `SecureRequired` (for
  `__Secure-`, `__Host-`, `SameSite::None`, and `partitioned`), `HostPrefixPath`, `HostPrefixDomain`.
- `Jar`: `new()`, `set(&mut self, cookie: SetCookie)`, and `changes(&self) -> &[SetCookie]`, each a header of its own. A
  second change of one name takes the place of the first.
- `Signer::new(key: &[u8]) -> Result<Signer, KeyTooShort>`: a key of 32 random bytes or more.
  - `with_retired_key(self, key: &[u8]) -> Result<Signer, KeyTooShort>`: also takes what an earlier key signed.
  - `sign(&self, name: &str, value: &[u8]) -> String`: any bytes as a cookie value.
  - `verify(&self, name: &str, signed: &str) -> Result<Verified, InvalidSignature>`. `Verified` has `value()`,
    `into_value()`, and `is_by_current_key()`: on `false` sign the value again, which ends the rotation of a key.

Every error has `Display`. The public types have the lawful `Eq`, `Ord`, and `Hash` but two: `Signer` holds a secret and
has only `Clone`, and `Pairs` is an iterator.

## The signature

A signed value is `<value>.<tag>`, each part in base64url without padding (RFC 4648, section 5). The tag is the
HMAC-SHA-256 under the key of these bytes, one after the other:

1. the label `rattlebell__cookie signature v1` in ASCII, and a zero byte,
2. the length of the name of the cookie in bytes, as eight bytes in big-endian order,
3. the name,
4. the value in base64url, as it stands before the dot.

So a value signed for one cookie fails under the name of another.

## What is proven

`bell check` accepts the package, without an axiom and without an unproven part. What that shows:

- **Every function is total** (`#![total]`): none panics and each ends, so a `#[total]` caller can call them all.
- **Exact results.** The `ensures` of `Cookies`, `Pairs`, `SetCookie`, and `Jar` leave one right result for each input,
  the first fault and its index or offset included. `Display` writes exactly its text for a plain `{}`, for a
  `SetCookie` and for each error. The definitions the contracts name stand in `specs/`.
- **What a `Signer` signs and takes.** In a contract a signer is what its keys do: for each of them, the tag of every
  message. So each contract holds for any signer, also where nobody names its keys. `sign` writes exactly the text of
  [The signature](#the-signature). `verify` gives a value back only where one of the keys signed exactly these bytes for
  this name, says whether it was the current one, and refuses only what none of them signed. `new` and
  `with_retired_key` say that the tag under a key is its HMAC-SHA-256, and a clone equals its source.
- **Laws for the proofs of a caller**, in `lemmas/Laws.antt`. Import them from
  `Rattle.rattlebell__cookie.specs.Lemmas.Laws`:
  - `pairs_sound`: a pair read from any header has a name, and no control character but the tab.
  - `cookies_come_back`, `sent_back`, and `first_found`: what a browser sends back, joined with `; `, reads as the names
    and values that were set, in their order.
  - `written_is_one_line`: a `Set-Cookie` header is visible ASCII and spaces, so it holds no line break.
  - `written_holds` and `written_apart`: between its semicolons stand the pair and the attributes asked for, and nothing
    else, and two cookies with one header have one name and one value.
  - `placed_is_found`, `others_are_kept`, and `names_keep_places`: `Jar::set` puts a cookie under its name and leaves
    every other change and the order as they were.
  - `signed_verifies` and `retired_verifies`: a signed value verifies and gives its bytes back, also after a new key.
  - `verified_once`: `verify` has one answer for each name and text.
  - `message_injective`: no two pairs of name and value share the bytes under the tag.
  - `signed_is_taken` and `length_signed`: `SetCookie::new` refuses no byte of a signed text, and how long that text is,
    since the name and the value together have 4096 bytes at most. The second asks for tags of 32 bytes, which every
    `Signer` gives, and `gives_tags` says so for a key.

What it does not show:

- That the definitions in `specs/` say what the RFC and the draft say. They follow its sections, and the tests hold
  examples.
- That nobody makes a tag without the key, or finds two messages with one tag. That is the security of HMAC-SHA-256.
- What `Debug` writes for a `SetCookie`, a `Jar`, or `Attributes`, the `***` for the value included, since the `Debug` of
  a `DateTime` states no text; a test holds the `***`.
- What `Display` writes for a hole with options such as `{:>60}`.
- That the memory suffices.
- How long a call takes, that of `verify` included.

## Limits

- `Cookies` has no limit to set: nothing nests, nothing is copied or kept, and a read is one pass over bytes the caller
  holds. Bound the length of the header where you receive it.
- A sibling domain or a longer path can send a second cookie of one name, and no server may rely on their order. A name
  with `__Host-` has a second one, in a browser that follows the draft, only when the site set it both with and without
  `Partitioned`. So keep to one of the two for each name; else read `pairs`, and delete both, each in a response of its
  own.
- `Debug` shows every value as `***`. `Display` of a `SetCookie` writes it in full, so do not log it.
- `==` on a value takes no constant time. Check a secret with `Signer` or by a look-up, not with `==`.
- A signature hides nothing: the client can decode the value. It has no end either: put the time into the value when you
  need one.
- Whether a browser takes a `Domain` also depends on the host that answers and on the public suffix list, which this
  package does not know.
- In the response to a request from another site that opens no page, such as that of an embedded frame, a browser keeps
  only a cookie with `SameSite::None`.
- Left out: reading `Set-Cookie` and writing `Cookie`, the side of a client; decoding a value, such as percent escapes
  or quotes; the prefixes `__Http-` and `__Host-Http-` of a later draft; encryption.

## License

Apache License 2.0, see [LICENSE](LICENSE).
