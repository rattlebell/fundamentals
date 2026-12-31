# Changelog

What changed for a user of `rattlebell__serialize` in each release, the newest first.

## 0.2.0

### Breaking changes

- say exactly what a sink takes and what a source holds (#112)

Types and derives need no change. Your own `Sink` gives `takes`, your own `Source` gives `tree`, `text_of`, `items_of`,
and `members_of`, and your own `Deserialize` that gives `alone` writes it as `specs.asked_for kind read` in place of
`Some (kind, read)`. Your own proof follows the words of `specs/` that changed, such as `Answer`.

## 0.1.1

### Features

- prove what each type is written as and read as (#92)

## 0.1.0

### Features

- add the package rattlebell__serialize (#35)
