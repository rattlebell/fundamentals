# @rattlebell/tls

The client of TLS 1.3, RFC 8446, as a state machine without a socket. You give a `Client` the bytes
your socket read, write the bytes it answers, and take the plaintext. No data passes in either
direction before the certificate chain of the server, its signature, and its Finished held, and
nothing turns one of these checks off. No input aborts, and no function does IO, reads a clock, or
makes a random number.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `Client::new` answers exactly the connection that `specs/Connections.antt` starts, with exactly the
  ClientHello of `specs/ClientHello.antt` in its output, or the error that fits.
- `receive` goes through the bytes by the steps of `specs/Connections.antt`: it takes each record as
  `specs/Records.antt` reads it, each message as `specs/Messages.antt` reads it, and each step of the
  handshake as `specs/Handshakes.antt` allows it. It answers the error of the first step that fails, and
  leaves its alert in the output.
- `send`, `update_keys`, `close`, and `end_of_stream` answer exactly what `specs/Connections.antt` says,
  and leave exactly the connection and the bytes to write that it and `specs/Sending.antt` give.
  `take_output` and `take_plaintext` hand over all there is, and `state` and `alpn_protocol` answer
  exactly where the connection stands.
- Each function of `ClientConfig` and `Limits` answers exactly the value or the error of
  `specs/Settings.antt`, and `TlsError::alert` exactly the alert of `specs/Errors.antt`.
- `code`, `from_code`, and `name` answer exactly the rows of `specs/Codes.antt`, and `Display` writes
  exactly the text of `specs/Texts.antt` for a plain `{}`.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, who imports it from
`Rattle.rattlebell__tls.specs.Lemmas.Laws`. The laws speak of every client that calls lead to from
`new`, whatever the server sends:

- **Proven first.** A client that is connected or holds plaintext took a Certificate whose chain
  `rattlebell__x509` accepts for its anchors, its server name, and its time, right after it a
  CertificateVerify that the key of that certificate signed over the handshake so far, and right after
  that the Finished that the key exchange and the handshake so far give. It holds for a client that was
  aborted later, too (`proven_first`).
- **Nothing before that.** While the handshake runs, there is no plaintext, and `send` and `update_keys`
  are refused (`silent_handshake`).
- **In order.** The handshake takes the arrows of RFC 8446, appendix A.1, one after another, and no other
  way (`in_order`).
- **Any cut.** Where two calls of `receive` take two parts of a stream, the last answer and the connection
  they leave are what the contract of `receive` allows for one call with all the bytes, too
  (`cut_anywhere`).
- **No byte is lost.** After a `receive` that answers `Ok(())`, and until the server closes its direction,
  the bytes held before the call and the new ones are whole records, one after another, and then exactly
  the bytes that the client holds now (`no_byte_lost`). What becomes of each record, the contract of
  `receive` says.
- **The limits hold.** Between two calls the client holds less than one record that is not read, fewer
  than 2^14 + 261 bytes, and less than one handshake message, fewer than `max_handshake_message_bytes`
  + 4 bytes. The records without content and the messages without data stay within their limits
  (`held_within`). While a client is connected, its present key has protected fewer records than its
  suite and `max_records_per_key` allow, so one is left for the KeyUpdate (`keys_within`).
- **An error stays.** An error of `receive` ends the connection, and every later `receive`,
  `end_of_stream`, `send`, `update_keys`, and `close` answers it and changes nothing (`error_ends`,
  `ended_for_good`).

Not proven: that `specs/` says what RFC 8446 says, which a reader has to compare; that nobody forges a
signature or a record, reads one without its key, or guesses a secret; anything about timing; that the
contract of `receive`, a relation as those of `rattlebell__x509` and `rattlebell__tls_keys` are, leaves
one result; that no cipher refuses a record, upon which the client would end its direction, since only a
reader sees that each part is far shorter than what a cipher refuses; the text that `Display` writes for a
hole with options such as `{:>60}`, and the text that `Debug` writes; and that the memory suffices.

## Example

