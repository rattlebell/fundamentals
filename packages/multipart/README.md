# @rattlebell/multipart

`multipart/form-data` of RFC 7578, the body of a form with files, on the framing of RFC 2046, section 5.1. `Reader`
takes a body in pieces and gives its parts and their data as a stream, under limits and with the same answer however
the body is cut. `Writer` writes one that `Reader` reads back. Bad input is an `Err`, never a panic, and no function
does IO: the caller brings the received bytes, and the random bytes of a boundary.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- A `Reader` answers what `specs/Reading.antt` reads in the whole body, byte by byte: the same parts, the same data,
  and the same error at the same offset. `next_event` answers `None` only when the bytes pushed give no more event, and
  never when they hold a fault already. `finish` says how the whole body ends.
- Each call leaves the one `Reader` that `specs/Standing.antt` says, field by field, and gives the one answer: the same
  calls on equal readers give equal events and errors and leave equal readers.
- `start_part`, `write`, and `finish` of a `Writer` append exactly what `specs/Writing.antt` says, or name the fault and
  change nothing. `write` refuses exactly the data that completes a delimiter, also across calls. Of the `Writer` itself
  `start_part` and `write` change only the end of the data that may still become a delimiter.
- `Boundary::new` and `from_content_type` return the one boundary or the one error that `specs/Boundaries.antt` says,
  and `from_random`, `as_str`, and `content_type` exactly their text.
- Each method of `Limits` sets or returns its own bound, and `default` gives the four bounds below.
- `Display` of each error writes exactly the text of the error for a plain `{}`, and fails only when its writer does.

`lemmas/` holds what follows for the proofs of a caller. Import it from
`Rattle.rattlebell__multipart.specs.Lemmas.Reading` and `Rattle.rattlebell__multipart.specs.Lemmas.RoundTrip`:

- However the body is cut and whenever the events are taken, they say the same (`any_cut`, `whole_form`).
- A reader gives no more parts than `max_parts` and no part with more data than `max_part_bytes`
  (`within_limits`), a part starts within `max_header_bytes` of its headers (`headers_fit`), and a form that is `Ok`
  has at most `max_body_bytes` (`body_fits`).
- A form that a `Writer` takes, its data in any pieces, reads back to the same parts and the same data under limits it
  fits (`read_again`), and `from_content_type` reads `content_type` back to the same boundary (`named_again`).
- A `Writer` refuses the data of a part exactly when the delimiter stands in it, a line end before it assumed, however
  the data is cut (`refused`, `taken`, `same_in_one`).

Not proven: that the work is linear in the body, how many bytes a reader holds, that the memory suffices, the text
`Display` writes for a hole with options such as `{:>60}`, and the text `Debug` writes. That `specs/` says what the RFCs
ask is read and tested, not proven.

## Example

```rust
use rattlebell__multipart::{Boundary, Event, Limits, Part, ReadError, Reader, Writer};

fn read_form(content_type: &str, chunks: &[&[u8]]) -> Result<Vec<(String, Vec<u8>)>, ReadError> {
    let boundary = Boundary::from_content_type(content_type).unwrap();
    let mut reader = Reader::with_limits(&boundary, Limits::default().with_max_parts(10));
    let mut fields = Vec::new();
    let mut data = Vec::new();
    for chunk in chunks {
        reader.push(chunk);
        while let Some(event) = reader.next_event()? {
            match event {
                Event::Part(part) => fields.push((part.name, Vec::new())),
                Event::Data(bytes) => data.extend_from_slice(bytes),
                Event::PartEnd => {
                    if let Some(field) = fields.last_mut() {
                        field.1 = std::mem::take(&mut data);
                    }
                }
            }
        }
    }
    reader.finish()?;
    Ok(fields)
}

// Take the 16 bytes from a secure random source.
let boundary = Boundary::from_random([7; 16]);
let part = Part { name: String::from("animal"), file_name: None, content_type: None };
let mut body = Vec::new();
let mut writer = Writer::new(&boundary);
writer.start_part(&part, &mut body).unwrap();
writer.write(b"fer", &mut body).unwrap();
writer.write(b"ret", &mut body).unwrap();
writer.finish(&mut body);

let (first, second) = body.split_at(50);
let fields = read_form(&boundary.content_type(), &[first, second]).unwrap();
assert_eq!(fields, vec![(String::from("animal"), b"ferret".to_vec())]);
```

A server answers an `Err` of `from_content_type` as a bad request; the example unwraps it to stay short.

## API

Every type has the lawful `Eq`, `Ord`, and `Hash`, and every error has `Display`.

- `Boundary`: 1 to 70 bytes of the set of RFC 2046, the last no space.
  - `Boundary::new(text: &str) -> Result<Boundary, BoundaryError>`.
  - `Boundary::from_content_type(header: &str) -> Result<Boundary, BoundaryError>`: from the value of a `Content-Type`.
  - `Boundary::from_random(bytes: [u8; 16]) -> Boundary`: 32 hexadecimal digits.
  - `as_str() -> &str`, and `content_type() -> String`, the value of the `Content-Type` that names it.
