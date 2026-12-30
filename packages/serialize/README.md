# @rattlebell/serialize

Rattle types to values of a format and back. `#[derive(Serialize, Deserialize)]` writes the impls for a struct or an
enum, `#[serialize(..)]` renames, skips, and defaults its fields, and JSON, over `@rattlebell/json`, is the first
format; two traits open the package for others. A value that does not fit its type is an `Err` that names the path to
it, such as `items[3].price`. Bad input is an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`. A simple type here is
`bool`, an integer, a float, or `String`, and a type of parts is an `Option`, a `Box`, a `Patch`, a `Vec`, a tuple, or
the lawful `BTreeMap<String, _>`, of simple types or of such types again.

- `json::from_str`, `from_str_with`, and `from_value` return for these types exactly what `specs/Reading.antt` reads:
  the value, or the first fault with its kind and the path to it. A text that is no JSON, repeats a key, or nests past
  the limit gives that fault, whatever the type.
- `json::to_string` returns for them exactly the text of `specs/Compact.antt`, or the first fault with its path, and so
  it does for `&T`, `&str`, `&[T]`, and the lawful `HashMap`. In any format `serialize` writes exactly the events of
  `specs/Writing.antt` for them: its result and the sink after it are those that the `Sink` states for these events.
- In any format `deserialize` returns exactly what `specs/Reading.antt` reads from what the `Source` states that it
  holds, for a simple type but `String` and for an `Option`, a `Box`, or a `Patch` of such a type.
- Every function is total, none panics and each ends, but for the reading named below. So a `#[total]` caller can call
  the writers for each type above and for a derived one of them, and the three readers for each type above but a tuple
  that holds a type of parts. Its proof takes the default tactic, one line in its `proofs/Lib.antt`.
- `is_missing` and `missing` answer exactly as described below, and the functions of `Error` and `Path` return exactly
  the parts they name. `Display` of `Error`, `ErrorKind`, `Path`, `Kind`, and `ReadError` writes exactly its text for a
  plain `{}`, but for a key in a path that holds characters past ASCII: the library leaves open which of these are
  letters, so the key may stand in quotes or not, and which of them the quotes escape.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, and `lemmas/Example.antt` puts it to use. Import it
from `Rattle.rattlebell__serialize.specs.Lemmas.Laws`:

- What a value is written as is read as that value again, in any format, and the text of `to_string` too, if the limit
  allows its depth. The exceptions are a `Some` or a `Patch::Value` of what is written as null, which comes back as
  null, a member of a map that is left out, and an `f32` that is NaN, whose bits do not come back.
- What is read from a text nests no deeper than the limit.
- Which input gives which error: a value of another kind, an integer out of range, the first element of a list or member
  of a map at fault with its index or key in the path, a repeated key, and a list of another length than the tuple.

Not proven:

- What a derived impl writes and reads, since a macro can state no contract in the crate of its caller. A `#[total]`
  caller cannot read a derived type. What one is written as that crate can state itself: for an `Item` of the module
  `shop`, `shop-impl-crate-Serialize-for-Item-tree` in its `specs/Impls.antt`, to which `bell check` then holds the
  derive.
- That `serialize` and `deserialize` end and never panic, for a caller that is generic over the format or the type.
- That `deserialize` ends for a type of parts, in any format, and what it returns for a `Vec`, a tuple, or a map. An
  iterator of a `Source` may be endless, so `json` reads by a way of its own. For `String` it is total, without a
  result.
- That reading a tuple ends if it holds a type of parts. Its result is exact all the same.
- What the `BTreeMap` and the `HashMap` of `std::collections` are written and read as, because the library states no
  order and no content for them. They are total.
- The text for a hole with options such as `{:>60}`, the text `Debug` writes, and that the memory and the stack suffice.

## Example

