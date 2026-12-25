# @rattlebell/cron

Cron expressions and the runs they name in a time zone: five fields, six with the seconds, or a shorthand such as
`@daily`, read in the grammar of Vixie cron, and the next and the previous run around an instant, with a defined run at
each clock change. The caller brings the clock and the zone and starts the job itself. Bad input is an `Err`, never a
panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `Schedule::parse` returns the one result that `specs/Expression.antt` gives a text: the values that each field names,
  how the two days join, and whether the second, the minute, or the hour starts with `*`; or the first fault, with its
  index where it lies in a field.
- Every `Schedule` names values within the range of each field alone.
- `next_after` returns the first run after `instant`, and `None` only where none lies less than 400 years later.
  `previous_before` returns the last run before `instant`, and `None` only where none lies up to 400 years earlier. The
  400 years count from the whole second of `instant`. Both read the one set of runs that `specs/Runs.antt` defines,
  clock changes included.
- `Display` of `ParseError`, `Field`, and `Fault` writes exactly its text for a plain `{}`, and fails only when its
  writer does.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, to import from
`Rattle.rattlebell__cron.specs.Lemmas.Laws`:

- `next_after` and `previous_before` have one right result for each input, and each run is a whole second.
- No run lies between an instant and its next run, so from a run `previous_before` of `next_after` leads back to it.
- A fixed schedule runs at most once for each local time, also for one that the clock shows twice.
- Where `next_after` finds none, there is no later run at all, however far: for an `instant` from three days after the
  last change that the file of the zone lists, in whose second no run lies.
- Each shorthand reads as the five fields that it stands for.

Not proven: that `specs/` says what the manual of Vixie cron asks, which a reader has to compare; the bounds on work and
memory below; the text `Display` writes for a hole with options such as `{:>30}`; and the text `Debug` writes.

## Example

```rust
use rattlebell__cron::{Fault, Field, ParseError, Schedule};
use rattlebell__datetime::parse_rfc3339;
use rattlebell__timezone::TimeZone;

let berlin = TimeZone::from_tz_string("CET-1CEST,M3.5.0,M10.5.0/3").unwrap();
let schedule = Schedule::parse("30 2 * * mon-fri").unwrap();
let saturday = parse_rfc3339("2026-12-19T12:00:00Z").unwrap();
let monday = schedule.next_after(saturday, &berlin).unwrap();
assert_eq!(monday.to_string(), "2026-12-21T01:30:00Z");
let friday = schedule.previous_before(saturday, &berlin).unwrap();
assert_eq!(friday.to_string(), "2026-12-18T01:30:00Z");

// On 29 March 2026 the clock goes from 02:00 to 03:00, so the job runs at the change.
let daily = Schedule::parse("30 2 * * *").unwrap();
let midnight = parse_rfc3339("2026-03-29T00:00:00Z").unwrap();
assert_eq!(daily.next_after(midnight, &berlin).unwrap().to_string(), "2026-03-29T01:00:00Z");

let fault = Fault::OutOfRange { min: 0, max: 23 };
assert_eq!(Schedule::parse("0 24 * * *"), Err(ParseError::Field { field: Field::Hour, index: 2, fault }));
```

## API

- `Schedule`, with the lawful `Eq`, `Ord`, and `Hash`. Two schedules are equal when their fields hold the same values
  and take a clock change and the two days in the same way, so `@daily` equals `0 0 * * *`, and `*` differs from `0-59`
  as the minute. The order is one for sorted collections and says nothing about time:
  - `Schedule::parse(expression: &str) -> Result<Schedule, ParseError>`.
  - `next_after(&self, instant: DateTime, zone: &TimeZone) -> Option<DateTime>`: the first run after `instant`, not at
    it.
  - `previous_before(&self, instant: DateTime, zone: &TimeZone) -> Option<DateTime>`: the last run before `instant`, not
    at it. Both read the same set of runs.
- `ParseError`: `FieldCount { count }`, `UnknownShorthand`, or `Field { field, index, fault }`, the first fault from the
  start, with its byte index in the expression.
- `Field`: `Second`, `Minute`, `Hour`, `DayOfMonth`, `Month`, `DayOfWeek`.
- `Fault`: `UnexpectedByte { byte }`, `MissingValue`, `OutOfRange { min, max }`, `UnknownName`, `BackwardRange`,
  `ZeroStep`, `StepAfterValue`.

