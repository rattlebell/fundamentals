# @rattlebell/tls_keys

The key schedule of TLS 1.3 and the protection of its records, RFC 8446, sections 4.4.1, 4.4.4, 5.2, 5.3, 5.5, and 7.1
to 7.3, for the suites with AES-GCM and ChaCha20-Poly1305. It is a part to build a client or a server on, and no TLS by
itself: it knows no message format, takes and answers bytes, and checks no certificate. No input aborts, and no
function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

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
- The code is written with no branch and no index that depends on a secret, over packages written alike. Rattle proves
  nothing about timing, and no build can promise what the compiled code does about it, so this is no proof against a
  timing side channel.
- The code was not audited.
- Secrets, keys, and plaintexts are not erased from memory when a value ends or is updated.

## License

Apache License 2.0, see [LICENSE](LICENSE).
