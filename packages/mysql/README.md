# @rattlebell/mysql

The client side of the protocol of MySQL 8 and later and of MariaDB, as a state machine without a socket. A
`Connection` takes commands and the bytes a server sent, and answers the bytes to write and the events that came of
them: the columns and the rows of a result, the end of a command, or the error of the server. Bad input is an `Err`,
never a panic, and no function does IO.

**The default accounts of MariaDB are out of reach so far.** They log in by `mysql_native_password`, which needs SHA-1,
and this repository has no SHA-1 yet. An account of MariaDB without a password works, and so does every account of
`caching_sha2_password`, the default of MySQL 8.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet. Nothing is proved
about timing either, and the code is not audited.

## What the caller brings

- **The socket**: write what `take_output` answers, hand what you read to `receive`, and close it once a call answers a
  `ConnectionError`. A pool of connections is yours too.
- **TLS, with the check of the certificate and of the name of the server.** At `Event::StartTls` write the output, run
  TLS over the same socket, and only then call `tls_established`. The connection sends the password on that word, so a
  certificate you did not check hands it to whoever answered.
- **The clock.** A connection knows no time, so every timeout is yours.

Nothing random is needed: the one nonce of the login comes from the server.

## Example

```rust
use rattlebell__mysql::{Connection, ConnectionError, Event, Options, Value};

/// The next event, where `read` waits for at least one byte of your socket, and `write` sends to it.
fn next(
    connection: &mut Connection,
    read: &mut impl FnMut() -> Vec<u8>,
    write: &mut impl FnMut(Vec<u8>),
) -> Result<Event, ConnectionError> {
    loop {
        if let Some(event) = connection.next_event()? {
            return Ok(event);
        }
        write(connection.take_output());
        connection.receive(&read())?;
    }
}

let options = Options::new("app").unwrap().with_password("secret").unwrap().with_database("shop").unwrap();
let mut connection = Connection::new(&options);
assert_eq!(next(&mut connection, &mut read, &mut write), Ok(Event::StartTls));
write(connection.take_output());
// Start TLS on the socket here, check the certificate, and move the bytes through it from now on.
connection.tls_established().unwrap();
assert!(matches!(next(&mut connection, &mut read, &mut write), Ok(Event::Ready { .. })));

connection.prepare("SELECT name FROM users WHERE id = ?").unwrap();
let Ok(Event::Prepared(statement)) = next(&mut connection, &mut read, &mut write) else { panic!("refused") };
connection.execute(&statement, &[Value::from(7u64)]).unwrap();
loop {
    match next(&mut connection, &mut read, &mut write).unwrap() {
        Event::Row(row) => println!("{:?}", row),
        Event::Completed(completion) if !completion.has_more_results => break,
        Event::Failed(error) => panic!("{}", error),
        _ => {}
    }
}
```

## API

- `Connection`: one connection from its login on. It has no `Debug`, no comparison, and no `Hash`.
  - `new(options: &Options) -> Connection`.
  - `take_output() -> Vec<u8>`: the bytes to write since the last call.
  - `receive(bytes: &[u8]) -> Result<(), ConnectionError>` and `next_event() -> Result<Option<Event>, ConnectionError>`.
  - `tls_established()`, `query(statement: &str)`, `prepare(statement: &str)`,
    `execute(statement: &Statement, parameters: &[Value])`, `close_statement(statement: &Statement)`, and `ping()`, each
    `-> Result<(), SendError>`.
  - `is_idle() -> bool`: whether it takes a command, and `transaction() -> TransactionState`.
  - `quit(self) -> Vec<u8>`: ends it and answers the last bytes to write.
- `Options`: `new(user)`, `with_password(password)`, and `with_database(database)`, each `-> Result<Options, NulByte>`,
  then `without_tls()` and `with_limits(limits)`.
- `Event`: `StartTls`, `Ready { server_version, connection_id }`, `Columns(columns)`, `Row(values)`,
  `Completed(completion)`, `Prepared(statement)`, and `Failed(error)`.
- `Completion { affected_rows, last_insert_id, warnings, info, has_more_results }`: the end of one result.
- `Value`: `Null`, `Int`, `UInt`, `Double`, `Decimal`, `Text`, `Bytes`, `Json`, `Date`, `Time`, and `DateTime`, for a
  column of a row and for a parameter alike. `Value::from` takes the integers, `bool`, the floats, texts, bytes, the
  types below, and an `Option` of each.
- `Column`: `name`, `original_name`, `table`, `original_table`, `schema`, `type_code`, `collation`, `length`,
  `decimals`, `is_unsigned`, and `is_nullable`.
- `Statement`: a statement the server prepared, with `parameter_count()`.
- `Decimal`: `parse(text)`, at most 81 digits, of which a column holds 65.
- `Date`: `new(year, month, day)`. `Time`: `new(is_negative, hours, minutes, seconds, microseconds)`, a span of at most
  838:59:59.999999. `DateTime`: `new(date, hour, minute, second, microsecond)`. Each has a getter per part.
- `TransactionState`: `None`, `ReadWrite`, `ReadOnly`, or `Unknown`.
- `Limits`: `with_max_packet_bytes(bytes)` and `max_packet_bytes()`.
- The errors, each with `Display`: `ConnectionError`, which ends the connection, with a `ProtocolError` or a
  `ServerError { code, sql_state, message }` in it; `SendError`, a command that was not sent, after which the
  connection stands unless it is `Failed`; `InvalidValue`, what a maker of a value refused; and `NulByte`.