`ParseError`, `Field`, and `Fault` have `Display` and the lawful `Eq`, `Ord`, and `Hash`. `DateTime` is that of
`rattlebell__datetime`, and `TimeZone` that of `rattlebell__timezone`.

## The expression

Five fields, or six with the second first; five mean the second 0. Spaces and tabs separate them.

| Field            | Values                                         |
| ---------------- | ---------------------------------------------- |
| second           | 0 to 59                                        |
| minute           | 0 to 59                                        |
| hour             | 0 to 23                                        |
| day of the month | 1 to 31                                        |
| month            | 1 to 12, or `jan` to `dec`                     |
| day of the week  | 0 to 7, or `sun` to `sat`; 0 and 7 are Sunday  |

A field is a list of items joined by `,`. An item is `*`, a value, or a range such as `8-11`; `*` and a range take a
step, such as `*/15` or `8-18/2`. A step beyond the range leaves its first value, as in cronie: `*/90` as the minute is
the minute 0, and no run every 90 minutes. A name has three letters in any case and stands wherever a value does. A
range of weekdays may end on Sunday: `fri-sun` and `5-0` are `5-7`.

The shorthands, in lower case, are `@yearly` and `@annually` (`0 0 1 1 *`), `@monthly` (`0 0 1 * *`), `@weekly`
(`0 0 * * 0`), `@daily` and `@midnight` (`0 0 * * *`), and `@hourly` (`0 * * * *`).

### The two days

The day of the month and the day of the week join as in Vixie cron. When one of the two fields starts with `*`, a day
has to meet both; else one of them is enough:

- `0 0 13 * fri` runs on every 13th and on every Friday.
- `0 0 * * fri` runs on Fridays, and `0 0 */2 * mon` on the odd days that are Mondays.

Only the first character counts: `*,1` starts with `*`, while `1,*` and `1-31` do not.

### Clock changes

What a run does where the clock of the zone is changed depends on how the second, the minute, and the hour start:

- With a `*` at the start of one of them, it is a **wildcard** schedule, such as `*/30 * * * *` or `@hourly`. It runs at
  each instant whose local time matches.
- Else it is a **fixed** schedule, such as `30 2 * * *`. It runs once for each local time that matches: at the instant
  the clock first reaches or passes it.

In Europe/Berlin, the clock went from 02:00 to 03:00 on 29 March 2026 and from 03:00 back to 02:00 on 25 October 2026:

| Schedule               | 29 March, 02:00 to 03:00 skipped             | 25 October, 02:00 to 03:00 twice        |
| ---------------------- | -------------------------------------------- | --------------------------------------- |
| fixed, `30 2 * * *`    | one run at the change, 03:00 CEST            | one run, the first time, 02:30 CEST     |
| fixed, `0,30 2 * * *`  | one run at the change for both times         | one run each, 02:00 CEST and 02:30 CEST |
| wildcard, `30 * * * *` | no run for 02:30: 01:30 CET, then 03:30 CEST | two runs, 02:30 CEST and 02:30 CET      |

Vixie cron takes the same two kinds apart, but only for a jump of the clock of up to 3 hours. After a longer one it
catches nothing up. Here the rule holds for a change of any length, such as the whole day Samoa skipped in 2011.

## Limits and what it refuses

- **No clock, no job.** The caller passes the instant, such as from `SystemTime::now()`, waits for the run, and starts
  the job. A caller that keeps the instant of the last run and asks for the one after it misses none.
- **The search ends after 400 years,** when the calendar and every rule of a zone repeat with the same weekdays. A
  schedule with no run, such as `0 0 30 2 *`, is taken and answers `None`. So does a search that leaves the years 0000
  to 9999.
- **Whole seconds.** Each run lies on one.
- **No step after a single value.** `5/15` is `Fault::StepAfterValue`: Vixie cron refuses it, and other programs read it
  as `5-59/15`, so write that.
- **No range that ends before it starts,** such as `22-2`, which is `22-23,0-2`.
- **No step of 0,** which names no value.
- **No `@reboot` and no other shorthand.** `@reboot` names no time, and `@every` counts from the start of a program.
- **None of the marks of other programs:** `?`, `L`, `W`, `#`, `H`, `~`, and `$` for the last day of the month, and no
  field for the year.
- **The work of a parse is linear** in the length of the expression, numbers of any length are taken without overflow,
  and a `Schedule` has one size, so a hostile expression costs no more.

## License

Apache License 2.0, see [LICENSE](LICENSE).
