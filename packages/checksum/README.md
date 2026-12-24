# @rattlebell/checksum

CRC-32 and Adler-32: checksums that catch accidental changes of bytes. Neither is a hash for security: anyone can
forge bytes with a chosen checksum, so never use one to authenticate or to tell data apart from an adversary.

`Crc32` is the CRC of IEEE 802.3 (reflected, polynomial 0xEDB88320, initial value and final xor 0xFFFFFFFF) that zlib,
gzip, PNG, and zip use. `Adler32` is the checksum of RFC 1950, section 8.2 (modulus 65521) that zlib streams carry.
Each is a streaming state and a one-call function. No input panics, and no function does IO.

`bell check` proves every function total and each public one to answer what its contract says: `crc32` the bit-by-bit
division of `specs/Crc32.antt`, `adler32` the two sums of `specs/Adler32.antt`. Each contract leaves one right result
per input. A message given in parts answers the same as in one call, and two states with equal checksums are equal. Not
proven: which changes of bytes a checksum catches.

## Example

```rust
use rattlebell__checksum::{adler32, crc32, Crc32};

assert_eq!(crc32(b"123456789"), 0xCBF43926);
assert_eq!(adler32(b"Wikipedia"), 0x11E60398);

let mut state = Crc32::new();
state.update(b"12345");
state.update(b"6789");
assert_eq!(state.finalize(), 0xCBF43926);
```

## API

- `crc32(data: &[u8]) -> u32`: the CRC-32 of `data` in one call.
- `adler32(data: &[u8]) -> u32`: the Adler-32 of `data` in one call.
- `Crc32` and `Adler32`, streaming states with the lawful `Eq`, `Ord`, and `Hash`:
  - `new()`: a state over no bytes; it answers 0x00000000 (CRC-32) or 0x00000001 (Adler-32).
  - `update(&mut self, data: &[u8])`: takes the next bytes; any split of a message gives one checksum.
  - `finalize(&self) -> u32`: the checksum of the bytes so far; the state stays usable for more.

## Limits

- Every input of bytes is valid, so no function answers an error.
- No other CRC: no CRC-32C, no CRC-16, no choice of polynomial or initial value.
- No combination of two checksums of adjacent parts, as zlib's `crc32_combine` gives.
- The order of two states is the order of their internal registers, which says nothing about the messages.

## License

Apache License 2.0, see [LICENSE](LICENSE).
