# Changelog

What changed for a user of `rattlebell__cookie` in each release, the newest first.

## 0.2.0

### Breaking changes

- state a signer by the exact contracts of rattlebell__hmac 0.2.0 (#109)

Only a proof that opens `IsSigner` is affected: its fields hold the `Took` of `rattlebell__sha2` over `hmac_function`
now. A project that names `rattlebell__hmac` or `rattlebell__sha2` too raises them to `^0.2.0` along with this package.

## 0.1.1

### Features

- prove every function total and state its exact result (#84)

## 0.1.0

### Features

- add the package rattlebell__cookie (#25)
