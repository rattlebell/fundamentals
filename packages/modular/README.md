# @rattlebell/modular

Arithmetic modulo an odd number of a fixed count of 64-bit limbs, in Montgomery form: the ground for a
curve or for RSA. A residue may hold a secret, since its sum, difference, and product have no branch
and no index that depends on it. No input aborts, and no function does IO.

Its functions are total: `bell check` proves that none panics and that each ends for every marker type, so
a `#[total]` caller can call them. `sum_of_multiples` runs code of its caller. It ends and does not panic if
the same holds of each call of `add` and of the drop of `add`. What a call of it from `#[total]` code asks
of a project stands under ["The verified build"](../../CONTRIBUTING.md#the-verified-build) in CONTRIBUTING.md.
`bell check` proves the results too:

- `from_be_bytes` takes exactly the odd numbers of at least 3 that fit, and names the first reason
  that holds against any other.
- Each operation on reduced residues gives the reduced residue of what it gives on integers, and
  `to_be_bytes` writes the number of a residue, so a number that went in comes back as it was.
- Each result is one value that the contract names whole. Two moduli of one number are equal, and so are two
  residues of one number that one modulus made.
- For residues that are not reduced, such as those of another modulus with the same marker, the contract of
  each operation still names the limbs of its result.
- `inverse_modulo_prime` gives the power by the modulus less 2, and `lemmas/Primes.antt` proves that it is
  the inverse where the modulus is a prime.
- `is_equal` is true exactly when both residues hold the same limbs, which for two reduced residues of
  one modulus means the same number.
- `swap_if` and `Clone` do what they say for every residue, and each error shows its text.
- `sum_of_multiples` adds up each term as often as its number says, by calls of `add` alone. What the
  sum is worth follows from what the caller proves of `add`; `lemmas/Sums.antt` holds that step. The contract
  names each call in its order, so an `add` with one answer gives one sum, which `lemmas/Laws.antt` proves.

## Example

```rust
use rattlebell__modular::{sum_of_multiples, Modulus};

/// Names the modulus 2^61 - 1.
struct Field;

let field = Modulus::<Field, 1>::from_be_bytes(&[0x1f, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]).unwrap();
let three = field.residue(&[3]).unwrap();

// 2^61 - 1 is a prime, so every residue but 0 has an inverse.
let inverse = field.inverse_modulo_prime(&three);
assert!(field.multiply(&three, &inverse).is_equal(&field.one()));

// 3 * 5 + 2 * 7, by the walk a curve takes over its points.
let five = field.residue(&[5]).unwrap();
let seven = field.residue(&[7]).unwrap();
let sum = sum_of_multiples(field.zero(), &[(five, &[3]), (seven, &[2])], |left, right| field.add(left, right));
assert_eq!(field.to_be_bytes(&sum), [0, 0, 0, 0, 0, 0, 0, 29]);
```

## API

- `Modulus<M, const N: usize>`: an odd modulus of `N` limbs of 64 bits, the lowest limb first. `M` is
  a marker type of the caller, one per modulus, so a residue of one modulus does not compile with
  another. It has `Clone` and `Copy`, and `Debug` and the lawful `Eq` and `Hash` where `M` has them. It
  has no `Ord`, since a derived one would compare the lowest limb first, which is no order of numbers.
  - `from_be_bytes(&[u8]) -> Result<Modulus<M, N>, ModulusError>`: checks a modulus.
  - `zero()` and `one()`: the residues 0 and 1.
  - `residue(&[u8]) -> Result<Residue<M, N>, NotReduced>`: a number below the modulus.
  - `reduce(&[u8]) -> Residue<M, N>`: a number of any length, modulo the modulus.
  - `to_be_bytes(&Residue<M, N>) -> Vec<u8>`: its `8 * N` bytes.
  - `add`, `subtract`, `multiply`, `square`: of residues, each by reference.
  - `power(&Residue<M, N>, exponent: &[u8]) -> Residue<M, N>`: with a public exponent.
  - `inverse_modulo_prime(&Residue<M, N>) -> Residue<M, N>`: the inverse where the modulus is a prime,
    which the package does not check; 0 gives 0.
- `Residue<M, const N: usize>`: a number below the modulus, with `Clone` and `Copy`. It may hold a
  secret, so it has no `Debug`, no comparison, and no `Hash`.
  - `is_equal(&self, other: &Residue<M, N>) -> bool`: reads every limb and looks once at the result.
- `swap_if(choice: bool, &mut Residue<M, N>, &mut Residue<M, N>)`: swaps the two when `choice` is
  true, through a mask, so `choice` may be a secret.
- `sum_of_multiples(identity, terms: &[(T, &[u8])], add) -> T`: the sum of each term times its public
  number, for any type with an addition that holds for two equal values too, such as the points of a
  curve under a complete formula.
- `ModulusError`: `TooLarge`, `TooSmall`, or `Even`; `NotReduced`: a unit struct. Both have `Display`
  and the lawful `Eq`, `Ord`, and `Hash`.

Every number is read and written as big-endian bytes, with any count of leading zeros; the empty slice
is 0.

## Limits

- What may be a secret: a residue in `add`, `subtract`, `multiply`, `square`, `to_be_bytes`, `is_equal`,
  `inverse_modulo_prime`, and `swap_if`, the base of `power`, the `choice` of `swap_if`, and the bytes
  of `reduce` and `residue`, whose steps depend on their length and on whether `residue` refuses them.
- What has to be public: the modulus, the exponent of `power`, and the numbers of `sum_of_multiples`,
  which branch on them.
- Rattle proves nothing about timing, and no build can promise what the compiled code does about it, so
  the rules above are how the code is written and no proof against a timing side channel. The code was
  not audited.
- Residues are not erased from memory when they end.
- An even modulus is refused, since Montgomery form needs an odd one, and so are 0 and 1.
- A modulus shorter than `N` limbs works, and each product still costs what `N` limbs cost.
- The work of `reduce`, `power`, and `sum_of_multiples` grows with the length of the bytes they read,
  so bound a length that comes from a peer.

## License

Apache License 2.0, see [LICENSE](LICENSE).