```rust
use rattlebell__base64::decode;
use rattlebell__datetime::parse_rfc3339;
use rattlebell__tls::{Client, ClientConfig, ClientRandom, ConnectionState, TlsError};
use rattlebell__x509::{Certificate, ServerName, TrustAnchor};

/// What the example needs of your socket.
trait Socket {
    /// Waits for the next bytes. None of them means that the stream ended.
    fn read(&mut self) -> Vec<u8>;
    fn write(&mut self, bytes: &[u8]);
}

/// Sends `request` once the server is proven, and answers all data until the server closes.
fn fetch(mut client: Client, socket: &mut impl Socket, request: &[u8]) -> Result<Vec<u8>, TlsError> {
    let mut request = Some(request);
    let mut answer = Vec::new();
    loop {
        match client.state() {
            ConnectionState::Connected => {
                if let Some(request) = request.take() {
                    client.send(request).unwrap();
                }
            }
            ConnectionState::ServerClosed => {
                client.close()?;
                socket.write(&client.take_output());
                return Ok(answer);
            }
            _ => {}
        }
        socket.write(&client.take_output());

        let bytes = socket.read();
        let result = if bytes.is_empty() { client.end_of_stream() } else { client.receive(&bytes) };
        if let Err(error) = result {
            // The alert that tells the server why.
            socket.write(&client.take_output());
            return Err(error);
        }
        answer.extend(client.take_plaintext());
    }
}

let root = "\
    MIHwMIGjoAMCAQICAgSwMAUGAytlcDAPMQ0wCwYDVQQDDARSb290MB4XDTI1MDEwMTAwMDAwMFoXDTI3MDEwMTAwMDAw\
    MFowDzENMAsGA1UEAwwEUm9vdDAqMAUGAytlcAMhAMz3HyNsDrhqijyK0c48HRkqMpo6bUiSG7rXCPzaHytcoyMwITAP\
    BgNVHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwICBDAFBgMrZXADQQAUWhMLCJ9w5SvwfNzQDFnBuEEo3ir8+K51pItZ\
    yiY7t/KkfLVCEMq/NcLzp394ivx2KnJJQlEUroxl6A5iLEIG";
let root = Certificate::from_der(&decode(root).unwrap()).unwrap();
let config = ClientConfig::new(vec![TrustAnchor::from_certificate(&root)]).unwrap();
let config = config.with_alpn_protocols(&[b"http/1.1"]).unwrap();
let connect = || {
    let name = ServerName::parse("www.example.com").unwrap();
    // Take the present time, and 96 new bytes of the random source of your system for each connection.
    let time = parse_rfc3339("2026-01-01T00:00:00Z").unwrap();
    let random = ClientRandom { hello: [1; 32], session_id: [2; 32], key_share: [3; 32] };
    Client::new(&config, name, time, random).unwrap()
};

/// A socket whose peer says `0`, and then ends the stream.
struct Replay(Vec<u8>);

impl Socket for Replay {
    fn read(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.0)
    }

    fn write(&mut self, _bytes: &[u8]) {}
}

let request = b"GET / HTTP/1.1\r\nHost: www.example.com\r\nConnection: close\r\n\r\n";
let mut refusing = Replay(vec![21, 3, 3, 0, 2, 2, 40]);
let error = fetch(connect(), &mut refusing, request).unwrap_err();
assert_eq!(error.to_string(), "the server sent the alert 40 (handshake_failure)");

// A stream that ends without the close_notify of the server was cut: never take its data for the whole.
let mut cut = Replay(vec![]);
match fetch(connect(), &mut cut, request) {
    Ok(_) => panic!("the server closed the connection"),
    Err(error) => assert_eq!(error, TlsError::Truncated),
}
```

## What you bring

- The socket. The package never blocks, so timeouts are yours too.
- The time, for the validity of the certificates.
- The trust anchors, such as the roots of your system or the one CA of your own servers.
- 96 random bytes per connection from a source fit for keys, such as that of the operating system.
  Whoever can guess `key_share` can read the connection.

## API

