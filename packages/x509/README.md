# @rattlebell/x509

Certificates of RFC 5280, and the check of the chain of a TLS server against trust anchors, a time,
and a name you pass. `Certificate::from_der` parses a certificate once and strictly.
`verify_server_chain` looks for a path from the certificate of the server to an anchor, matches the
name by RFC 9525, and answers a `VerifiedServer`, which nothing else makes. No input aborts, and no
function does IO or reads a clock.

Every function is proven total, and the contract of every public one says what it returns.
[What is proven](#what-is-proven) tells how far that goes.

## Example

```rust
use rattlebell__base64::decode;
use rattlebell__datetime::parse_rfc3339;
use rattlebell__x509::{
    verify_server_chain, Certificate, Chain, ChainErrorKind, ChainLimits, KeyKind, ServerName,
    TrustAnchor,
};

let root = "\
    MIHwMIGjoAMCAQICAgSwMAUGAytlcDAPMQ0wCwYDVQQDDARSb290MB4XDTI1MDEwMTAwMDAwMFoXDTI3MDEwMTAwMDAw\
    MFowDzENMAsGA1UEAwwEUm9vdDAqMAUGAytlcAMhAMz3HyNsDrhqijyK0c48HRkqMpo6bUiSG7rXCPzaHytcoyMwITAP\
    BgNVHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwICBDAFBgMrZXADQQAUWhMLCJ9w5SvwfNzQDFnBuEEo3ir8+K51pItZ\
    yiY7t/KkfLVCEMq/NcLzp394ivx2KnJJQlEUroxl6A5iLEIG";
let server = "\
    MIHfMIGSoAMCAQICAgSxMAUGAytlcDAPMQ0wCwYDVQQDDARSb290MB4XDTI1MDEwMTAwMDAwMFoXDTI3MDEwMTAwMDAw\
    MFowADAqMAUGAytlcAMhABw4HNoH2Cyg67mKI0jEl3Lp5RFPZaEuo5Ed/vgf5mDpoyEwHzAdBgNVHREBAf8EEzARgg93\
    d3cuZXhhbXBsZS5jb20wBQYDK2VwA0EAXRnx/AP2E0YT0vqopNLgTR0zFSr5PR2kVGhZCHonI9STQgGcxsWb16NRi8IO\
    c0qWysA2fkcZ67WTmd1vp+WHCw==";
let parse = |text: &str| Certificate::from_der(&decode(text).unwrap()).unwrap();
let anchors = [TrustAnchor::from_certificate(&parse(root))];
let chain = Chain::new(parse(server), vec![]);
let time = parse_rfc3339("2026-01-01T00:00:00Z").unwrap();
let check = |host: &str| {
    let name = ServerName::parse(host).unwrap();
    verify_server_chain(&chain, &anchors, &name, time, ChainLimits::default())
};

assert_eq!(check("www.example.com").unwrap().public_key().kind(), KeyKind::Ed25519);
let error = check("example.org").unwrap_err();
assert_eq!((error.depth, error.kind), (0, ChainErrorKind::NameMismatch));
```

## API

- `Certificate`: a certificate of version 3. It says what the certificate claims, not that it holds.
  - `Certificate::from_der(bytes: &[u8]) -> Result<Certificate, CertificateError>`: the certificate
    whose DER is `bytes`, with nothing after it.
  - `as_der(&self) -> &[u8]`: the bytes it was made from.
  - `public_key(&self) -> Option<&PublicKey>`: the key, or `None` for one that is not supported.
- `PublicKey`: a key for RSA of 1024 to 8192 bits, ECDSA on P-256 or P-384, or Ed25519.
  - `kind(&self) -> KeyKind`: `Rsa`, `P256`, `P384`, or `Ed25519`.
  - `verify(&self, algorithm: SignatureAlgorithm, message, signature) -> Result<(), InvalidSignature>`:
    checks a signature. An algorithm for another kind of key is an `Err`.
- `SignatureAlgorithm`: `RsaPkcs1(hash)`, `RsaPss { hash, salt_length }`, `Ecdsa(hash)`, or `Ed25519`,
  where the hash is a `HashAlgorithm`: `Sha256`, `Sha384`, or `Sha512`.
  - `HashAlgorithm::output_len(&self) -> usize`: the length of a digest, which is the length of the
    salt in TLS 1.3.
- `ServerName`: the DNS name or the IP address a client asks for.
  - `ServerName::parse(text: &str) -> Result<ServerName, ServerNameError>`: a DNS name in ASCII, an
    IPv4 address, or an IPv6 address without brackets.
  - `as_dns_name(&self) -> Option<&str>`: the DNS name in lower case, or `None` for an address.
- `TrustAnchor`: a certificate you trust to issue others, made by
  `TrustAnchor::from_certificate(certificate: &Certificate)`.
- `Chain`: what a server sent, made by `Chain::new(end_entity: Certificate, others: Vec<Certificate>)`
  with the others in any order.
- `verify_server_chain(chain: &Chain, anchors: &[TrustAnchor], name: &ServerName, time: DateTime,
  limits: ChainLimits) -> Result<VerifiedServer, ChainError>`: looks for a path from the end entity to
  an anchor and checks it.
- `VerifiedServer`: the proof of a path, with `public_key(&self) -> &PublicKey`. It does not prove who
  is at the other end: that takes a signature by the key, as TLS has it.
- `ChainLimits`: the bounds of one check, with `Default`, one getter, and one `with_` method for each:

  | Bound                  | Default           | Counts                                              |
  | ---------------------- | ----------------- | --------------------------------------------------- |
  | `max_certificates`     | 8                 | the certificates of a path, server and anchor too   |
  | `max_signature_checks` | 32                | the signatures checked over all paths               |
  | `max_name_comparisons` | 250,000           | the names compared with constraints over all paths  |
  | `rsa_sizes`            | 2048 to 8192 bits | the modulus of every RSA key on a path              |

- `CertificateError`: the rule the bytes break, with an offset where the DER is at fault.
  `ChainError`: the `depth` of the certificate at fault, 0 for the server, and its `ChainErrorKind`.
  When several paths fail, it is the fault of the one that got furthest, unless `max_signature_checks`
  or `max_name_comparisons` ended the search. `ServerNameError` and `InvalidSignature` are the errors
  of the other functions. Each has `Display`.
- Every type has `Clone`, `Debug`, and the lawful `Eq`, `Ord`, and `Hash`.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `Certificate::from_der` returns the certificate that `specs/Certificates.antt` reads from the bytes by the
  grammar of RFC 5280, or the error of the first rule they break, with its offset. Only which value of
  `rattlebell__rsa`, `rattlebell__ecdsa`, or `rattlebell__ed25519` holds the key is left as open as the
  contracts of those packages leave it.
- `PublicKey::verify` returns `Ok(())` exactly when the signature is one of the message under the key by the
  algorithm, as those three packages define it, with the hash functions of `rattlebell__sha2`.
- `ServerName::parse` returns exactly the address a text writes, or else its host name in lower case, or the
  first rule the text breaks.
- `verify_server_chain` returns exactly the result of the search that `specs/Paths.antt` defines: which
  candidate it tries next, the rules of each certificate in their order, what each check takes from the
  limits, and the fault it answers in the end.
- Every other public function returns exactly the value its contract names, and `Display` of each error
  writes exactly its text for a plain `{}`. A later version may word a text anew.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, who imports it from
`Rattle.rattlebell__x509.specs.Lemmas.Laws`:

- `accepted`: a chain that is accepted has a path from the certificate of the server to an anchor.
  `IsPath` says what that is: each rule that the documentation of `verify_server_chain` lists holds, for the
  time and the name asked for. The key of the `VerifiedServer` is that of the certificate of the server.
- `refused`: a chain that is refused, but for `TooManySignatureChecks` and `TooManyNameComparisons`, has no
  such path on which each certificate stands once.
- `work`: a search that `specs/Paths.antt` defines makes at most `max_signature_checks` signature checks and
  at most `max_name_comparisons` comparisons. The contract of the function that checks an issuer ties the
  code to these counts.
- `one_result`: no two results of `verify_server_chain` fit the same arguments.
- `one_certificate`: no two results of `Certificate::from_der` fit the same bytes, but for the key, as above.
- `slices`: the signed part of a certificate is the encoding of its TBSCertificate, its signature is the
  contents of the BIT STRING, and both lie inside the bytes it was made from.

Not proven: that the definitions in `specs/` say what the RFCs say, which a reader has to compare; the text
`Debug` writes; how long a call takes; and that the memory suffices.

## Limits

- Revocation is not checked, neither by a CRL nor by OCSP.
- A missing intermediate is not fetched: a server that sends an incomplete chain is refused.
- No certificate policy is processed. A critical policy extension is refused as unknown.
- The package refuses a chain when the path validation of RFC 5280, section 6, refuses it, when
  something it reads is malformed, or when something critical is not understood. It does not refuse a
  chain because the CA broke a duty that binds the issuer alone and whose breach leaves the path
  exactly as safe. So these are taken:
  - A missing key identifier, an extension marked critical or not against the RFC, name constraints in
    the certificate of a server, and keyCertSign without a CA.
  - What only the rules of the CA/Browser Forum forbid, such as a common name that is not in the
    subjectAltName, an odd size of an RSA key, or a CA as a server.
  - A server without an extended key usage, a root with one, and a wildcard below a public suffix.
  - The serial number 0, which roots in use have.
  - A salt length of 20 or a trailer of 1 that PSS parameters spell out, though DER leaves defaults out.
- The extensions the package reads are subjectAltName, basicConstraints, keyUsage, extendedKeyUsage,
  and nameConstraints. Any other is ignored, whatever it holds, or refused when it is critical.
- An extended key usage of a server, an intermediate, or an anchor has to list serverAuth.
  anyExtendedKeyUsage does not stand for it, which RFC 5280, 4.2.1.12, leaves to the application.
- The key usage of a server has to hold digitalSignature, which TLS 1.3 needs. A server with a key for
  the encipherment of TLS 1.2 alone is refused.
- `max_certificates` counts every certificate of a path, self-issued ones too, which the path length of
  RFC 5280 leaves out.
- An anchor is checked as an issuer: its validity, its extensions, and its key. Its own signature is
  not. A server certificate that is itself an anchor is no path, so a self-signed one is refused.
- Names chain when their encodings are equal byte by byte, as common implementations have it, and not
  by the comparison of RFC 5280, 7.1.
- The name of a server is matched against the subjectAltName alone, never the common name. A wildcard
  is the whole leftmost label, stands for one label, and has at least two labels after it.
- `ServerName::parse` takes ASCII alone and no dot at the end. Turn an internationalized name into its
  A-labels first.
- Name constraints are compared for DNS names, IP addresses, and directory names. A constraint of
  another form refuses each name of that form, and so does a constraint on a directory name whose
  characters beyond ASCII differ, since the package cannot tell whether the two are equal.
- Not supported are SHA-1, MD5, DSA, ML-DSA, other curves, compressed points, keys of the type
  id-RSASSA-PSS, and PSS with another hash function in MGF1 than that of the message.
- With the default limits, the signature checks of the worst chain, 32 with keys of 8192 bits, took
  0.17 s on a server CPU. A usual chain with two RSA keys of 2048 bits took 0.16 ms. The time also grows
  with the bytes of the certificates: a chain of 1 MB added 0.1 s, and one of 10 MB with long names took
  1 s. Bound the bytes you accept from a server before you parse them.
- Certificates and signatures are public, so the code branches on them, and its time tells what they
  are. Rattle proves nothing about timing. The package takes no secret and keeps none, so there is none
  to erase from memory.
- The code was not audited.

## License

Apache License 2.0, see [LICENSE](LICENSE).
