# @rattlebell/postgres

The client side of the PostgreSQL protocol 3 as a state machine without a socket. A `Connection` takes requests and the
bytes a server sent, and answers the bytes to write and the events that came of them: the login by SCRAM-SHA-256,
prepared statements with bound parameters, pipelines, errors, and notifications. `Value` reads and writes the common
types in their text and their binary form. Bad input is an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- Each call on a `Connection` returns the one result and leaves the one state that `specs/Session.antt` gives: for a
  request the bytes it writes and the event it waits for, or the reason why it is not sent; for `next_event` the event,
  the end, or `None`. `specs/Messages.antt` says how each message of the server reads, `specs/Requests.antt` which bytes
  each request writes, and `specs/Login.antt` each step of SCRAM-SHA-256.
- `Value::decode` returns exactly the value that the bytes hold in their type and form, or the error that fits, and
  `encode` writes exactly the one text or the one binary form that `specs/Values.antt` gives the value.
- What makes, reads, or takes apart an `Array`, a `Date`, a `Timestamptz`, a `Numeric`, a `DataType`, a `CommandTag`, or
  a `SqlState` returns exactly the result that `specs/` names, and the error that fits where there is none. So do
  `Options` with its `with_` functions and `read_tls_answer`.
- Each `Display` writes exactly its text for a plain `{}`, and fails only when its writer does.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, who imports it from
`Rattle.rattlebell__postgres.specs.Lemmas.Laws`:

- **Framing.** A message of the server is taken with exactly the bytes its length names, no part of one is taken for a
  message, and one over the limit is refused at its length, whatever is behind it.
- **No byte is lost.** Where the bytes of the server are cut changes no event and no state, and while the connection
  stands, an event leaves each byte behind its messages for the next.
- **Order.** Until the connection ends, an event closes the oldest request or leaves every one waiting, and behind an
  error that closed a request each one up to the next `sync` closes with `Skipped`.
- **The end.** A fault ends the connection, and every later call answers that fault.
- **The login.** Whatever a caller does, a connection comes past its login only if no password was set, if the server
  proved by SCRAM that it knows the password, or if the password was allowed in clear text and no channel binding was
  set. The password itself is sent in that last case alone.
- **Requests.** No text with a zero byte is sent, and two calls that write the same bytes had the same arguments, so no
  argument ends early or reaches into the next. The row count of `execute` is the exception: each one above the greatest
  `i32` is sent as that.
- **Values.** What `encode` writes is read back as the value, in both forms, NULL and arrays among them. This has two
  conditions: no element of a binary array is longer than 2^31 - 1 bytes, and the text of a float reads as that float.
  The library promises the second of each finite float and does not state it. A NaN has one text for all its bits, so it
  reads back only if its bits are those the text `NaN` gives.
- Two texts of a finite `Numeric` give the same one exactly if they write one number with one count of digits after the
  point. `Date::new` and `year_month_day` undo each other, and so do `array` and `element` of a `DataType`.

Not proven: that the specs say what the documentation of PostgreSQL and the RFCs say, which a reader has to compare;
what `==` answers for a `Value` or an `Array`, whose floats have a comparison without a contract; the text `Debug`
writes; any text for a hole with options such as `{:>60}`; anything about timing; and that the memory and the stack
suffice.

## What the caller brings

- **The socket.** Write what `take_output` answers, hand what you read to `receive`, and close it once a call answers a
  `ConnectionError`.
- **TLS**, where you want it: send `TLS_REQUEST` first, let `read_tls_answer` read the answer, make the handshake, and
  start the `Connection` within it. For a channel binding, pass the hash of the certificate of the server to
  `Options::with_channel_binding`.
- **15 random bytes** for the nonce of SCRAM, from the source of random bytes of the system, new for each connection.
- **The clock.** A connection knows no time, so each timeout is yours, that of the login among them.
- **A second connection for a cancel request**, to which you write the bytes of `cancel_request` and nothing else.

## Example