- `ClientConfig`: what many connections share, with `Clone`, which copies no anchor.
  - `ClientConfig::new(anchors: Vec<TrustAnchor>) -> Result<ClientConfig, ConfigError>`: trusts the
    given anchors, at least one.
  - `with_alpn_protocols(self, protocols: &[&[u8]]) -> Result<ClientConfig, ConfigError>`: the names
    to offer by ALPN, RFC 7301, the preferred one first.
  - `with_limits(self, limits: Limits) -> ClientConfig`.
  - `anchors()`, `alpn_protocols()`, `limits()`: what it holds.
- `ClientRandom { hello, session_id, key_share }`: three times 32 random bytes. It is taken by value and
  has no `Clone`, so one set starts one connection.
- `Client`: one connection.
  - `Client::new(config: &ClientConfig, server_name: ServerName, time: DateTime, random: ClientRandom)
    -> Result<Client, ConfigError>`: starts the handshake; the first bytes stand in the output.
  - `receive(&mut self, bytes: &[u8]) -> Result<(), TlsError>`: takes what the socket read, cut in any
    way.
  - `end_of_stream(&mut self) -> Result<(), TlsError>`: says that the socket ended. It is `Ok(())` after
    the close_notify of the server and `Truncated` before it.
  - `take_output(&mut self) -> Vec<u8>`: the bytes to write. Call it after `new` and after every other
    call, also after an `Err`, which leaves an alert.
  - `take_plaintext(&mut self) -> Vec<u8>`: the data of the server since the last call.
  - `send(&mut self, data: &[u8]) -> Result<(), SendError>`: protects data for the server.
  - `update_keys(&mut self) -> Result<(), SendError>`: changes to new keys and asks the server for the
    same. The client changes its own keys by itself before they protected too many records.
  - `close(&mut self) -> Result<(), TlsError>`: closes the direction to the server by close_notify.
    Before the handshake ended it gives the connection up, which is then `Aborted` by `Canceled`.
  - `state(&self) -> ConnectionState` and `alpn_protocol(&self) -> Option<&[u8]>`, the protocol the
    server selected, once the handshake ended. A server may select none, so check it.
- `ConnectionState`: each side closes its own direction.

  | State          | Data of the server | `send` | Reached by                                   |
  | -------------- | ------------------ | ------ | -------------------------------------------- |
  | `Handshaking`  | no                 | no     | `new`                                        |
  | `Connected`    | yes                | yes    | the Finished of the server                   |
  | `ServerClosed` | no                 | yes    | the close_notify of the server               |
  | `ClientClosed` | yes                | no     | `close`                                      |
  | `Closed`       | no                 | no     | both                                         |
  | `Aborted`      | no                 | no     | an error, which every later call answers     |

- `Limits`: the bounds against a hostile server, with `Default`, one getter, and one `with_` method for
  each. What the client stores grows with the bytes you gave it, never with a length the server claims.

  | Bound                         | Default                | Counts                                            |
  | ----------------------------- | ---------------------- | ------------------------------------------------- |
  | `chain`                       | `ChainLimits::default()` | the work on a chain, as `rattlebell__x509` says |
  | `max_handshake_message_bytes` | 131,072                | the body of one handshake message                 |
  | `max_messages_between_data`   | 32                     | the messages after the handshake without data, but for one KeyUpdate per call of `update_keys` |
  | `max_empty_records`           | 32                     | the records without content in a row              |
  | `max_records_per_key`         | that of the suite      | the records one key of the client protects, 2 at least |

