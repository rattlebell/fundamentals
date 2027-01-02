# Contributing

Each package follows the rules below. They exist so that every package can take its proofs without a change of
shape. `docs/GUIDE.md` of the Rattle repository and the README of its Rust dialect
(`tests/dialect/README.md`) explain the terms.

## The rules of a package

1. **A plain Rattle root, the code in dialect modules.** `src/lib.rt` is plain Rattle and holds only the crate doc,
   `mod` lines, `pub use` lines, and `#![total]` once every function of the package is proven total. Every other module
   starts with `#![dialect(Rust)]`. A plain root keeps the crate confined, so it can do no IO; the dialect keeps
   overflow, index, and cast checked at run time, which leaves no proof goal in a function that is not total. No
   function is marked `#[unconfined]`. Without `#![total]` a function is partial, and the package README says in one
   line which of the two its functions are.
2. **Lawful traits on every public type.** In the dialect, the names `PartialEq`, `Eq`, `PartialOrd`, `Ord`, and
   `Hash` stand for the loose traits, which meet no lawful bound. `std::lang::rust::native` holds the lawful traits of
   the same names: import them from there, so that a derive gives the lawful ones, and write no impl of them by hand,
   since a handwritten lawful impl owes a proof. No loose collection (the dialect's `HashMap`, `BTreeMap`, sets, heap)
   is part of a public type. A type derives fewer of them only where the compiler takes no lawful derive, such as for a
   type that holds an `f64`, or where the derived impl would be wrong for the type, such as the order of a type that
   holds a float by its bits, which is no order of numbers, or the comparison and the hash of a type that holds a
   secret, which has no `Debug` either; the package README names which and why.
3. **No `unsafe`, no dependency outside `std` and sibling packages, and bad input is an `Err`** of an error type of
   the package, never a panic: an enum, or a struct where every fault has the same fields, with a kind once it has
   more than one fault. A parser bounds its work against hostile input.
4. **Tests live in `tests/src/<name>.rt`**, outside the package folder, since a pack takes every allowed file below
   it. The root of the test program, `tests/src/main.rt`, names no dialect, and each module it names starts with
   `#![dialect(Rust)]`, except `lawful.rt`, which is plain Rattle. A file below such a module is in its dialect, unless
   it names another, as `serialize/plain.rt` does. The `pub fn run()` of the module checks known answers from the RFC or
   the standard of the format, and calls `holds_laws` of `tests/src/lawful.rt` with each public type that derives every
   lawful trait, so the build refuses a type that is only loose. A type that derives fewer of them under rule 2 takes
   the helper of each trait it derives instead; `holds_equality_laws` is that of `Eq` and `Hash` in one, and a type with
   only one value takes `holds_laws_of_one_value`. What takes its bytes in parts goes through `same_however_cut` of
   `tests/src/splits.rt`, or through `check_splits_and_forks` of it when it is a `Clone` that answers only at its end,
   such as a hash. A check of a tag refuses each of the `wrong_tags` of `tests/src/tags.rt`.
5. **No `proof` key in a manifest**, also not in a package with proofs. The key is only the word of the publisher, which
   the registry does not verify, while the platform checks each version itself, as "Using a version early" in the README
   says. What a package proves stands in its README.
6. **No `minimumReleaseAgeExclude` in any manifest.** bell reads it only in the root project of an install, so in a
   package it does nothing. The README shows the line a project of a user adds.

Every public item has a doc comment. A package that depends on a sibling takes it by path and by version, such as
`{ "path": "../sha2", "version": "^0.1.0" }`, since a publish needs the version.

## Contracts and proofs

A package may state contracts, and `bell check` then proves them. `packages/base64` is the example. Each part has its
place:

- `src/`: the contract of a function stands between its signature and its body, as `requires` and `ensures`, also in a
  module of the Rust dialect. The contract of a public function is part of the public surface of the package, and so are
  the specs it names.
- `specs/`: the words the contracts are written in. A spec stands apart from the code: it follows the RFC or the
  standard of the format, and names no function and no constant of the package, since it would change along with a fault
  there. `specs/Lib.antt` exports what a contract writes as `specs.<name>`. A word that only the contract of a private
  function writes stands last there, under a comment that says so, since it may change with that function.
- `lemmas/`: `Laws.antt` holds what follows from the specs, for the proofs of other packages to import. Any other file
  there serves the proofs of the package alone, and a comment in `specs/Lemmas.antt`, which lists them all, says so.
- `proofs/`: the loop invariants in `Invariants.antt`, and an answer to each goal the tactic leaves open. `Lib.antt`
  names the default tactic, without which no contract of the dialect is proven. No other package names these files, so
  they may change freely.

The test program is one crate too: the specs and the proofs of a test stand in `tests/specs/` and `tests/proofs/`, in a
file with the name of the module of the test, as `SerializeFormat.antt` for `serialize::format`.

No proof takes an axiom. Before a contract is merged, plant a fault in the code or in the contract and see that
`bell check` answers `refused`, be it for a goal left open or for a written proof that the fault breaks. The README of
the package says what is proven, in words a caller reads without the specs.

## The verified build

CI holds every package and the test program to `bell check`, the verified build of bell. "Checking it on your machine"
in the README says how to run it.

It proves the test program as one, in memory that grows with it. The job `verified-build` in `.github/workflows/ci.yml`
says what a run takes and what it may take; a program that outgrows that is split.

The verified build fails at each form below, and `bell build` takes each but the contract of a macro. It calls the crate
refused, or uncheckable where the form says so, which means that the proof system cannot judge it. So the list also says
what no contract can state. It is the one home of these limits: code that takes its shape from one of them points here
and does not name the limit itself. Each was measured with a small program under the bell and the compiler this
repository pins, and whoever raises one of the two measures them again. The quotes are what the log of the build says.

- **A text or a byte string over 65,536 bytes, and a table with too many entries**: "no proof can be generated yet for
  so long a string, constant or static". A table of 8,193 texts passes; one of 16,385 texts does not, nor one of 65,537
  numbers. Cut it into parts, as `tests/src/x25519/wycheproof.rt` does.
- **A table of more than 8 texts with a long one among them**: "no proof can be generated yet for a constant or a static
  with an invariant, whose value is recursive, very large or not just its fields". Texts of 8,192 bytes pass in such a
  table and texts of 16,384 do not; up to 8 texts, each may have the 65,536 bytes. Spread them over several constants,
  as `tests/src/x509/limbo_certificates.rt` does.
- **A derive of a lawful trait for a type that recurs through a generic type** other than `Box`, `Vec`, and `Option`,
  such as a `Value` that holds an `Entries<Value>`: "proofs can't derive this for a type that recurs through more than
  `Box`, `Vec`, `Option`, arrays and pairs". Let the type hold a `Vec` of its own, as `Object` in
  `packages/json/src/object.rt` does.
- **An impl of a trait whose method has a `spec`, such as `Digest` of `packages/sha2`, in a crate whose root is in the
  Rust dialect**: "a `spec` takes the place of every other clause and mark, its crate's and its impls' too", also in a
  crate without `#![total]`. Keep the root plain and let each module name the dialect, as `tests/src/main.rt` does.
- **A `total_if` or a `panics_only_if` on a method that a trait leaves to its impls**: "a trait's method can't say when
  it ends or panics unless it is `final`; say so on each impl's method". A trait that demands an end and no panic of
  each impl says both in a `spec`, as `Aead` of `packages/aead` does.
- **A call from `#[total]` code of a function whose `total_if` and `panics_only_if` name code of its caller, such as
  `Reader::read_optional_field` of `packages/der`, in a project without `proofs/Lib.antt`**: it leaves goals that the
  default tactic closes. `bell prove --default-tactic` writes `proofs/Lib.antt`, which names that tactic. A call from
  code that promises nothing leaves none, and neither does a call of a function that states `total_if { ⊤ }` and
  `panics_only_if { ⊥ }`. The package that declares such a function needs the tactic too. Where a clause splits into
  cases by `elim`, the tactic can leave a goal of one case open, which then takes a written proof, as the last two in
  `packages/der/proofs/Reading.antt`.
- **A closure in a function with a type parameter that says when it ends and when it panics**, such as one that `map` or
  `any` runs: the function "has goals that its tactic doesn't prove", one that the call with the closure ends and one
  that it does not panic, also under the default tactic. Write a `match` in place of `map`, as `end_reading` in
  `packages/websocket/src/connection.rt` does, or move the closure into a function without a type parameter, such
  as `has_token` in `packages/websocket/src/headers.rt`.
- **Code around a trait whose method has a `spec`, such as `Aead`, that misses one of these**, whatever the root of its
  crate is:
  - In a crate with `#![total]`, each method of an impl of it is marked `#[partial]`: "under `#![total]`, add
    `#[partial]`". The mark takes nothing from the contract, whose `spec` still says that the method ends.
  - An impl of it and a call of such a method leave a goal for the default tactic too, so the project needs the same
    `proofs/Lib.antt`.
  - A function generic over it that promises to end and never to panic states `total_if { ⊤ }` and
    `panics_only_if { ⊥ }` where it hands each value of the type on. One that lets a value go out of scope runs its
    `Drop`, of which the trait can promise nothing, so for an `A: Aead` it states
    `total_if { (state : _) → A-Drop.drop-total_if this-call state }` and
    `panics_only_if { (state : _) × A-Drop.drop-allows this-call state panic }`.
- **A trait's method with a `spec` passed as a function**, such as `H::update`: "no proof can be generated yet for
  passing something that may have a `requires` as `Unconditional`". Pass a closure that calls it, as
  `tests/src/sha2.rt` does.
- **A trait's method with a type parameter of its own, such as `serialize<K: Sink>` of `packages/serialize`, with one of
  these**:
  - A `spec`, on the method itself or on a method of the trait in its bound: the crate is uncheckable, "since it uses
    what the proof system does not check: language-feature". So no trait can demand an end and no panic of such a method,
    and none of the methods of `Sink` has a `spec` either.
  - A predicate as a ghost member of the trait in its bound: "each ghost member of a bound on a trait's generic method
    has to be data or a law". State a function, as `takes` of `Sink`.
- **A contract, a ghost member, or a mark that a macro of one package writes into another**: "this macro can't write a
  contract here". So the impl of a derive has the defaults of the ghost members of its trait, or what the crate that
  calls the macro gives for them in its `specs/Impls.antt`, as `packages/sha1` does.
- **`include_str!`**: the crate is uncheckable, "since it uses what the proof system does not check: include". Keep the
  text in the source, as the rows `tests/src/vectors.rt` reads.

## The title of a pull request

The changelog of each package is written from the titles of the pull requests merged to `main` whose scope names the
package, so every title is a Conventional Commit with exactly one scope, which
`.github/workflows/pull-request-title.yml` checks: `<type>(<scope>): <summary>`, all in lower case but the summary,
with a `!` before the colon for a breaking change, such as `fix(hex): refuse an odd count of digits`. A pull request is
merged with a merge commit, since the changelog reads the title from the merge commit `Merge pull request #<n>`: one
merged by squash or by rebase gives no entry.

- `scripts/release/pull-request-title.mjs` names the types, and `scripts/release/changelog.mjs` the types the changelog
  takes and the group of each.
- The summary holds none of the marks `summaryMarkupMarks` in `scripts/release/pull-request-title.mjs` lists, also not
  inside backticks, since the changelog shows it as Markdown.
- The scope is the name of the package, its folder under `packages/`, when a user of that package notices the change,
  wherever its code lies. Else it is the part the change works on, such as `ci`, `release`, or `tests`.
- A change that the users of several packages notice gets a pull request of its own per package, since a title has one
  scope.

## Adding a package

A package is the parts below. `scripts/check.sh` holds those its header names; the review of its pull request holds the
rest. Beside them, the verified build has to accept the package: see "The verified build" above.

- `packages/<name>/`, where `rattlebell__<name>` is a package name bell takes, which `scripts/check.sh` checks, with
  `rattlebell.json` (name `rattlebell__<name>`, version `0.1.0`, license `Apache-2.0`, the repository, keywords),
  `LICENSE` with the bytes of the root `LICENSE`, `README.md`, and `src/lib.rt`.
- In `tests/rattlebell.json`, the dependency `"rattlebell__<name>": { "path": "../packages/<name>" }`, then
  `bell install` in `tests/` to renew the lock.
- In `tests/src/main.rt`, the line `mod <name>;` and, in `main`, the call `<name>::run();` on a line of its own, and
  the module `tests/src/<name>.rt`.

## The smallest example

`packages/hex` with `tests/src/hex.rt` is the smallest package that follows every rule, and the build checks it.
