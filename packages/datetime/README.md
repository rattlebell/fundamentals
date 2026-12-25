# @rattlebell/datetime

A date and time in UTC on the proleptic Gregorian calendar, for the years 0000 to 9999 of RFC 3339: from and to
seconds since the Unix epoch, from a `SystemTime` the caller passes, and RFC 3339 text, read and written. Beside it, the
days of that calendar in every year, as a count from and to year, month, and day. Bad input is an `Err`, never a panic,
and no function reads a clock or does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `days_from_civil` returns the days that the rules of the calendar count, or the error of the first field out of range.
  `civil_from_days` returns the one date of its day.
- `DateTime::new` returns exactly the fields it is given, or the error of the first one out of range. `from_unix` and
  `from_system_time` return the one instant of their time, or the error that fits.
- Every `DateTime` holds a date of the calendar and a time of the day, each field in its range. Each accessor returns
  its field, and `unix_seconds`, `weekday`, and `day_of_year` what the calendar gives for them.
- `parse_rfc3339` returns the one result that section 5.6 and the limits below give a text: its instant in UTC, or the
  first fault with its index.
- `Display` of `DateTime` and of each error writes exactly its text for a plain `{}`, and fails only when its writer
  does.

`lemmas/` holds what follows for the proofs of a caller, to import from `Rattle.rattlebell__datetime.specs.Lemmas`:

- `Calendar`: a date and its day give each other back, and dates come in the order of their days.
- `Instant`: the order of two instants is that of their seconds and then of their nanoseconds, and `from_unix` gives
  back the instant that `unix_seconds` and `nanosecond` describe.
- `Rfc3339`: the text `Display` writes reads as the same instant.

A proof about the order calls `a.cmp(&b)` or `a.lt(&b)` with `Ord` and `PartialOrd` of `std::lang::rust::native`. The
operators `<` and `<=` of a module in the Rust dialect go through a trait that states no law, so nothing is known of
their answer there.

Not proven: the text `Display` writes for a hole with options such as `{:>30}`, the text `Debug` writes, and that the
memory suffices.

## Example

```rust
use rattlebell__datetime::{parse_rfc3339, DateTime, ParseError, Weekday};

let instant = parse_rfc3339("2000-03-01T01:00:00.25+02:00").unwrap();
assert_eq!(format!("{}", instant), "2000-02-29T23:00:00.25Z");
assert_eq!(instant.unix_seconds(), 951_865_200);
assert_eq!(instant.weekday(), Weekday::Tuesday);
assert_eq!(DateTime::from_unix(0, 0), Ok(DateTime::UNIX_EPOCH));
assert_eq!(parse_rfc3339("2016-12-31T23:59:60Z"), Err(ParseError::LeapSecond { index: 17 }));
```

## API

- `DateTime`, a valid instant from `DateTime::MIN` (0000-01-01T00:00:00Z) to `DateTime::MAX`
  (9999-12-31T23:59:59.999999999Z), with `DateTime::UNIX_EPOCH`, `Display` as RFC 3339 in UTC, and the lawful `Eq`,
  `Ord` (the order in time), and `Hash`:
  - `DateTime::new(year: u16, month: u8, day: u8, hour: u8, minute: u8, second: u8, nanosecond: u32) -> Result<DateTime, FieldError>`.
  - `DateTime::from_unix(seconds: i64, nanosecond: u32) -> Result<DateTime, RangeError>`.
  - `DateTime::from_system_time(time: SystemTime) -> Result<DateTime, RangeError>`.
  - `year`, `month`, `day`, `hour`, `minute`, `second`, `nanosecond`, `unix_seconds() -> i64`,
    `weekday() -> Weekday`, `day_of_year() -> u16`.
- `parse_rfc3339(text: &str) -> Result<DateTime, ParseError>`: a `date-time` of RFC 3339, section 5.6, moved to UTC.
- `days_from_civil(year: i32, month: u8, day: u8) -> Result<i64, FieldError>`: the days from 1970-01-01 to a date of any
  year, where the year 0 is 1 BC.
- `civil_from_days(days: i32) -> (i32, u8, u8)`: the way back, the year, the month, and the day, for every `i32`.
- `Weekday`: `Monday` to `Sunday`, in the order of ISO 8601.
- `FieldError`: the field out of range and its value: `Year`, `Month`, `Day { day, last_day }`, `Hour`, `Minute`,
  `Second`, `Nanosecond`.
- `RangeError`: `Seconds { seconds }` outside the years 0000 to 9999, or `Nanosecond { nanosecond }` of a whole second
  or more.
- `ParseError`, each with the byte index of the fault: `UnexpectedEnd { length }`, `UnexpectedByte { index, byte }`,
  `Field { index, error }`, `LeapSecond { index }`, `Offset { index, hours, minutes }`, `OutOfRange { index }`.

Each error has `Display` and the lawful `Eq`, `Ord`, and `Hash`.

## Limits and what it refuses

- **No leap second.** `:60` is `ParseError::LeapSecond`, and `DateTime::new` refuses second 60. A `DateTime` is an
  instant counted in Unix seconds, where every day has 86 400 seconds, so a 61st second of a minute has no place.
- **A `DateTime` has the years 0000 to 9999 alone,** the years RFC 3339 can write. Seconds outside them, and text whose
  offset moves it outside them, are refused. Only `days_from_civil` and `civil_from_days` go beyond them.
- **UTC alone.** An offset is applied as the text is read and not kept; `-00:00` reads as UTC. `Display` always writes
  `Z`, the fraction only when it is not zero, and without trailing zeros.
- **The strict form of section 5.6.** `T` and `Z` may be lower case, but the space in place of `T` is refused, and so
  are the other forms of ISO 8601: no week dates, no ordinal dates, no basic format, no offset without its colon.
- **Nanoseconds.** A fraction of more than nine digits is cut, not rounded. Its length is unbounded, and the parser reads
  every text in one pass with no allocation.
- **No clock.** The package reads no clock; the caller passes a `SystemTime`, such as `SystemTime::now()`.

## License

Apache License 2.0, see [LICENSE](LICENSE).