- `ConfigError`: `NoTrustAnchor`, `InvalidAlpnProtocol`, or `AlpnProtocolsTooLong`.
- `SendError`: `NotConnected`, `Closed`, or `Aborted(TlsError)`.
- `TlsError`: why a connection ended, with `alert(&self) -> Option<AlertDescription>`, what the client
  tells the server:
  - None: `AlertReceived`, since the server ended the connection itself.
  - `close_notify`: `Truncated` and `ClosedInHandshake`.
  - `user_canceled`, then `close_notify`: `Canceled`.
  - `unexpected_message`: `UnexpectedRecord`, `MissingContentType`, `EmptyRecord`,
    `InvalidChangeCipherSpec`, `InterleavedRecord`, `MessageAcrossKeyChange`, `UnknownMessage`,
    `UnexpectedMessage`, and `SecondRetryRequest`.
  - `bad_record_mac`: `RecordNotAuthentic`.
  - `record_overflow`: `RecordTooLong`.
  - `decode_error`: `MalformedAlert` and `MalformedMessage`.
  - `protocol_version`: `UnsupportedVersion`.
  - `illegal_parameter`: `Downgrade`, `VersionNotOffered`, `SessionIdMismatch`, `CompressionSelected`,
    `CipherSuiteNotOffered`, `CipherSuiteChanged`, `GroupNotOffered`, `InvalidKeyShare`,
    `UselessRetryRequest`, `CookieTooLong`, `InvalidAlpnProtocol`, `UnexpectedCertificateContext`,
    `SignatureSchemeNotOffered`, `SignatureSchemeMismatch`, `InvalidKeyUpdate`, and `InvalidExtension` for
    one that is `Misplaced` or `Repeated`.
  - `missing_extension` and `unsupported_extension`: `InvalidExtension` for one that is `Missing`, and one
    that is `NotOffered`.
  - `decrypt_error`: `InvalidSignature` and `InvalidFinished`.
  - `bad_certificate`: `InvalidCertificate`, and `InvalidChain` for a name or for a signature in the chain.
  - `unknown_ca`: `InvalidChain` when no path leads to an anchor.
  - `certificate_expired`: `InvalidChain` for a certificate that is not valid at the time.
  - `unsupported_certificate`: `InvalidChain` for a key, a usage, or a critical extension.
  - `certificate_unknown`: `InvalidChain` when the search passed one of its own limits.
  - `internal_error`: `MessageTooLong`, `TooManyMessages`, and `TooManyEmptyRecords`.
- `AlertDescription` and `MessageKind`: the alerts and the handshake messages of RFC 8446, with
  `code()`, `from_code()`, and `name()`.
- `ExtensionFault`: `Missing`, `NotOffered`, `Misplaced`, or `Repeated`.
- The errors and the names have `Display`. Every type but `Client` and `ClientRandom` has `Clone`,
  `Debug`, and the lawful `Eq`, `Ord`, and `Hash`. These two hold secrets, so they have none of them.

## Limits

- TLS 1.3 alone. A server that knows TLS 1.2 at most is refused with `UnsupportedVersion`.
- The three suites of 1.3 with ChaCha20-Poly1305, AES-128-GCM, and AES-256-GCM, in this order of
  preference, since the AES of this repository uses no hardware and is slower. The key exchange is
  X25519 alone, so a server without it is refused, usually by its own alert.
- No server side, no client certificates, no resumption, and no early data. A server that asks for a
  certificate gets an empty one, and may end the connection for it. Session tickets are dropped.
- The certificate chain is checked by `rattlebell__x509`, whose limits hold here. Revocation is not
  checked, neither by OCSP nor by a CRL. There is no switch that turns the check of the certificate off:
  to reach a server with a certificate of its own CA, pass that CA as an anchor.
- A server signs by Ed25519, ECDSA on P-256 or P-384, or RSA-PSS. RSA with PKCS #1 v1.5 counts in a
  certificate alone.
- A certificate after the first one that does not parse is left out, as a path may do without it. A path
  that needs it does not hold.
- One handshake message is at most `max_handshake_message_bytes` long, which bounds the certificates.
  Raise it for a server with a chain that is longer.
- The data stands in memory until you take it. Take the output after every call, and give `receive` parts
  of a bounded size.
- `take_plaintext` answers data as it comes. It is authentic, and only the close_notify of the server
  says that it is all.
- When the server closed its direction, some servers no longer take a key update, such as Go 1.27, so
  do not call `update_keys` close to the end.
- The lengths of the records show the lengths of what you send. The client adds no padding.
- Rattle proves nothing about timing. The code has no branch and no index that depends on a key. The
  search for the content type of a received record runs back over its padding, as RFC 8446, 5.4 describes
  it, so its time shows how long the padding was.
- The code was not audited.
- Keys, secrets, and plaintext are not erased from memory when a connection ends.

## License

Apache License 2.0, see [LICENSE](LICENSE).
