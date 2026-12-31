# Changelog

What changed for a user of `rattlebell__x509` in each release, the newest first.

## 0.2.0

### Breaking changes

- take the key size limits from rattlebell__rsa 0.2.0 (#111)

Calls stay as they are, but a project that hands `SizeLimits` of `rattlebell__rsa` to `ChainLimits::with_rsa_sizes`
raises that package to `^0.2.0` along with this one. A proof that opens `IsCertificate` down to an RSA key finds
`key ≡ key_from modulus exponent` there in place of the two equations on `modulus_of` and `exponent_of`.

## 0.1.1

### Features

- state and prove what every function does (#94)

## 0.1.0

### Features

- add the package rattlebell__x509 (#52)
