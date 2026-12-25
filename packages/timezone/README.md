# @rattlebell/timezone

Local time in a zone of the IANA time zone database, from an instant and back. A `TimeZone` comes from the bytes of a
TZif file of RFC 9636, versions 1 to 4, from a TZ string such as `CET-1CEST,M3.5.0,M10.5.0/3`, or is UTC. A local time
answers the instant it names, the gap that skips it, or the two instants of an overlap. Bad input is an `Err`, never a
panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them. No input makes one read
  outside its bytes.
- `from_tzif` and `from_tzif_with` return the one result that `specs/Tzif.antt` reads in the bytes: the zone that goes
  through the transitions of the file and then follows its footer, or the first fault with its index. `from_tz_string`
  does the same for a text by `specs/TzString.antt`.
- A zone observes one local time at each instant, and `to_local` returns exactly what a clock then shows. From the last
  transition of its file on, or always where there is none, it is that of the rule, the one that the latest change of the
  rule up to the instant began. Before, it is that of the latest transition up to the instant, or the first of the file.
- `period_at` returns the local time at the instant, the last change at or before it, and the first one after it, with
  `None` where the years of `DateTime` hold none. `period_before` returns the same for the time just before the instant,
  or at the first instant there is for that one.
- `instants_of` returns `One` only for the single instant that shows the time, `Overlap` with the first and the last of
  them, `Gap` with the change that skips the time and the instants under the offsets of its two sides, and an error only
  where no instant shows the time and one that an offset of the zone gives it lies outside the years.
- `latest_local_before` returns the time just after the latest reading before the instant, so every reading before the
  instant is earlier. At the first instant there is, it returns the reading at that instant, and where it returns the last
  time there is, it says nothing of the readings before.
- Every offset lies within `MIN_UTC_OFFSET` and `MAX_UTC_OFFSET`, every designation has its form, and every
  `LocalDateTime` holds a date of the calendar and a time of the day.
- Each accessor returns exactly the part it names. `Display` of `LocalDateTime` and of each error writes exactly its text
  for a plain `{}`, and fails only when its writer does.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, to import from
`Rattle.rattlebell__timezone.specs.Lemmas.Laws`:

- `from_tzif`, `from_tzif_with`, `from_tz_string`, `to_local`, `period_at`, `period_before`, `instants_of`, and
  `latest_local_before` have one right result for each input, the error included.
- Throughout a period the zone observes one local time, and after its last transition the same one again 400 years later.
- `instants_of` finds an instant again by its local time, alone or within an overlap.
- A zone is its rule, the instant from which that decides, and what it observes before.

Not proven: that `specs/` says what RFC 9636 and POSIX ask, which a reader has to compare; the bounds on work and memory
below; the text `Display` writes for a hole with options such as `{:>30}`, and the text `Debug` writes; and which times
`LocalDateTime::MIN` and `LocalDateTime::MAX` are, since a proof knows no value of a constant that names another.

## Example

```rust
use rattlebell__datetime::parse_rfc3339;
use rattlebell__timezone::{LocalDateTime, LocalInstants, TimeZone};

let berlin = TimeZone::from_tz_string("CET-1CEST,M3.5.0,M10.5.0/3").unwrap();

let instant = parse_rfc3339("2026-07-01T10:00:00Z").unwrap();
assert_eq!(format!("{}", berlin.to_local(instant).unwrap()), "2026-07-01T12:00:00");
let summer = berlin.period_at(instant);
assert_eq!((summer.local_type().designation(), summer.local_type().utc_offset()), ("CEST", 7200));
assert_eq!(summer.end(), Some(parse_rfc3339("2026-10-25T01:00:00Z").unwrap()));

// The clocks showed 02:30 twice that night.
let twice = berlin.instants_of(LocalDateTime::new(2026, 10, 25, 2, 30, 0, 0).unwrap()).unwrap();
assert!(matches!(twice, LocalInstants::Overlap { .. }));
assert_eq!(twice.compatible(), parse_rfc3339("2026-10-25T00:30:00Z").unwrap());
assert_eq!(twice.only(), None);
```

The caller reads the file, such as `/usr/share/zoneinfo/Europe/Berlin`, and passes its bytes to `TimeZone::from_tzif`.
It reads the clock too, and passes the instant.

## API

- `TimeZone`, which does not change once it is read:
  - `TimeZone::from_tzif(bytes: &[u8]) -> Result<TimeZone, TzifError>`, and `from_tzif_with(bytes, limits: Limits)`.
  - `TimeZone::from_tz_string(text: &str) -> Result<TimeZone, TzStringError>`.
  - `TimeZone::utc()`, with the designation `UTC`.
  - `to_local(instant: DateTime) -> Result<LocalDateTime, RangeError>`: what a clock in the zone shows.
  - `instants_of(local: LocalDateTime) -> Result<LocalInstants, RangeError>`: when it shows that.
  - `period_at(instant: DateTime) -> Period<'_>`: the stretch of time around the instant with one local time.
  - `period_before(instant: DateTime) -> Period<'_>`: the one just before the instant, so at a change the one that ends there.
  - `latest_local_before(instant: DateTime) -> LocalDateTime`: the latest reading a clock in the zone had come to before
    the instant, which after a clock was set back is still the later one.
  - `TimeZone::CYCLE_SECONDS`: the seconds of 400 years, after which every zone repeats.
- `Period`: `start()` and `end()`, the changes that bound it, or `None`; `local_type()`; and under its own offset, whether
  or not it holds the instant, `to_local(instant)`, `to_local_saturating(instant)`, and `to_instant(local)`.