```rust
use rattlebell__postgres::{Connection, DataType, Event, Format, Options, TransactionStatus, Value};

let options = Options::new("app").with_database("shop");
let mut connection = Connection::new(options, [7; 15]).unwrap(); // 15 random bytes in a real program
let startup = connection.take_output(); // write it to the socket

// What the socket read: the server trusts the user, and is ready.
connection.receive(b"R\0\0\0\x08\0\0\0\0Z\0\0\0\x05I").unwrap();
assert_eq!(connection.next_event(), Ok(Some(Event::Ready(TransactionStatus::Idle))));

connection.parse("", "SELECT name FROM item WHERE id = $1", &[DataType::INT8]).unwrap();
connection.bind("", "", &[Value::from(42i64).encode(Format::Binary)], &[]).unwrap();
connection.execute("", 0).unwrap();
connection.sync().unwrap();
let request = connection.take_output(); // write it, and read again

connection.receive(b"1\0\0\0\x042\0\0\0\x04D\0\0\0\x0d\0\x01\0\0\0\x03cup").unwrap();
assert_eq!(connection.next_event(), Ok(Some(Event::ParseComplete)));
assert_eq!(connection.next_event(), Ok(Some(Event::BindComplete)));
let Ok(Some(Event::Row(row))) = connection.next_event() else { panic!("no row") };
let name = Value::decode(DataType::TEXT, Format::Text, row.values[0].as_deref());
assert_eq!(name, Ok(Value::from("cup")));
assert_eq!(connection.next_event(), Ok(None)); // the rest has not arrived yet
```

The loop of a program is always this, from the startup message on:

1. Call `next_event` until it answers `None`, and make your requests between its calls: the first once `Ready` came, and
   one that waits for another event once that came.
2. Write what `take_output` answers: your requests, and what the login answers the server by itself.
3. Read from the socket, hand what came to `receive`, and begin again.

So no request stands between the last `None` and the read, which could wait for ever: an event may be there without a
byte of the server, since a request made after an error that still awaits its `sync` closes with `Skipped`.

## Requests and their events

Each request ends with exactly one closing event, in the order of the requests, so a queue of your own tells which
request an event belongs to. Any number may be sent before the first answer comes.

| Request                           | Its closing event                              | Before it                                           |
| --------------------------------- | ---------------------------------------------- | --------------------------------------------------- |
| `parse`                           | `ParseComplete`                                |                                                     |
| `bind`                            | `BindComplete`                                 |                                                     |
| `describe_statement`              | `Columns` or `NoData`                          | `ParameterTypes`                                    |
| `describe_portal`                 | `Columns` or `NoData`                          |                                                     |
| `execute`                         | `Complete`, `EmptyQuery`, or `PortalSuspended` | each `Row`                                          |
| `close_statement`, `close_portal` | `CloseComplete`                                |                                                     |
| `simple_query`                    | `Ready`                                        | `Columns`, each `Row`, and `Complete` per statement |
| `sync`                            | `Ready`                                        |                                                     |

- **After an error**, a `simple_query` and a `sync` go on to their `Ready`. For each other request the `Error` is the
  closing event, and the server passes over every request behind it up to the next `sync`, a `simple_query` too. Each of
  those closes with `Skipped`.
- `flush` and `terminate` get no event.
- The server may hold the answers of every request but `simple_query` back until a `sync` or a `flush` follows.
- `ParameterStatus`, `Notice`, and `Notification` belong to no request and may come between any two events.
- A `Row` is decoded by the formats you gave to `bind`, or by the `Columns` of a described portal or of a simple query.
  The `Columns` of a described statement have the format `None`, since `bind` chooses it later.

## API

- `Connection`: one connection from its startup message on.
  - `new(options: Options, nonce: [u8; 15]) -> Result<Connection, OptionsError>`.
  - `simple_query(sql)`, `parse(statement, sql, types)`, `bind(portal, statement, parameters, result_formats)`,
    `describe_statement(statement)`, `describe_portal(portal)`, `execute(portal, max_rows)`,
    `close_statement(statement)`, `close_portal(portal)`, `flush()`, `sync()`, and `terminate()`, each
    `-> Result<(), SendError>`.
  - `take_output() -> Vec<u8>`: the bytes to write since the last call.
  - `receive(bytes: &[u8]) -> Result<(), ConnectionError>` and `next_event() -> Result<Option<Event>, ConnectionError>`.
  - `pending() -> usize`: how many requests have no closing event yet.
  - `cancel_request() -> Option<Vec<u8>>`: the bytes that ask the server to cancel what the session runs.
