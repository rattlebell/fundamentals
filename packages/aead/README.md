# @rattlebell/aead

Authenticated encryption with associated data: ChaCha20-Poly1305 of RFC 8439, and AES-128-GCM and AES-256-GCM of NIST
SP 800-38D, behind one trait `Aead`. `seal` encrypts a message and adds a tag; `open` checks the tag and only then
decrypts. No input aborts, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`, definitions written from
RFC 8439, NIST SP 800-38D, and FIPS 197:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `seal` answers exactly the ciphertext and the tag its standard defines for the key, the nonce, the associated data,
  and the plaintext. Over the limit of the algorithm, and only there, it answers `MessageTooLong` with the length and
  the limit.
- `open` answers a plaintext exactly when `seal` makes the message of that plaintext, and `OpenError` for every other
  message. So it gives one result for one input.
- `clone()` answers an equal state, which seals and opens as its original does.
- All of this holds for every implementation of `Aead`, with the algorithm it names. The trait demands it, so a function
  generic over `Aead` can promise the same.
- `Display` of both errors writes exactly their text for a plain `{}`, and fails only when its writer does.

Not proven: that the specs say what the standards say, which a reader has to compare; that nobody forges a message or
reads one without the key; anything about timing; the text `Display` writes for a hole with options such as `{:>60}`,
and the text `Debug` writes; and that the memory suffices.

### For the proofs of a caller

- In a contract, a state of the package is its key. `Aead` names what a function generic over `A: Aead` rests on:
  `A-Aead.algorithm` is the algorithm, in whose words `seal` and `open` answer, and `A-Aead.keyed key` the state that
  `new` makes. `clone_is_equal`, `clone_ends`, and `clone_never_panics` say what `clone()` does.
- `Rattle.rattlebell__aead.specs.Lemmas.Laws` holds what follows for every algorithm: whatever `seal` wrote opens to its
  plaintext (`round_trip`), one message opens to one result, the error included (`opened_once`), a sealed message is 16
  bytes longer than its plaintext (`length-sealed`), no two plaintexts seal to one message (`one_plaintext`), and a
  message with another tag does not open (`another_tag`).
- The default tactic does not find `opened_once` by itself. A proof about two calls of `open` names it, with what the
  calls promise: `opened_once _ _ _ _ _ _ _ known.open.ensures.value known.open-2.ensures.value`.
- A generic function that hands each state on states `total_if { ⊤ }` and `panics_only_if { ⊥ }`. One that lets a state
  go out of scope runs its `Drop`, of which the trait can promise nothing, so it states
  `total_if { (state : _) → A-Drop.drop-total_if this-call state }` and
  `panics_only_if { (state : _) × A-Drop.drop-allows this-call state panic }`.
- A call of `new`, `seal`, or `open` leaves a goal that the default tactic closes. A project without `proofs/Lib.antt`
  runs `bell prove --default-tactic` once to get it. None of the three can be passed for an `F: Fn(…)`: write a closure
  that calls it. "The verified build" in CONTRIBUTING.md has more on both.

### Another implementation

- An implementation of `Aead` outside this package gives `algorithm` and `keyed`, and proves the three members about
  `clone()`. `bell check` refuses one that may panic, run for ever, or answer anything but what its algorithm gives.
- With a derived `Clone` over a state of this package, the three proofs are `tt`, `λ _ _. tt`, and
  `λ _ _ never. never.lower`. They are the same for a `clone()` written by hand that is `#[total]` and whose impl gives
  `is_clone = { Equal }` and `exact = { always }`, both of `Rattle.core.specs.Traits.Clone`.
- The root of its crate does not say `#![dialect(Rust)]`, or `bell check` refuses the implementation. Each module says it
  at its own head instead. If the root says `#![total]`, each method of the implementation is marked `#[partial]`.

## Example