- `BoundaryError`: `NotFormData`, `MalformedParameter { index }`, `MissingBoundary`, `InvalidLength { length }`,
  `InvalidByte { index, byte }`.
- `Reader`:
  - `Reader::new(&boundary)` with the default limits, `Reader::with_limits(&boundary, limits)`.
  - `push(&mut self, bytes: &[u8])`: takes the next piece of the body.
  - `next_event(&mut self) -> Result<Option<Event<'_>>, ReadError>`: `None` when it needs more bytes or the form is
    complete.
  - `finish(&mut self) -> Result<(), ReadError>`: whether the form was complete. Take the events first, since it drops
    those still waiting.
- `Event<'a>`: `Part(Part)`, then `Data(&'a [u8])` any number of times, then `PartEnd`.
- `Part`: `name: String`, `file_name: Option<String>`, `content_type: Option<String>`.
- `Limits`, each bound with its default: `with_max_parts` 1000, `with_max_header_bytes` 8 KiB per part,
  `with_max_part_bytes` 8 MiB, `with_max_body_bytes` 32 MiB for every byte pushed, and a getter for each, such as
  `max_parts`.
- `ReadError { kind: ReadErrorKind, offset: u64 }`: the first fault the reader meets and its place in the whole body,
  the same however the body was cut. Within one header line, a control character or a passed limit comes before the
  other faults of the line, and bytes that are not UTF-8 before the rest. The kinds are `UnexpectedEnd`,
  `MalformedDelimiter`, `MalformedHeader`, `InvalidUtf8`, `RepeatedHeader`, `MissingDisposition`,
  `MalformedDisposition`, `MissingName`, `UnsupportedTransferEncoding`, `TooManyParts`, `HeadersTooLarge`,
  `PartTooLarge`, and `BodyTooLarge`.
- `Writer`, whose methods append to a buffer the caller sends and clears as it likes:
  - `Writer::new(&boundary)`.
  - `start_part(&mut self, part: &Part, out: &mut Vec<u8>) -> Result<(), WriteError>`.
  - `write(&mut self, bytes: &[u8], out: &mut Vec<u8>) -> Result<(), WriteError>`.
  - `finish(self, out: &mut Vec<u8>)`.
- `WriteError`: `InvalidName { index }`, `InvalidFileName { index }`, `InvalidContentType { index }`, `NoPart`,
  `BoundaryInBody`. A refused call appends nothing and changes no state.

## Limits

- **A file name is no path.** `file_name` is what the client sent, with any folder, `..`, or drive in it. Name the file
  yourself, and keep the name of the client as a text alone. `content_type` is a claim of the client too.
- No percent escape is decoded. A browser and curl 8 send a quote in a name as `%22`, and a browser a line end as
  `%0D%0A`, so `a"b.txt` arrives as `a%22b.txt`, which a file named `a%22b.txt` gives as well.
- A name is read as a quoted string, `\"` as `"` and `\\` as `\`, and any other backslash stays. A browser sends a
  backslash as it is, so of two in a row one arrives, and a name that ends in one is refused as a string with no end.
- Data events come before the end of the form is known. Keep what you store from them only once `finish` is `Ok`.
- A reader holds the bytes pushed and not yet read, one header line, and the start of a possible delimiter, never the
  data of a part. So take the events of each piece before you push the next. Its work is linear in the body, also when
  each byte comes alone.
- The bytes up to a limit are given, then comes the `Err`. Only the last bytes before `max_body_bytes` are not given
  when they may start a delimiter, since the reader cannot know what they are. The bytes before the first delimiter and
  after the closing one are dropped, and count toward `max_body_bytes`.
- A part has to have a `Content-Disposition: form-data` with a `name`. Refused are a second one of a header or a
  parameter this package reads, a folded header line, a control character in a header, and headers that are not UTF-8.
  Other headers and parameters are skipped, `filename*` among them, which RFC 7578 forbids to send.
- A line of the data that starts with the delimiter and goes on otherwise is refused, since RFC 2046 keeps it out of a
  body.
- A boundary that is no token, such as one with a `:` or a `=`, has to stand in quotes in the `Content-Type`.
- The writer refuses data that holds the delimiter. Take a boundary from random bytes for each form, so that no file can
  hold it by intent.
- The writer takes no control character in a name. It holds no name to a length, so one longer than
  `max_header_bytes` of the reader does not read back under those limits.
- The `Debug` of a `Reader`, an `Event`, and a `Part` shows what the client sent, so do not log it where that is
  private.
- Not read: `multipart/mixed` inside a field, which RFC 7578 deprecates, and other subtypes of `multipart`. The
  `_charset_` field is a part like any other. Data in `base64` or `quoted-printable` is refused as
  `UnsupportedTransferEncoding`, not decoded.

## License

Apache License 2.0, see [LICENSE](LICENSE).
