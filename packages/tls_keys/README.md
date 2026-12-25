# @rattlebell/tls_keys

The key schedule of TLS 1.3 and the protection of its records, RFC 8446, sections 4.4.1, 4.4.4, 5.2, 5.3, 5.5, and 7.1
to 7.3, for the suites with AES-GCM and ChaCha20-Poly1305. It is a part to build a client or a server on, and no TLS by
itself: it knows no message format, takes and answers bytes, and checks no certificate. No input aborts, and no
function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`. `specs/Rfc8446.antt`
writes the key schedule and the records from RFC 8446, over the specs of `@rattlebell/hkdf`, `@rattlebell/hmac`,
`@rattlebell/sha2`, and `@rattlebell/aead`. They hold for every input up to the lengths under [Limits](#limits):

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `HandshakeKeys::new` answers exactly the keys of the client and server handshake traffic secrets and the master secret
  of section 7.1, for every shared secret and every transcript hash. `into_application_keys` answers exactly the keys of
  the first two application traffic secrets of that master secret, and `update` leaves exactly those of the next traffic
  secret of section 7.2. Each new set of keys stands at the sequence number zero.
- `seal` answers exactly the record section 5.2 defines, with the key, the IV, and the nonce of sections 5.3 and 7.3 for
  the sequence number. It answers `MessageTooLong` only for a plaintext over the limit of the cipher, and
  `SequenceNumberEnded` only at the number 2^64 - 1.
- `open` answers a plaintext exactly when the other end seals that plaintext to this record with the same associated
  data, and `NotAuthentic` for every other record. Its end of the sequence number is that of `seal`.
- After an `Ok` of `seal` or `open` the sequence number is one higher, and after an `Err` the keys are as they were.
- `finished` answers exactly the verify_data of section 4.4.4, and `verify_finished` answers `Ok(())` exactly for those
  bytes.
- `Transcript::hash` answers exactly the digest of the messages taken, however they were cut into calls of `add`, and
  after `restart_with_message_hash` those begin with the message_hash of section 4.4.1. The hash keeps the suite of the
  transcript.
- `code` answers the number of the suite in section B.4, `from_code` a suite exactly when the number is its own, and
  `max_records` the largest number whose square is at most 2^49 for AES-GCM, and 2^64 - 1 for ChaCha20-Poly1305.
- `Display` of each error writes exactly its text for a plain `{}`, and fails only when its writer does.

Not proven: that the specs say what the standards say, which a reader has to compare; that nobody forges a record or
reads one without the key, or guesses a secret; anything about timing; that the caller makes the keys of a connection
once and stays below `max_records`; the text `Display` writes for a hole with options such as `{:>60}`, and the text
`Debug` writes; and that the memory suffices.

### For the proofs of a caller

- `Rattle.rattlebell__tls_keys.specs` holds the words of the contracts. `suite` gives what the RFC says of a
  `CipherSuite`: its `code`, `hash`, `algorithm`, and `key_length`. `Took messages transcript` says that a `Transcript`
  took exactly these bytes; `Transcript::new` starts it with none, and `add` appends.
- In a contract a `MasterSecret` is a `Secret`, a record of its `suite` and its `bytes`, and `TrafficKeys` are the
  `secret`, such a record too, and the `number` of the next record. `handshake_secret`, `master_secret`, `derived`, and
  `next_traffic_secret` are the secrets of the key schedule, and `finished` is the content of a Finished. `fresh secret`
  are the keys before their first record and `after_record keys` those after one more. `Seals` and `Opens` say what
  `seal` and `open` answer and leave.
- `Rattle.rattlebell__tls_keys.specs.Texts` holds the texts of the errors.
- `Rattle.rattlebell__tls_keys.specs.Rfc8446` holds the definitions of the RFC, such as `derive_secret`,
  `handshake_secret`, `master_secret`, `verify_data`, `write_key`, `write_iv`, `nonce`, and `seal_record`.
- `Rattle.rattlebell__tls_keys.specs.Lemmas.Laws` holds what follows: `round_trip`, that opening what the other end
  sealed gives the plaintext back and leaves both ends at the same keys; `no_nonce_twice`, that no two records one
  `TrafficKeys` seals before its next update have the same nonce; `length-sealed`, that a sealed record is 16 bytes
  longer than its plaintext; and `length-digest`, `length-next_stage`, `length-expand_label`, and `length-verify_data`,
  the lengths of a transcript hash, of the secrets, the keys, and the IVs, and of the content of a Finished.

## Example

The end of a handshake at the client, which checks the Finished of the server and seals its first data.

```rust
use rattlebell__tls_keys::{
    ApplicationKeys, FinishedMismatch, MasterSecret, SealRecordError, TrafficKeys, Transcript, TAG_LEN,
};

/// The keys of the application data, once `received` proves to be the Finished of the server.
fn finish(
    server: &TrafficKeys,
    master: MasterSecret,
    transcript: &mut Transcript,
    received: &[u8],
) -> Result<ApplicationKeys, FinishedMismatch> {
    server.verify_finished(&transcript.hash(), received)?;
    // A Finished is a handshake message too: the type 20, the length in three bytes, and the content.
    transcript.add(&[20, 0, 0, received.len() as u8]);
    transcript.add(received);
    Ok(master.into_application_keys(&transcript.hash()))
}