- `Options`: `new(user)`, `with_database(name)`, `with_password(bytes)`, `with_parameter(name, value)`,
  `with_channel_binding(data)`, `with_clear_text_password_allowed()`, `with_max_message_length(length)`,
  `with_min_iterations(count)`, and `with_max_iterations(count)`.
- `TLS_REQUEST` and `read_tls_answer(received) -> Result<Option<TlsAnswer>, TlsAnswerError>`, with `TlsAnswer` either
  `Accepted` or `Refused`.
- `Event`, with `Column`, `Row { values }`, `CommandTag` with `as_str()` and `rows()`, `Notification`, and
  `TransactionStatus`: `Idle`, `Open`, or `Failed`.
- `Diagnostic`: the fields of an error or a notice, with a `Severity` and a `SqlState`, which has `new(code)`,
  `as_str()`, `class()`, and constants for the codes a program often asks for, such as `UNIQUE_VIOLATION` and
  `SERIALIZATION_FAILURE`.
- `DataType`: a type of the server by its OID, with a constant for each type below and for its array, `from_oid(oid)`,
  `oid()`, `element()`, and `array()`. `Format` is `Text` or `Binary`, and `Parameter { format, bytes }` a value for
  `bind`.
- `Value`: `decode(data_type, format, bytes) -> Result<Value, DecodeError>`, `encode(format) -> Parameter`,
  `data_type()`, and `From` for the plain types and for an `Option` of each.
- `Array`, with `new(element_type, elements)`, `with_dimensions(element_type, dimensions, elements)`, and its
  `Dimension { length, lower_bound }`; `Date`, with `new(year, month, day)`; `Timestamptz`; and `Numeric`, with
  `parse(text)`. The last three have `Display` as the server writes them, and constants for their infinities.
- The errors, each with `Display`: `ConnectionError`, why a connection takes no further use, with `ProtocolError` or
  `AuthenticationError` in it; `SendError`, why a request was not sent, with `MessageError`; `OptionsError`;
  `DecodeError`; `ArrayError`; `DateError`; and `NumericError`.

## Values

| Type of the server                  | `Value`                | What it holds                                                |
| ----------------------------------- | ---------------------- | ------------------------------------------------------------ |
| `bool`                              | `Bool`                 | `bool`                                                       |
| `int2`, `int4`, `int8`              | `Int2`, `Int4`, `Int8` | `i16`, `i32`, `i64`                                          |
| `float4`, `float8`                  | `Float4`, `Float8`     | `f32`, `f64`                                                 |
| `text`, `varchar`, `bpchar`, `name` | `Text`                 | `String`                                                     |
| `bytea`                             | `Bytea`                | `Vec<u8>`; both forms of `bytea_output` are read             |
| `uuid`                              | `Uuid`                 | `[u8; 16]`                                                   |
| `json`, `jsonb`                     | `Json`, `Jsonb`        | the text as a `String`, for a JSON parser of your choice     |
| `timestamptz`                       | `Timestamptz`          | an instant in microseconds, from and to a `DateTime`         |
| `date`                              | `Date`                 | a day, from and to a year, a month, and a day                |
| `numeric`                           | `Numeric`              | each digit, from and to its text; it does no arithmetic      |
| an array of one of these            | `Array`                | its elements in up to six dimensions                         |

A value of any other type still reaches you as its bytes in a `Row`, and any type can be sent as a `Parameter` of its
text form.

**No function writes a value into the text of a statement.** A parameter of `bind` travels beside the statement, so
nothing in it can be read as SQL. A quoting function would be right only for one setting of the server and one place in
the statement, and a caller who forgets it once is open to injection.

## The login

- **SCRAM-SHA-256, and the server proves itself too.** Its signature is checked, so a server that does not know the
  password is `AuthenticationError::WrongServerSignature`.
- **With a password set, a server that asks for none is refused**, as `AuthenticationError::UnprovenServer`: it proved
  nothing. For a server that trusts you or checks your certificate, set no password.