```rust
use rattlebell__serialize::{json, Deserialize, Patch, Serialize};

#[derive(Debug, Serialize, Deserialize)]
#[serialize(deny_unknown_fields)]
struct Order {
    #[serialize(rename = "orderId")]
    id: u64,
    items: Vec<Item>,
    note: Option<String>,
    #[serialize(default = 3)]
    retries: u8,
}

#[derive(Debug, Serialize, Deserialize)]
struct Item {
    price: f64,
    size: Size,
}

#[derive(Debug, Serialize, Deserialize)]
enum Size {
    Small,
    Custom { width: u32, height: u32 },
}

let text = r#"{"orderId":7,"items":[{"price":1.5,"size":"Small"}]}"#;
let order: Order = json::from_str(text).unwrap();
assert_eq!((order.id, order.retries), (7, 3));
assert_eq!(json::to_string(&order.items).unwrap(), r#"[{"price":1.5,"size":"Small"}]"#);

let text = r#"{"orderId":7,"items":[{"price":"1.5","size":"Small"}]}"#;
let error = json::from_str::<Order>(text).unwrap_err();
assert_eq!(error.to_string(), "items[0].price: expected a float, found a text");

// A partial update tells a field that is not there from one that is null.
#[derive(Debug, Serialize, Deserialize)]
struct Change {
    note: Patch<String>,
    retries: Patch<u8>,
}

let change: Change = json::from_str(r#"{"note":null}"#).unwrap();
assert!(matches!(change, Change { note: Patch::Null, retries: Patch::Missing }));
assert_eq!(json::to_string(&change).unwrap(), r#"{"note":null}"#);
```

## The derives

`Serialize` and `Deserialize` are each a trait and a derive of the same name. The derives work in a module of the Rust
dialect and of plain Rattle alike.

| Type                                    | In the format                                                      |
| --------------------------------------- | ------------------------------------------------------------------ |
| `struct Item { price: f64 }`            | a map, `{"price":1.5}`                                             |
| `struct Id(u64)`                        | its one field, `7`                                                 |
| `struct Pair(u8, u8)`, two to twelve    | a list, `[1,2]`                                                    |
| `Size::Small`, which holds nothing      | the name, `"Small"`                                                |
| `Size::Custom { .. }`, `Size::Other(9)` | a map of the name to the content, `{"Custom":{..}}`, `{"Other":9}` |

Lifetimes, type parameters with bounds, const parameters, and a `where` clause are taken; each type parameter gets the
derived trait as a further bound. A raw identifier, `r#type`, is `type` in the format.

| Argument of `#[serialize(..)]` | Stands on                | Meaning                                                  |
| ------------------------------ | ------------------------ | -------------------------------------------------------- |
| `rename = ".."`                | a named field, a variant | its name in the format, in both directions               |
| `skip`                         | a named field            | neither written nor read; reading gives it its default   |
| `default`                      | a named field            | `Default::default()` where the field is not there        |
| `default = expr`               | a named field            | the value of the expression where the field is not there |
| `deny_unknown_fields`          | a struct, an enum        | a key that no named field has is an error                |

- Several arguments stand in one attribute or in several. One that is unknown, repeated, or in the wrong place fails
  the build at the derive.
- A field that is not there and has no default is an error, but for an `Option`, which is `None`, and a `Patch`, which
  is `Patch::Missing`.
- The type of a skipped field needs neither trait.
- `deny_unknown_fields` holds for the fields of the type itself, on an enum for those of each of its variants, and not
  for the types of the fields.

## API

- `json`, the format JSON:
  - `from_str<T: Deserialize>(text: &str) -> Result<T, ReadError>`: a text nested at most 128 deep.
  - `from_str_with<T: Deserialize>(text: &str, limits: Limits) -> Result<T, ReadError>`: the same under given limits.
  - `from_value<T: Deserialize>(value: &Value) -> Result<T, Error>`: a value parsed before.
  - `to_string<T: Serialize>(value: &T) -> Result<String, Error>`: compact text.
  - `ReadError`: `Syntax(ParseError)`, the text is no JSON, repeats a key, or nests too deep; `Value(Error)`, its value
    does not fit the type.
  - `Limits`, `ParseError`, and `Value` are those of `@rattlebell/json`.
- `Patch<T>`: `Missing`, `Null`, or `Value(T)`, for a field or a member of a map; `Missing` is its `Default`.
- `Serialize`: `serialize(&self, sink)`, and `is_missing(&self)`, by which a field leaves itself out.
- `Deserialize`: `deserialize(source)`, and `missing()`, the value of a field that is not there.
- `Error`: `kind()`, `path()`, and for impls written by hand `new(kind)`, `custom(message)`, and `in_key(key)` and
  `in_index(index)`, which put a step before the path. `Display` gives `path: kind`.
- `ErrorKind`: `Missing`, `UnknownField`, `Duplicate`, `ExpectedVariant`, `UnknownVariant { expected }`,
  `UnexpectedContent`, `WrongKind { expected, found }`, `OutOfRange`, `WrongLength { expected }`, `NotFinite`,
  `OutOfStep`, `Custom(String)`.