A value encrypted for a row of a table, with its nonce stored in front. The caller brings the key and the nonce; see
[Choosing a nonce](#choosing-a-nonce).

```rust
use rattlebell__aead::{Aead, Aes256Gcm, OpenError, NONCE_LEN};

fn decrypt(state: &Aes256Gcm, place: &[u8], stored: &[u8]) -> Result<Vec<u8>, OpenError> {
    let Some((nonce, sealed)) = stored.split_first_chunk::<NONCE_LEN>() else {
        return Err(OpenError);
    };
    state.open(nonce, place, sealed)
}

// In a program, the key comes from a random generator and the nonce from a counter.
let key = [7; 32];
let nonce = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];

let state = Aes256Gcm::new(&key);
let place = b"users/42/email";
let mut stored = nonce.to_vec();
stored.extend_from_slice(&state.seal(&nonce, place, b"ada@example.com").unwrap());

assert_eq!(decrypt(&state, place, &stored), Ok(b"ada@example.com".to_vec()));
assert_eq!(decrypt(&state, b"users/43/email", &stored), Err(OpenError));
```

## API

- `trait Aead: Clone`: an algorithm as a state keyed once for any number of messages.
  - `type Key`: `[u8; 16]` or `[u8; 32]`, so a key of the wrong length does not compile.
  - `new(key: &Self::Key) -> Self`: keys a state.
  - `seal(&self, nonce: &[u8; NONCE_LEN], associated_data: &[u8], plaintext: &[u8]) -> Result<Vec<u8>,
    MessageTooLong>`: the ciphertext, as long as the plaintext, and then the tag of `TAG_LEN` bytes. The associated
    data is authenticated, not encrypted, and not part of the answer.
  - `open(&self, nonce: &[u8; NONCE_LEN], associated_data: &[u8], sealed: &[u8]) -> Result<Vec<u8>, OpenError>`: the
    plaintext of what `seal` answered for the same nonce and associated data.
- `ChaCha20Poly1305`, with a key of 32 bytes, `Aes128Gcm`, with a key of 16, and `Aes256Gcm`, with a key of 32,
  implement it. Each holds its key or state derived from it, so it has `Clone`, but no `Debug`, no comparison, and no
  `Hash`.
- `NONCE_LEN`, 12, and `TAG_LEN`, 16, are the same for all three.
- `MessageTooLong { length: usize, limit: u64 }`: the error of `seal`, with the length of the plaintext and the longest
  one of the algorithm, both in bytes.
- `OpenError`: the error of `open`, a unit struct. It does not tell why: a wrong key, nonce, associated data, or tag, a
  changed ciphertext, and a message too short to hold a tag all give the same one.

Both errors have `Display` and the lawful `Eq`, `Ord`, and `Hash`.

## Choosing a nonce

**Never seal two messages with the same nonce under one key.** The package cannot notice it, and one repeat breaks more
than the two messages:

- With each algorithm, the two ciphertexts give away the XOR of the two plaintexts. Who knows or guesses one of them
  reads the other.
- With AES-GCM, the two tags give away the authentication key as well, which is the same for every nonce. From then on
  an attacker can forge messages under that key, whatever their nonce.
- With ChaCha20-Poly1305, the two tags give away the one-time authentication key of that nonce, so an attacker can
  forge messages under that nonce.

How to keep them apart:

- **A counter is the best choice.** Write a number that goes up by one with each message into the 12 bytes, and end the
  use of the key before it wraps. The caller keeps the counter, and it must never go back: not after a restart, not
  from a backup, and not in a second process with the same key.
- **Random nonces are safe for a limited count of messages.** Where no counter can be kept, take 12 bytes from a random
  generator fit for cryptography for each message, and seal at most 2^32 messages under one key, the limit of NIST SP
  800-38D, section 8.3. Past it, the chance that two of 96 random bits meet is no longer negligible. Take a new key
  before.
- **Two senders never share a key and a range of nonces.** Use one key per direction of a connection, or let a fixed
  part of the nonce name the sender and count in the rest.
- **The random bytes come from the caller**, for the key too, since the package does no IO.

For a value at rest, store the nonce beside the ciphertext: it is no secret, and `open` needs it. Encrypting a changed
value again takes a new nonce. Put the place of the value into the associated data, such as its table, row, and column.
Then a ciphertext that somebody copies to another place does not open there. The associated data does not tell an older
value of the same place from the current one, unless a version is part of it.

## Limits

- One nonce encrypts at most 274,877,906,880 bytes with ChaCha20-Poly1305 (RFC 8439, section 2.8) and 68,719,476,704
  with AES-GCM (NIST SP 800-38D, section 5.2.1.1). `seal` and `open` check this before any work. No slice reaches the
  limit of NIST for associated data, 2^61 - 1 bytes, so nothing checks that one.
- `open` needs the whole message at once, since it answers no byte of a plaintext before the tag holds. Cut a large
  file into parts, seal each with a nonce of its own, and bind its number, and whether it is the last, by the
  associated data.
- The tag does not commit to the key: somebody who chooses the keys can make one sealed message that opens under two of
  them. Do not take a message that opens as the proof of which key sealed it, such as with keys made from passwords.
- Nonces have 96 bits and tags 128. AES-192, nonces of another length, and shorter tags are not offered.
- The code is written to take the same steps for every key, plaintext, and tag of one length: AES is a circuit of gates
  with no table, GHASH and Poly1305 are integer products and masks, and the tags are compared as one number. The
  lengths are no secret to it. Rattle proves nothing about timing, and no build can promise what the compiled code or
  the processor does, so this is no proof against a timing side channel.
- The code was not audited.
- Keys, the states made from them, and plaintexts are not erased from memory when a value ends.

## License

Apache License 2.0, see [LICENSE](LICENSE).