- `LocalTimeType`: `utc_offset() -> i32`, the seconds ahead of UTC, `is_dst()`, and `designation() -> &str`, such as
  `CEST`. `MIN_UTC_OFFSET` and `MAX_UTC_OFFSET` are the bounds of an offset, 24:59:59 behind UTC and 25:59:59 ahead.
- `LocalDateTime`: what a clock on the wall shows, a type of its own, so it never passes for an instant. `new(year,
  month, day, hour, minute, second, nanosecond) -> Result<LocalDateTime, FieldError>`, `MIN`, `MAX`, `year`, `month`, `day`,
  `hour`, `minute`, `second`, `nanosecond`, `weekday`, `day_of_year`, and `Display` as `2026-12-21T04:05:06.5`.
- `LocalInstants`: `One(instant)`, `Gap { change, earlier, later }`, or `Overlap { change, earlier, later }`, with
  `compatible()`, `earlier()`, `later()`, and `only()`; see "The three cases of a local time".
- `Limits`: `Limits::default()` (a length of 16 384 bytes), `with_max_length(length)`, and `max_length()`.
- `TzifError { kind, index }` and `TzifErrorKind`: `TooLong`, `UnexpectedEnd`, `NotTzif`, `UnknownVersion`,
  `InvalidCount`, `TransitionOrder`, `TypeOutOfRange`, `OffsetOutOfRange`, `InvalidDaylightFlag`, `InvalidDesignation`,
  `InvalidLeapSecond`, `InvalidFooter`, `TzString(kind)`, `FooterMismatch`, `TrailingBytes`. The index counts bytes of the
  file from 0.
- `TzStringError { kind, index }` and `TzStringErrorKind`: `UnexpectedEnd`, `UnexpectedByte`, `DesignationLength`,
  `NumberOutOfRange`, `MissingDates`. The index counts bytes of the text from 0.

`DateTime`, `Weekday`, `FieldError`, and `RangeError` are those of `rattlebell__datetime`. Each type has the lawful `Eq`,
`Ord`, and `Hash`, and each error has `Display`.

### The three cases of a local time

| Case | When | `earlier()` | `later()` | `compatible()` | `only()` |
| --- | --- | --- | --- | --- | --- |
| `One` | the clock showed the time once | the instant | the instant | the instant | the instant |
| `Gap` | the clock was set forward over the time and never showed it | the time read with the offset after the change, an instant before it | the time read with the offset before the change, an instant at or after it | `later()` | `None` |
| `Overlap` | the clock was set back and showed the time twice | the first instant | the last instant | `earlier()` | `None` |

`compatible()` chooses as RFC 5545, java.time, and Temporal do: in Berlin, 02:30 in the gap of March 2026 is 03:30, and
02:30 in the overlap of October is the first of the two. In a file no authority would write, a clock can show a time
more than twice; `earlier` and `later` are then the first and the last instant.

## Limits and what it refuses

- **No copy of the database is part of the package.** Data and code change for different reasons, so a package with the
  data can come later beside this one. The numbers:
  - tzdb 2026f as TZif without the unused parts (`zic -b slim`) has 598 names, which lead to 345 distinct files of
    207 069 bytes together.
  - `bell build` takes one constant of that size. The verified build takes one of 65 536 bytes and refuses one of 131 072
    ("no proof can be generated yet for so long a string, constant or static"). Thirteen of 16 000 bytes in one crate pass,
    so a copy would have to be cut into pieces.
  - tzdb had 4, 2, 3, and 6 releases in the years 2023 to 2026. A copy in this package would tie each of them to a release
    of the code, and a program that does not update would answer with old rules and no sign of it, where the copy of the
    system is renewed with the system.

  A program without the files of a system passes a TZ string, or ships the few files it needs. A TZ string has the rule of
  today alone, with none of the changes of the past.
- **The years 0000 to 9999**, those of `DateTime`. A local time or an instant that an offset leads out of them is the
  `RangeError`. A change outside them bounds no period.
- **A file is held to RFC 9636.** The counts, the order of the transitions, every index, the daylight flags, the offsets
  within their two bounds, the table of leap seconds, and the footer are checked, and nothing may follow the end. A TZ
  string that contradicts the last transition is refused. The parse checks each count against the length of the file
  before it takes memory, and its memory and work are linear in that length.
- **What a file may hold though no writer should write it:** the hours of -167 to 167 in the TZ string of version 2; a
  first data block of version 2 or later whose counts lead over it, whatever else it says; other values than 0 and 1 in the
  standard/wall and UT/local indicators, which no answer rests on; a leap second that is not at the end of a month. A
  designation that is not three to six ASCII letters, digits, `+`, or `-` is replaced by the offset in digits, such as
  `-10` or `+0530`.
- **Local time a file leaves open is UT with the designation `-00`**: from the last transition on in a file without a TZ
  string, which is every file of version 1 with transitions, and wherever the file says `-00` itself.
- **Leap seconds are taken out.** A file that counts them, such as those of `right/`, gives the same answers as one that
  does not, since a `DateTime` has none. A table that has expired goes on without further leap seconds.
- **A TZ string is one of POSIX**, with the hours of a time from -167 to 167. A number may have any count of digits.
  Daylight saving time without its two dates, as in `EST5EDT`, is refused, since POSIX leaves the dates open, and so is a
  text that starts with `:`. Where the two dates of a year fall on one instant, standard time holds from it on; POSIX
  leaves that case open, and no zone of the database has it.
- **No lookup by name**, no list of names, no text of local time but `Display`, and no arithmetic on local time.
- **The work of an answer.** `period_at` and `to_local` search the changes of a file by halves. `instants_of` and
  `latest_local_before` walk over the changes of about two days, a step or two in every zone of the database; a hostile
  file can put all its changes there, and the limit of the length bounds how many it has.

## License

Apache License 2.0, see [LICENSE](LICENSE).
