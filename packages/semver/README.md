# @rattlebell/semver

Versions of Semantic Versioning 2.0.0 and the version ranges of node-semver 7. `Version::parse` takes exactly the
grammar of semver.org, and `Version` orders by the precedence of section 11. `Range::parse` takes the range grammar
of node-semver 7 without its loose mode, the grammar bell reads a dependency range in, and `Range::matches` answers
as node-semver's `satisfies` does. Bad input is an `Err`, never a panic, and no function does IO.

Its functions are total: `bell check` proves that none panics and that each ends, so a `#[total]` caller can call
them. It also proves what they return:

- `Version::parse` returns a version exactly for the text of a valid version, which is the text `Display` writes for
  it, and names the fault `specs/Reading.antt` states for any other text: the first one, but a missing identifier of
  the prerelease before a number at fault that stands left of it. `cmp_precedence` is `precedence` in
  `specs/Versions.antt`, section 11 written out.
- `Range::parse` returns what `specs/RangeReading.antt` states step by step, `matches` holds exactly when the
  comparators say so, as `satisfies` in `specs/Ranges.antt` does, and `greatest_match` returns the first of the
  greatest matches. The text `Display` writes for a range and for each error is stated in full.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, to import from
`Rattle.rattlebell__semver.specs.Lemmas.Laws`: the precedence is a total order, also with the build metadata as its
last tiebreak, and the contract of `greatest_match` leaves one result for a range and a list of versions.

Not proven, only tested: that these specs agree with node-semver, and the bound on the work of a parse. Nothing yet
says that the text of a range parses back to the same range, what `Display` writes for a hole with options such as
`{:>20}`, or what `Debug` writes.

## Example

```rust
use rattlebell__semver::{Range, Version};

let range = Range::parse("^1.2.3 || >=2.0.0-rc.1 <2.1.0").unwrap();
let versions = [Version::parse("1.4.0").unwrap(), Version::parse("2.0.0-rc.2").unwrap()];
assert!(range.matches(&versions[0]));
assert!(!range.matches(&Version::parse("1.5.0-beta").unwrap()));
assert_eq!(range.greatest_match(&versions), Some(&versions[1]));
assert_eq!(range.to_string(), ">=1.2.3 <2.0.0-0||>=2.0.0-rc.1 <2.1.0");
```

## API

- `Version`, with `Display` and the lawful `Eq`, `Ord`, and `Hash`; `Ord` is the precedence of section 11 with
  the build metadata as the last tiebreak, so that it agrees with `Eq`:
  - `Version::parse(text: &str) -> Result<Version, VersionError>`: the grammar of semver.org, nothing more.
  - `Version::new(major: u64, minor: u64, patch: u64) -> Version`: a release.
  - `major()`, `minor()`, `patch()` as `u64`, `prerelease() -> &[Identifier]`, `build() -> &[String]`.
  - `cmp_precedence(&self, other: &Version) -> Ordering`: section 11 alone, `Equal` for versions that differ only
    in build metadata.
- `Identifier`: `Numeric(u64)` or `Text(String)`, one identifier of a prerelease; a number orders first.
- `VersionError`, each variant with the byte `index` of the fault: `MissingNumber`, `MissingDot`, `LeadingZero`,
  `NumberTooLarge`, `EmptyIdentifier`, and `UnexpectedByte`, which also holds the `byte`.
- `Range`, with the lawful `Eq`, `Ord`, and `Hash`, and `Display` in the normalized form of node-semver's
  `validRange`:
  - `Range::parse(text: &str) -> Result<Range, RangeError>`: comparators (`<`, `<=`, `>`, `>=`, `=`), caret,
    tilde, x-ranges (`1.x`, `1.2.*`, `*`, the empty range), partial versions, hyphen ranges, a space as "and",
    and `||` as "or".
  - `matches(&self, version: &Version) -> bool`: node-semver's `satisfies`; a prerelease matches only a set of
    comparators where one comparator names a prerelease of the same major, minor, and patch.
  - `greatest_match<'a>(&self, versions: &'a [Version]) -> Option<&'a Version>`: node-semver's `maxSatisfying`, the
    first of equal precedence.
- `RangeError`, with the lawful `Eq`, `Ord`, and `Hash`: the `kind` of the fault, `InvalidComparator` or
  `NumberTooLarge` (`RangeErrorKind`), and the `index` and `length` in bytes of the comparator at fault.

## Limits and refusals

- `Version::parse` refuses a leading `v` or `=`, whitespace, a leading zero in a number, an empty identifier,
  and any byte outside the grammar. Numbers are `u64`, so one above 18446744073709551615 is `NumberTooLarge`.
- bell reads a version with node-semver and takes it only as node-semver prints it back
  (`packages/contract/src/versions.ts` of rattlebell/rattlebell). Where the two differ: bell refuses build metadata,
  which this package takes; bell refuses a number above 9007199254740991 and a version longer than 256 characters,
  which this package takes up to `u64::MAX` and at any length. Both refuse the same leading zeros, empty identifiers,
  and characters.
- A range answers as node-semver 7.8.5 with default options: `includePrerelease` and `loose` are not offered.
  Whitespace is what JavaScript's `\s` takes, from tab to U+FEFF; build metadata is dropped wherever it stands; and
  the spaces after an operator are joined as node-semver joins them, so `~ > 1.2` is `~>1.2` and `> = 1.2` is
  refused, as there.
- The empty range `""` is any version, as node-semver's `validRange` reads it; bell's manifest schema refuses an
  empty range before it reads one.
- Where node-semver refuses a range for a limit of its own, this package takes it: a version in a range longer than
  256 characters, such as `1.2.3-` and 260 letters; an identifier in a range longer than 250 characters; a number
  above 9007199254740991, such as `9007199254740992.0.0`; and a bound that a caret, tilde, x-range, or hyphen range
  computes above 9007199254740991, such as the `<9007199254740992.0.0-0` of `^9007199254740991`. Here the limit of
  each number is `u64::MAX`.
- A stray `*` inside a version, which node-semver drops by accident of its regular expressions, is refused here:
  `1.2.3*` and `<*1.2.3` are `1.2.3` for node-semver and an `Err` here.
- The work of a parse is bounded by the length of the text times its logarithm, so a hostile range costs no more.

## License

Apache License 2.0, see [LICENSE](LICENSE).