- `Path`: `segments()`, each a `Segment::Key(String)` or `Segment::Index(usize)`, and `Display`. A key that is no plain
  name is shown quoted and escaped, as `["a b"]`.
- `Source`, `Node`, `Kind`, and `Sink`: what a format implements, below.

Both traits are there for `bool`, `i8` to `i64`, `isize`, `u8` to `u64`, `usize`, `f32`, `f64`, `String`, `Option<T>`,
`Vec<T>`, `Box<T>`, tuples of one to twelve, and `BTreeMap<String, T>`; `Serialize` alone for `&T`, `&str`, `&[T]`, and
`HashMap<String, T>`. Of the maps both the lawful and the loose ones are taken.

## Another format

A format reads by an impl of `Source` for its parsed value, which says whether it is null and takes itself apart into a
`Node`: null, a bool, an integer, a float, a text, a list, or a map with texts as keys. `into_node` is told the kind the
type asks for, so a format whose values are all text, as a form or a query, can read `42` as a number where one is due.
It writes by an impl of `Sink`, which takes a value as a series of events. The format brings its own entry functions, as
`json` does.

The impl also states what the format holds and takes, in the words of `specs/`. `bell check` refuses an impl that leaves
a ghost member out, and proves of any other that the code does what it states. What is proven of a type then holds in
that format.

| Ghost member                    | What it states                                                                    |
| ------------------------------- | --------------------------------------------------------------------------------- |
| `Source.tree`                   | the tree the value holds for a type that asks for a kind                          |
| `Source.text_of`                | the bytes of a text                                                               |
| `Source.items_of`, `members_of` | the elements of a list and the members of a map that an iterator has left         |
| `Sink.takes`                    | for each event, the sink after it and the answer of the call, `Ok` or which error |

Each is a function, so `into_node` answers the same for the same value and kind. The form in
`tests/src/serialize/format.rt` of the repository is an example, with its words in `tests/specs/SerializeFormat.antt`.

## Limits

- **The caller brings the text and bounds its length.** Reading takes time and memory in proportion to it. The nesting
  is bounded by `Limits`, 128 by default. Reading, writing, and dropping a value recurse once per level, so raise the
  depth only as far as the stack of the caller allows.
- An error holds no value of the input, but its path can hold keys of it: those of a map, and that of an unknown field.
  Where such a key can be personal or hostile, log `kind()` alone.
- An integer that does not fit its type is `OutOfRange`. A float is no integer, `1.0` neither, and `@rattlebell/json`
  holds an integer beyond `i64` and `u64` as a float, so an integer type refuses that one as `WrongKind`. An integer
  reads as the nearest float. An `f32` is written with the shortest digits that read back to it. Every NaN of one is
  written as `f64::NAN` and read as `f32::NAN`.
- JSON has no form for NaN and the infinities, so writing one is `NotFinite`, not `null`.
- A `Patch::Missing` outside a field or a member of a map has no key to leave out, so writing it is `Missing`.
- A `HashMap` is not read: its seed is fixed unless its type names another hasher, so keys chosen to collide would make
  the reading quadratic. Read a `BTreeMap`.
- The derives take no struct without a body (write `struct Name {}`), no enum without variants, no tuple struct or
  variant without a field or with more than twelve, no default of a type parameter, and no `#[serialize(..)]` on a
  field without a name.
- The compiler nests at most 128 macro calls, so a derive takes about 120 tokens between the `<` and `>` of a type, and
  about 900 tokens of a `where` clause or lines of docs on one part. Long parts of one type add up. Move long bounds
  into the `where` clause.
- The compiler shows where a derive refuses a type, and not the message of the derive.
- Two fields or variants of one name in the format are not found by the derive: the first one takes the value.
- Not taken yet: a tag inside the map of an enum, a rule that renames every field, 128-bit integers, `char`, arrays,
  sets, text borrowed from the input, and a format that does not say of which kind a value is.

## Lawful traits

`Error`, `ErrorKind`, `Path`, `Segment`, `Kind`, `Patch`, and `json::ReadError` derive the lawful `Eq`, `Ord`, and
`Hash`. `Node` derives none, since it holds a float and the iterators of its format.

## License

Apache License 2.0, see [LICENSE](LICENSE).