/// A record of application data without padding, for `data` of at most 2^14 bytes.
fn protect(keys: &mut TrafficKeys, data: &[u8]) -> Result<Vec<u8>, SealRecordError> {
    let mut plaintext = data.to_vec();
    plaintext.push(23);
    let length = ((plaintext.len() + TAG_LEN) as u16).to_be_bytes();
    let mut record = vec![23, 3, 3, length[0], length[1]];
    let sealed = keys.seal(&record, &plaintext)?;
    record.extend_from_slice(&sealed);
    Ok(record)
}
```

## API

- `CipherSuite`: `Aes128GcmSha256`, `Aes256GcmSha384`, or `ChaCha20Poly1305Sha256`, with `Debug`, `Copy`, and the
  lawful `Eq`, `Ord`, and `Hash`.
  - `code(self) -> u16` and `from_code(u16) -> Option<CipherSuite>`: the number in a handshake message.
  - `max_records(self) -> u64`: how many records one key may protect by RFC 8446, 5.5: 23,726,566 for AES-GCM, and
    2^64 - 1 for ChaCha20-Poly1305, where the sequence number ends first.
- `Transcript`: the hash of the handshake messages, with `Clone` and the lawful `Eq`, `Ord`, and `Hash`. It has no
  `Debug`, since the hash functions of `rattlebell__sha2` have none.
  - `new(suite)`, `add(&mut self, message: &[u8])`, `hash(&self) -> TranscriptHash`.
  - `restart_with_message_hash(&mut self)`: for a HelloRetryRequest. Call it after the first ClientHello and before
    you add the HelloRetryRequest.
- `TranscriptHash`: 32 or 48 bytes, answered by `as_bytes()`, and the suite of the transcript, with `Debug`, `Clone`,
  and the lawful `Eq`, `Ord`, and `Hash`. `Transcript::hash` alone makes one.
- `HandshakeKeys::new(shared_secret: &[u8], hello_hash: &TranscriptHash) -> HandshakeKeys`: the fields `client` and
  `server`, the `TrafficKeys` of what each side sends, and `master`, the `MasterSecret`. The hash is that of the
  messages up to ServerHello, and the keys are for its suite.
- `MasterSecret::into_application_keys(self, finished_hash: &TranscriptHash) -> ApplicationKeys`: the fields `client`
  and `server` for the application data. The hash is that of the messages up to the Finished of the server. It
  consumes the secret, so the keys are made once.
- `TrafficKeys`: one direction, at one of its ends.
  - `seal(&mut self, associated_data: &[u8], plaintext: &[u8]) -> Result<Vec<u8>, SealRecordError>` and
    `open(&mut self, associated_data: &[u8], sealed: &[u8]) -> Result<Vec<u8>, OpenRecordError>`: the next record.
    What is sealed is `TAG_LEN`, 16 bytes, longer than its plaintext.
  - `sequence_number(&self) -> u64`: how many records the keys protected. It starts at zero and advances with each
    record that succeeds; after an `Err` it stands where it was.
  - `finished(&self, hash: &TranscriptHash) -> Vec<u8>` and `verify_finished(&self, hash: &TranscriptHash,
    received: &[u8]) -> Result<(), FinishedMismatch>`: the content of the Finished this direction sends.
  - `update(&mut self)`: the keys after a KeyUpdate, whose sequence number starts at zero again.
- `SealRecordError`: `SequenceNumberEnded`, or `MessageTooLong` with that of `rattlebell__aead`. `OpenRecordError`:
  `SequenceNumberEnded` or `NotAuthentic`, which does not tell what differs. `FinishedMismatch`: a unit struct. All
  have `Display` and the lawful `Eq`, `Ord`, and `Hash`.

`HandshakeKeys`, `MasterSecret`, `ApplicationKeys`, and `TrafficKeys` hold secrets, so they have no `Clone`, no
`Debug`, no comparison, and no `Hash`, and no function hands out a traffic secret, a key, or an IV.

## What stays with the caller

- **The shared secret comes from an exchange that refused a point of low order.** With X25519 that is a check for the
  secret of all zeros, RFC 8446, 7.4.2. The package takes any bytes.
- **Make `HandshakeKeys` once per connection.** A second call with the same shared secret and the same hash gives the
  same keys, whose sequence numbers start at zero again. Two records sealed with both have the same nonce, which breaks
  the encryption.
- **The transcript holds every handshake message in its order**, of both sides, each with its type and its length and
  without the header of a record. A change_cipher_spec is none. A message left out gives other keys, and no error says
  so before the next record or Finished fails. The hashes for `into_application_keys`, `finished`, and
  `verify_finished` have to come from the transcript of the same connection.
- **The associated data is the header of the record**, RFC 8446, 5.2: its 5 bytes as sent, whose length counts the tag.
  The plaintext is the content, its type, and the padding. The caller holds both to the lengths of a record.
- **Update the keys before `sequence_number` reaches `max_records`.** Nothing here enforces that limit. The sender
  updates after the record of its KeyUpdate, and the receiver once it opened that record; each direction has its own
  keys. At the end of the sequence number `seal` and `open` answer an `Err`, so no nonce comes twice.
- **A record that does not open ends the connection**, as RFC 8446, 5.2 says, and so does a Finished that does not
  match.

## Limits

- Pre-shared keys, 0-RTT, the exporter, and the resumption secret are not there, nor are the suites with AES-CCM.
- The messages of a transcript have at most 2^61 - 1 bytes together and a shared secret at most 2^61 - 65 with SHA-256,
  and 2^125 - 1 and 2^125 - 129 with SHA-384, by the limits of [`@rattlebell/sha2`](../sha2) and
  [`@rattlebell/hmac`](../hmac). Past those, the length field of the hash wraps instead of aborting, and the specs
  follow the code instead of the RFC.
- The code is written with no branch and no index that depends on a secret, over packages written alike. Rattle proves
  nothing about timing, and no build can promise what the compiled code does about it, so this is no proof against a
  timing side channel.
- The code was not audited.
- Secrets, keys, and plaintexts are not erased from memory when a value ends or is updated.

## License

Apache License 2.0, see [LICENSE](LICENSE).