## The answer to a command

One command runs at a time. `is_idle` tells whether the connection takes one, and a command before that is
`SendError::Busy`.

- `query`, a statement as text, and `execute`, a prepared one, answer with one or more results. A result with rows is a
  `Columns`, its `Row`s, and a `Completed`; one without is a `Completed` alone. The last `Completed` has no
  `has_more_results`. A `CALL` has a result for each `SELECT` of the procedure and one at its end.
- `prepare` answers with `Prepared`, `ping` with `Completed`, and `close_statement` with nothing. The warnings of a
  prepare are not counted; `SHOW WARNINGS` lists them.
- `Failed` ends any of them, also after some rows. The connection stands.

**Give every value of a program as a parameter.** The server gets it beside the statement, never as text of it, so no
value can change what the statement does. `query` is for a statement without values.

## Which value a column gives

The type of the column decides, and `query` and `execute` give the same case:

| Column | Value |
|---|---|
| the integers, `YEAR` | `Int`, or `UInt` where it is `UNSIGNED`, as `YEAR` is |
| `FLOAT`, `DOUBLE` | `Double` |
| `DECIMAL` | `Decimal` |
| `CHAR`, `VARCHAR`, the `TEXT` types, `ENUM`, `SET` | `Text` |
| `BINARY`, `VARBINARY`, the `BLOB` types, `BIT` | `Bytes` |
| `JSON` | `Json` on MySQL, `Text` on MariaDB, which stores it as text |
| `DATE`, `TIME`, `DATETIME`, `TIMESTAMP` | `Date`, `Time`, `DateTime` |
| any other, such as `GEOMETRY` or `VECTOR` | `Bytes` |

- A `FLOAT` fits every `f64` exactly, so it comes as a `Double`. The server rounds it to 6 digits in the answer to a
  `query`, but not to an `execute`.
- No column holds an infinity, but an expression that overflows may give one: an `execute` answers it as it is, while
  the server sends 0 to a `query`.
- The text of a column whose bytes are no UTF-8 comes as `Bytes`, and `Column::collation` names its character set.
- A `Date` can hold a month or a day of 0, and a day its month lacks, since MySQL stores them. A `DateTime` names no
  time zone: a `TIMESTAMP` comes in the one of the session.
- JSON is not parsed: `@rattlebell/json` does that under limits of your own.

## Limits

`Limits::default()` holds a packet to 64 MiB, such as one row. A longer one is refused at the header that announces it,
before its content arrives. The columns of one result count together against the same number; a `Column` takes up to
seven times the bytes of its packet, and the connection keeps a copy of each until the rows end. Rows come one at a
time, and no memory is reserved for a count or a length before what it announces is there.

What waits is bounded by you: `receive` keeps the bytes it was given until `next_event` read them, so drain the events
before you read more.

## What it takes and refuses

- **A fault ends the connection.** After bytes that are not the protocol, or an error the server closed the connection
  with, every later call answers the same `ConnectionError`. The command that ran may or may not have done its work.
- **TLS is demanded** unless the options say `without_tls()`. A server without it, or a third party who hides that the
  server has it, is `TlsUnavailable`, and nothing was sent.
- **The password goes out over TLS alone.** With `without_tls()`, `caching_sha2_password` works as long as the server
  has the account in its cache; else it is `PasswordNeedsTls`. The path that encrypts the password with the RSA key of
  the server is left out. Whoever reads a login without TLS gets a hash to try guesses against.
- **One statement per command.** The connection never allows several, so the server refuses `SELECT 1; SELECT 2`.
- **`LOAD DATA LOCAL INFILE` is refused** by the server, since the connection never offers it. A server that asks for a
  file all the same ends the connection.
- **After a `Failed` the state of the transaction is `Unknown`**, since an error does not tell it: a deadlock rolls the
  transaction back, a duplicate key does not. The end of the next command tells it, so a `ping` is enough.
- **The connection speaks utf8mb4.** Do not change that by `SET NAMES`, or your texts are stored as others. One comes
  back as `Bytes` only where its bytes are no UTF-8; else it is a wrong text, and nothing tells you.
- **The message of a `ServerError` can hold values of the statement**, such as the duplicate key: think before you log
  it.
- **Whether an account has a password, and its length, may show in the timing** of the login. The scramble is written
  without a branch or an index that depends on a byte of it, which is no proof about the compiled code.
- **A password is not erased from memory** when an `Options` or a `Connection` ends.

Left out: `mysql_native_password` with a password, `client_ed25519`, and every other method of authentication; the
compression; the reset of a session and the change of its user; cursors, parameters sent in parts, and the attributes of
a query; the tracking of the session state; and the replication protocol and the X protocol.

## Lawful traits

The types derive the lawful `Eq`, `Ord`, and `Hash`, but for these:

- `Options` holds the password, and so do a `Connection` and its output during the login, so neither has `Debug`, a
  comparison, or a `Hash`.
- `Value` holds an `f64`, for which the compiler takes no lawful derive, and `Event` holds a `Value`, so both have only
  the loose `PartialEq`, under which a NaN does not equal itself.
- `Decimal` keeps its digits, so `1.0` and `1.00` differ. The order of digits is no order of numbers, so it has no
  `Ord`.

## License

Apache License 2.0, see [LICENSE](LICENSE).
