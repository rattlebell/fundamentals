# @rattlebell/json

JSON text to values and back: RFC 8259. `parse` takes exactly the grammar of the RFC and answers the kind, byte offset,
line, and column of the first fault; the writers give compact or indented text that parses back to the same value. Bad
input is an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `parse` and `parse_with` return exactly what `specs/Reading.antt` computes for the text and the limit: the value, or
  the first fault with its kind, offset, line, and column. That spec is a machine over the bytes, written from the RFC.
- `to_string` and `to_pretty_string` return exactly the text of `specs/Writing.antt`. `Display` of `Number`,
  `ErrorKind`, and `ParseError`, and `Debug` of `Number`, write exactly their text for a plain hole such as `{}`.
- Each accessor of `Value`, `Number`, and `Object` returns exactly the part it names, `Object::iter` gives every member
  in order, and `insert` sets the one member and answers the value that its key had.
- `==` holds exactly for the same value, equal values hash alike, and a clone is the same value.

`lemmas/Laws.antt` holds what follows for the proofs of a caller. Import it from
`Rattle.rattlebell__json.specs.Lemmas.Laws`:

- Compact and indented text of a valid value parses back to that value, if the limit allows its depth.
- A parsed value is valid and nests no deeper than the limit. A value that `from`, `from_f64`, and `insert` build of
  valid parts is valid too. A valid value holds numbers within their form, and no object in it repeats a key.
- After an `insert` a lookup finds the new value under its key and what it found before under every other.
- The offset of an error lies inside the text or at its end, and its line counts the line feeds before it.
- Which texts give a kind of error, and where: a text that ends early, a missing value or key, content after the value,
  a leading zero, a raw control byte, a lone surrogate, a repeated key, and a nesting past the limit. The other five
  kinds have no law here.

Not proven: that `specs/Reading.antt` says what the RFC says, which a reader has to compare; the text that `Debug`
writes for a `Value` or an `Object`; any text for a hole with options such as `{:>60}`; and that the memory and the
stack suffice.

## Example

```rust
use rattlebell__json::{parse, ErrorKind, ParseError, Value};

let value = parse(r#"{"name": "rattle", "tags": ["json", 1.5]}"#).unwrap();
assert_eq!(value.get("name").and_then(Value::as_str), Some("rattle"));
assert_eq!(value.to_string(), r#"{"name":"rattle","tags":["json",1.5]}"#);
assert_eq!(
    parse("[1 2]"),
    Err(ParseError { kind: ErrorKind::ExpectedCommaOrClose, offset: 3, line: 1, column: 4 })
);
```

## API

- `parse(text: &str) -> Result<Value, ParseError>`: the value of a text, nested at most 128 deep.
- `parse_with(text: &str, limits: Limits) -> Result<Value, ParseError>`: the same under the given limits.
- `Limits`: `Limits::default()` (a depth of 128), `with_max_depth(depth)`, and
  `max_depth()`: how many arrays and objects may be open at once.
- `Value`: `Null`, `Bool(bool)`, `Number(Number)`, `String(String)`, `Array(Vec<Value>)`, `Object(Object)`.
  - `is_null`, `as_bool`, `as_number`, `as_i64`, `as_u64`, `as_f64`, `as_str`, `as_array` (a slice), `as_object`;
    `get(key)` and `get_index(index)`. Each answers `None` for the wrong kind of value.
  - `Display` writes compact text; `to_pretty_string(indent)` writes one element or member per line, with `indent`
    spaces (a `u8`) per level.
  - `From` an `i64`, a `u64`, and a `&str`; the variants build the rest.
- `Number`: an `i64`, a `u64` above `i64::MAX`, or a finite `f64`. `From<i64>`, `From<u64>`, `from_f64` (`None` for
  NaN and the infinities), `as_i64`, `as_u64`, `as_f64`, `is_f64`, and `Display` as JSON text.
- `Object`: the members in the order of the text. `new`, `len`, `is_empty`, `get(key)`, `iter()` (also by
  `for (key, value) in &object`), and `insert(key, value)`, which replaces the value of a present key in its place and
  answers the old one.
- `Members`: the iterator of `Object::iter`, with items `(&str, &Value)`; it has no `Eq`, `Ord`, or `Hash`.
- `ParseError { kind, offset, line, column }` and `ErrorKind`, with `Display`: `UnexpectedEnd`, `ExpectedValue`,
  `ExpectedKey`, `ExpectedColon`, `ExpectedCommaOrClose`, `TrailingContent`, `InvalidNumber`, `NumberOutOfRange`,
  `ControlCharacter`, `InvalidEscape`, `InvalidUnicodeEscape`, `LoneSurrogate`, `DuplicateKey`, `DepthLimit`. The offset
  counts bytes from 0, the line counts line feeds from 1, and the column counts characters from 1.

## What it takes and refuses

- Exactly the grammar of RFC 8259: whitespace is space, tab, line feed, and carriage return only; no byte order mark;
  nothing after the value; no leading zero, `+`, `.5`, or `1.`; no byte below 0x20 unescaped in a string; only the
  escapes of section 7; `\u` surrogate pairs are joined and a lone surrogate is refused.
- A key that an object repeats is refused, so no two readers take one text two ways.
- An integer literal is kept as `i64` where it fits and as `u64` beyond that; every other number is the nearest `f64`. A
  number beyond the range of `f64`, as `1e999`, is refused; one too small for it reads as zero. The literal `-0` is an
  integer literal, so it reads as 0 and is written `0`; a negative zero with a fraction or an exponent, as `-0.0` or
  `-0e0`, keeps its sign.
- The parse itself keeps a stack of its own and never recurses. Everything else done with a value recurses once per
  level of nesting: a drop, a clone, a comparison, a hash, `Debug`, and both writers, and the drop of a half-read value
  when a parse fails. So the depth limit is also the depth of recursion of every value it admits: raise it only as far
  as the stack of the caller allows, since a hostile text at a limit of millions overflows the stack.
- `Object::get` and `insert` read the members in order, so they take time in proportion to the members.
- A float is written with the shortest digits that read back to the same bits, and a `.0` where those hold no point or
  exponent, so it reads back as a float.

## Lawful traits

`Value`, `Number`, and `Object` have the lawful `Eq` and `Hash`, and no `Ord`: an order of float bits is no order of
numbers, so the package leaves it out by choice; the compiler does not refuse it. `Number` derives the two; `Value` and
`Object` hold each other, for which the compiler proves no derived law, so the package writes theirs and proves it.
`Number` holds a float by its bits, so its equality is that of the bits: two numbers are equal when they have the same
form and the same value, so `1` and `1.0` differ, and so do `0.0` and `-0.0`. Two objects are equal when they hold the
same members in the same order. `ParseError`, `ErrorKind`, and `Limits` derive the lawful `Eq`, `Ord`, and `Hash`.

## License

Apache License 2.0, see [LICENSE](LICENSE).
