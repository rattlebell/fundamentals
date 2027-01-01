# Changelog

What changed for a user of `rattlebell__tls` in each release, the newest first.

## 0.3.0

### Breaking changes

- take the certificates and the limits of rattlebell__x509 0.3.0

Calls and proofs stay as they are, but a project that names `rattlebell__x509` for its anchors and its server name
raises it to `^0.3.0` along with this package. One that names `rattlebell__x25519` raises that to `^0.2.0`.

## 0.2.0

### Breaking changes

- take the certificates and the limits of rattlebell__x509 0.2.0

Calls stay as they are, but a project that names `rattlebell__x509` for its anchors and its server name raises it to
`^0.2.0` along with this package. A proof that opens a word of `rattlebell__x509` or `rattlebell__tls_keys` follows its
new form.

## 0.1.1

### Features

- state and prove what the client does (#102)

## 0.1.0

### Features

- add the package rattlebell__tls (#53)
