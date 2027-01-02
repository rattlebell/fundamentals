# @rattlebell/argon2

Password hashing with Argon2 of [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106): Argon2id, and Argon2i and Argon2d
beside it. `hash` makes a hash from a password and a salt, `verify` checks a password against a stored hash, and
`needs_rehash` says when a stored one was made with weaker parameters. A stored hash is the PHC string
`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<tag>`, read strictly and under limits, so a forged string asks for no unbounded
memory. No input aborts, and no function does IO.

The code is not audited.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`: `Rfc9106.antt` is a
definition of Argon2 written from the RFC, `Phc.antt` one of the PHC string.

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `derive` returns exactly the output RFC 9106 defines for the algorithm, the parameters, the password, the salt, the
  secret, and the associated data, with as many bytes as asked for.
- `hash` returns its algorithm, its parameters, the salt, and exactly the tag of 32 bytes that the RFC defines for them.
- `verify` compares the stored tag with exactly the one that the RFC defines for the password: `Ok(())` says that they
  are equal, `Mismatch` that they differ. So it never answers `Mismatch` to what `hash` made with the same password and
  the same secret, also where the hash was made under another algorithm or other parameters.
- `needs_rehash` returns true exactly for another algorithm, less memory, fewer passes, or a tag of less than 32 bytes.
- `to_phc_string` writes exactly the string of the hash, 198 bytes at most, and no two hashes have the same string.
- `parse` and `parse_with` take exactly the strings that `to_phc_string` writes, up to the limits, and read back the hash
  that was written. For any other text the error is the first fault from left to right.
- Every `Params` has 1 to 255 lanes, at least 8 KiB of memory for each of them, and at least 1 pass. `Params::new` takes
  exactly those, and names the first fault of any others: the lanes, then the memory, then the passes.
- The other refusals are exact too, with the length in the error: a salt outside of 8 to 48 bytes in `hash`, an output
  outside of 4 to 2^32 - 1 bytes in `derive`, a secret outside of 1 to 2^32 - 1 bytes in `with_secret`, and an input of
  more than 2^32 - 1 bytes.
- `Params::new`, `parse`, and `parse_with` have one result for each input, and so have `hash`, `verify`, and `derive`
  unless the allocator refuses memory. `OutOfMemory` then names the bytes of the whole memory, or in `derive` those of
  the output.
- `Display` of the errors writes exactly their text for a plain `{}`, and fails only when its writer does.

In a contract, an `Argon2` is its algorithm, its parameters, and its secret, and a `PasswordHash` is what its string
stores. `lemmas/Laws.antt` holds what follows from the contracts for the proofs of a caller, who imports it from
`Rattle.rattlebell__argon2.specs.Lemmas.Laws`.

Not proven: that the specs say what the RFC says, which a reader has to compare; that the memory suffices, or that the
allocator did refuse it when a function answers `OutOfMemory`, which the contracts allow for every input without another
fault; anything about timing; and the text `Display` writes for a hole with options such as `{:>60}`, or `Debug` writes.

## Example

```rust
use rattlebell__argon2::{Argon2, HashError, PasswordHash, VerifyError};

/// The string to store for a new password.
fn register(password: &str, salt: &[u8; 16]) -> Result<String, HashError> {
    let hash = Argon2::default().hash(password.as_bytes(), salt)?;
    Ok(hash.to_phc_string())
}

/// `Ok` for the right password: `Ok(true)` when it is time to `register` it anew.
fn login(password: &str, stored: &PasswordHash) -> Result<bool, VerifyError> {
    let argon2 = Argon2::default();
    argon2.verify(password.as_bytes(), stored)?;
    Ok(argon2.needs_rehash(stored))
}