- **Channel binding.** With its data, the login is bound to the TLS connection by SCRAM-SHA-256-PLUS or fails, so it
  fails if someone stands between the two ends, also with a certificate you trust. A server or a pooler that does not
  offer that mechanism is `AuthenticationError::UnboundChannel`, so pass no data for one. The kind is
  `tls-server-end-point`: the hash of the certificate, by the hash function of its signature. It needs a password.
- **Clear text only after `with_clear_text_password_allowed`.** Whoever answers then learns the password, so allow it
  only within TLS whose certificate you checked. It has no effect beside the data of a channel binding.
- **A password is used byte for byte.** The server prepares one by SASLprep (RFC 4013) before it stores it, which leaves
  ASCII and most other text as it is. If it changes yours, prepare it before.
- **The iterations of the server are bounded**, from 4096, the least RFC 7677 allows, to 1,000,000 unless you set other
  bounds. A false server can neither make the proof cheap to attack nor keep your program busy.

## Settings the package owns

The connection asks for `client_encoding` `UTF8` and `DateStyle` `ISO`, since its reading of text rests on them.
`with_parameter` refuses both, and `user`, `database`, `replication`, and each name that starts with `_pq_.`. A session
that leaves UTF-8 later ends with a fault. If a statement changes `DateStyle`, a text form of `date` or `timestamptz`
that is not ISO is a `DecodeError`, never another day.

## Limits

- **A message of the server has at most 16 MiB** unless `with_max_message_length` sets another limit. A longer one is
  refused at its header, before its body arrives, and no memory is reserved for a count or a length before what it
  announces is there.
- **A decoded array takes more memory than its bytes.** An element is a `Value` of several dozen bytes and needs two to
  four on the wire, so the limit of the message is what bounds an `Array` too. No read recurses.
- **What waits is bounded by you.** `receive` keeps the bytes it was given until `next_event` read them, so drain the
  events before you read more, and `pending` tells how many requests are open.
- **Read while you write a long pipeline.** Else both sides may wait for ever, the server to send an answer and you to
  send a request.

## What ends a connection

A connection ends once, and every later call answers the reason. The requests without a closing event may or may not
have run.

- `ConnectionError::Closed`: after `terminate`, whose bytes are still to be written, or after the server ended the
  session, by an error of the severity `FATAL` or `PANIC` or by any error before the first `Ready`. That error is the
  event before.
- `ConnectionError::Protocol`: a message with a wrong length, over the limit, of an unknown kind, out of its place, or
  malformed, a `COPY`, or a session that left UTF-8.
- `ConnectionError::Authentication`: the login failed on this side.

Any other error of the server is an `Event::Error` and leaves the connection usable. Its message may repeat a value of
your statement or of a row, so think before you log it.

## Left out

- MD5, GSSAPI, SSPI, and OAuth logins, and SASLprep.
- `COPY`. A statement that starts one ends the connection with a fault, since the server would take the requests behind it
  for data.
- The function call protocol, the replication protocol, and version 3.2 of the protocol with its longer cancel key. Each
  server speaks 3.0, which the package asks for.
- A pool, which needs sockets.

## Secrets

- **Rattle proves nothing about timing, and this code is not audited.** The login is written with no branch and no index
  that depends on a byte of the password or of a key, and the signature of the server is compared by `verify` of
  `rattlebell__hmac`, which reads every byte. No build can promise what the compiled code does.
- **A password is not erased from memory** when an `Options` or a `Connection` ends.
- The bytes of `cancel_request` hold the key of the session, so whoever sees them can cancel its statements.

## Lawful traits

The types derive the lawful `Eq`, `Ord`, and `Hash`, but for these:

- `Options` holds the password, and a `Connection` that, the key of the session, and its output, so neither has `Debug`,
  a comparison, or a `Hash`.
- `Value` holds an `f32` or an `f64`, for which the compiler takes no lawful derive, and `Array` holds values. Both have
  the `PartialEq` of the floats, in which a NaN differs from itself.
- `Numeric` has `Eq` and `Hash` and no `Ord`: it keeps the count of digits after the point, so `1.10` and `1.1` differ,
  while the server holds them to be equal, and an order would have to differ from that of the server too.

## License

Apache License 2.0, see [LICENSE](LICENSE).
