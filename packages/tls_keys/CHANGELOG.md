# Changelog

What changed for a user of `rattlebell__tls_keys` in each release, the newest first.

## 0.2.0

### Breaking changes

- hold the `MessageTooLong` of rattlebell__aead 0.2.0 in `SealRecordError` (#108)

Calls stay as they are, but a project that names `rattlebell__aead` for the `MessageTooLong` in `SealRecordError` raises
it to `^0.2.0` along with this package. A proof that opens `Took` or `expand_label` follows their new form, which rests
on `Took` of `rattlebell__sha2` and on `expand` of `rattlebell__hkdf` 0.2.0.

## 0.1.1

### Features

- prove every function total and its result equal to RFC 8446 (#87)

## 0.1.0

### Features

- add the package rattlebell__tls_keys (#50)