// In a program, 16 new bytes from a secure random source for each hash.
let salt = [7; 16];
let text = register("hunter2", &salt).unwrap();
let stored = PasswordHash::parse(&text).unwrap();
assert_eq!(login("hunter2", &stored), Ok(false));
assert_eq!(login("hunter3", &stored), Err(VerifyError::Mismatch));
```

## The defaults

`Argon2::default()` is Argon2id with 19456 KiB (19 MiB) of memory, 2 passes, and 1 lane: the minimum the
[OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
recommends. OWASP says not to use these values with Argon2i. RFC 9106, section 4, recommends more where the machine
bears it: 2 GiB with 1 pass, or 64 MiB with 3 passes, each with 4 lanes. Raise the parameters as far as a login may
cost; `needs_rehash` then finds the older hashes.

## What the caller brings

- **The salt**, from a cryptographically secure random source, new for each hash. RFC 9106 advises 16 bytes. The
  generator of [`@rattlebell/rand`](../rand) is predictable by design, so it gives no salt.
- **The secret**, if there is one: a key of the server, also called a pepper, kept apart from the stored hashes.

## API

- `Argon2`: how passwords are hashed, with `Clone` and `Default`.
  - `Argon2::new(algorithm: Algorithm, params: Params) -> Argon2`: other parameters than the default, without a secret.
  - `with_secret(self, secret: &[u8]) -> Result<Argon2, SecretLengthError>`: the same with a secret of at least 1 byte.
  - `hash(&self, password: &[u8], salt: &[u8]) -> Result<PasswordHash, HashError>`: a hash with a tag of 32 bytes; the
    salt has 8 to 48 bytes.
  - `verify(&self, password: &[u8], stored: &PasswordHash) -> Result<(), VerifyError>`: `Ok(())` for the right password.
    The algorithm, the parameters, and the salt are those of `stored`, the secret is that of `self`.
  - `needs_rehash(&self, stored: &PasswordHash) -> bool`: whether `stored` has another algorithm, less memory, fewer
    passes, or a shorter tag than `hash` would give it. The number of lanes does not count, since it changes how the
    memory is cut and not the work.
  - `derive(&self, password: &[u8], salt: &[u8], associated_data: &[u8], output_len: usize) -> Result<Vec<u8>, DeriveError>`:
    the raw output of the RFC, 4 to 2^32 - 1 bytes, for a key from a password or for another protocol. It takes a salt
    of any length.
- `Algorithm`: `Argon2d`, `Argon2i`, `Argon2id`.
- `Params`: the cost of a hash.
  - `Params::new(memory_kib: u32, passes: u32, lanes: u32) -> Result<Params, ParamsError>`: at least 8 KiB per lane, at
    least 1 pass, and 1 to 255 lanes.
  - `memory_kib()`, `passes()`, `lanes()`.
- `PasswordHash`: a hash with its algorithm, parameters, and salt, with `Clone`.
  - `PasswordHash::parse(text: &str) -> Result<PasswordHash, ParseError>`: reads a PHC string under `Limits::default()`.
  - `PasswordHash::parse_with(text: &str, limits: Limits) -> Result<PasswordHash, ParseError>`: the same under other
    limits.
  - `to_phc_string(&self) -> String`: the string to store, 198 bytes at most.
  - `algorithm()`, `params()`.
- `Limits`: the most a string may ask for, 131072 KiB (128 MiB) and 10 passes by default.
  - `with_max_memory_kib(self, memory_kib: u32) -> Limits`, `with_max_passes(self, passes: u32) -> Limits`,
    `max_memory_kib()`, `max_passes()`.
- The errors:
  - `ParamsError`: `Memory { memory_kib, minimum }`, `Passes`, `Lanes { lanes }`.
  - `SecretLengthError { length }`.
  - `HashError`: `SaltLength { length }`, `Compute(ComputeError)`.
  - `VerifyError`: `Mismatch`, `Compute(ComputeError)`.
  - `DeriveError`: `OutputLength { length }`, `Compute(ComputeError)`.
  - `ComputeError`: `InputTooLong { length }` above 2^32 - 1 bytes, `OutOfMemory { bytes }` when the allocator refuses.
  - `ParseError`: `TooLong { length }`, `FieldCount`, `UnknownAlgorithm`, `UnsupportedVersion`, `InvalidParams`,
    `ParamsOutOfRange(ParamsError)`, `MemoryLimit { memory_kib, limit }`, `PassesLimit { passes, limit }`,
    `InvalidSalt`, `InvalidTag`.

`Argon2` may hold a secret, and `PasswordHash` lets whoever has it test guesses of the password, so neither has `Debug`,
a comparison, or `Hash`; `PasswordHash` has no `Display` either, and `to_phc_string` writes it. `Algorithm`, `Params`,
`Limits`, and the errors have `Debug` and the lawful `Eq`, `Ord`, and `Hash`, and the errors have `Display`.

## Limits

- **The cost of a login is the cost in the stored string.** `verify` spends the memory and the passes the string names.
  `parse` refuses more than the default limits, and hashes made above them need `parse_with`. How many hashes run at
  once is for the caller to bound.
- **One form of the string.** The parser takes exactly what `to_phc_string` writes: version 19, `m`, `t`, `p` in this
  order without leading zeros, a salt of 8 to 48 bytes, and a tag of 12 to 64 bytes, both in base64 without padding.
  It refuses the strings of version 16, the one before RFC 9106, those that name no version, and the parameters `keyid`
  and `data`.
- **The string does not record a secret** or that there was one. Under another secret `verify` answers `Mismatch`, so
  changing the secret needs the old one until every hash is made anew.
- **The lanes run one after another**, so more of them save no time. There are 255 at most, as in the PHC string, where
  RFC 9106 allows 2^24 - 1.
- **Timing.** Rattle proves nothing about timing, and no build can promise what the compiled code does, so nothing here
  is a proof against a timing side channel. `verify` reads every byte of the tag and decides once at the end. Argon2d
  by its design, and Argon2id after the first half of its first pass, read the memory at places that depend on the
  password. Reading and writing the string runs base64, whose steps depend on the bytes of the salt and the tag.
- **Nothing is erased.** The password, the secret, and the memory of a hash stay in freed memory until it is reused.

## License

Apache License 2.0, see [LICENSE](LICENSE).
