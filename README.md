# fundamentals

The first-party library packages of [rattlebell.com](https://rattlebell.com) for the language Rattle: what a new Rattle
program needs on day one and `std` lacks. Each folder of `packages/` is one package, published under the scope
`rattlebell` as `@rattlebell/<folder>`; its crate name is `rattlebell__<folder>`.

## State

- **Contracts and proofs come package by package.** A package that has them holds the folders `specs/` and `proofs/`,
  and its README says what is proven. The functions of any other package state no contract, so no theorem covers what
  they return, also where `bell check`, the verified build of bell, accepts the package; its README says what that
  means for a caller.
- **Versions start at 0.1.0.** Under 0.x a minor version may break the API.

## Using a version early

bell holds a new version back twice. Your project waives each hold in its root manifest, the `rattlebell.json` you
run `bell install` in.

**Until it is 72 hours old.** To take these packages at once, add this line:

```json
"minimumReleaseAgeExclude": ["rattlebell__*"]
```

**Until the platform accepted it.** rattlebell.com proves each published version itself, and bell installs a version only
once the platform accepted it for the compiler of your project. To take a version the platform has not answered for yet,
add the package with `--unsafe`, which lists it in `unsafeDependencies`:

```sh
bell add @rattlebell/hex --unsafe
```

A package it requires that the platform has not accepted needs an entry of its own, such as sha2 below hmac; the
error of the install names the command. [Platform checks](https://rattlebell.com/docs/platform-checks) says what the
platform checks and what an install takes.

Inside this repository every package reaches the build by path, which names no version of the registry, so neither
hold applies here.

## Layout

| Path                              | What it holds                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `packages/<name>`                 | a package: manifest, `LICENSE`, `README.md`, `src/`, `CHANGELOG.md` from its first release |
| `packages/<name>/specs`           | what the contracts of the package say, in a package that states any                        |
| `packages/<name>/lemmas`          | laws of its specs, of which `Laws.antt` is for the proofs of other packages                |
| `packages/<name>/proofs`          | the proofs of its contracts                                                                |
| `tests`                           | `fundamentals_tests`, the one private test program of every package                        |
| `tests/src/<name>.rt`             | the checks of one package against known answers                                            |
| `scripts/check.sh`                | the check that builds and tests, the same on a machine and in CI                           |
| `scripts/check-verified-build.sh` | the verified build of every package and the test program, the same on a machine and in CI  |
| `scripts/common.sh`               | what the scripts beside it share                                                           |
| `scripts/test-repository.mjs`     | what the tests of the scripts share                                                        |
| `scripts/release`                 | the changelog and the title check of a pull request, with their tests                      |
| `package.json`                    | pins the bell that builds, tests, proves, and publishes, on every machine and in CI        |
| `.tool-versions`                  | pins Node.js and pnpm                                                                      |

The key `rattle` of `tests/rattlebell.json` pins the compiler of the whole repository, a release of the Rattle
Foundation, and `tests/rattlebell.lock` its integrity. `bell toolchain install <release>` in `tests/` renews the pin.
Read "The verified build" in CONTRIBUTING.md again then.

## Checking it on your machine

You need Node.js and pnpm in the versions of `.tool-versions`, and Docker on any machine that is not x86-64 Linux, since
the compiler and the test program run in a container there.
[Where the compiler runs](https://rattlebell.com/docs/building#where-the-compiler-runs) says what the compiler needs of
the machine. bell fetches it with the first build.

```sh
pnpm install --frozen-lockfile
pnpm run check
```

`pnpm-lock.yaml` holds the integrity of bell.

`pnpm run check` is `scripts/check.sh`, whose header says what it holds. `bell test`, which runs `#[test]` functions,
needs a newer compiler than the one pinned here, so the tests are a program: the first failed assertion ends it.

The verified build is a second check:

```sh
scripts/check-verified-build.sh
```

The header of the script says what it runs. It needs what a build needs, and bell fetches the proof kit of the compiler
with the first proof. The comments of the job `verified-build` in `.github/workflows/ci.yml` say what a run takes, and
[Checking](https://rattlebell.com/docs/checking) says what bell answers. The run of CI on your pull request gives the
verdict too.

## Releasing a package

1. On a branch from a freshly fetched `origin/main`, set the version of the release in
   `packages/<name>/rattlebell.json`, which a new package already holds as `0.1.0`, and run
   `node scripts/write-changelog.mjs <name>`. It writes the section of that version into `packages/<name>/CHANGELOG.md`,
   which it creates when missing (see "The title of a pull request" in CONTRIBUTING.md). The first release of a package
   reads one line, `- add the package rattlebell__<name>`, naming every merged pull request of the package the
   changelog takes, since no user had what one of them changed on its own.
2. Merge the branch to `main` through a pull request titled `release(<name>): <version>`.
3. Wait for the run of CI on `main` for that merge to pass. Then tag the merge with `<name>-v<version>`, such as
   `hex-v0.1.0`, and push the tag.
4. `.github/workflows/publish.yml` takes the verdict of that run. For a tag on a commit whose run on `main` has not
   passed, or is still at work, it runs the whole check of CI itself. Then, in the environment `release`, it checks the
   tag with `scripts/check-tag.sh`, which refuses a version without its section in the changelog, and runs
   `bell publish` in the package folder. No token is stored: bell publishes through the trusted publisher of the
   package.

A release of several packages goes through one pull request titled `chore(release): <summary>`, which also raises the
range of each sibling released with them to its new version. The runs of different tags go side by side. Push a sibling
before the packages that depend on it, sha2 before hmac, at most three tags in one push, since GitHub starts no run for
a push of more. A publish refuses a dependency with no published version in its range, so when the job `publish` of a
package came before its sibling was published, run that failed job again.

## What the owner sets up

- On rattlebell.com, once per package: a trusted publisher of the package that names the repository
  `rattlebell/fundamentals`, the workflow `publish.yml`, and the environment `release`.
- On GitHub, once for the repository: the environment `release`, guarded by a required reviewer.

## License

Apache License 2.0, see [LICENSE](LICENSE). Each package carries its own copy.
