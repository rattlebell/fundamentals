# @rattlebell/redis

The client side of the protocol of Redis and Valkey, RESP2 and RESP3, as a state machine without a socket. A
`Connection` takes commands and the bytes a server sent, and answers the bytes to write and the events that came of
them: the reply of each command, the outcome of a transaction, and the messages of publish and subscribe. Bad input is
an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total, but for the `Debug` of the types named below: none panics and each ends, so a `#[total]`
  caller can call them.
- A builder of `commands` returns exactly the parts of its command, for each option its types hold. `Command::encode`
  writes exactly these parts, each behind its length, as `specs/Wire.antt` states it.
- A reader of `commands` or of a `Reply` returns exactly what the reply says, or the error that fits.
- A `Decoder` goes through the bytes it received by the steps of `specs/Decoding.antt`: each call returns the frame, the
  fault with its kind and offset, or `None` that these steps give. They refuse what is beyond a limit at the header that
  announces it.
- A `Connection` does with each call exactly what `specs/Connecting.antt` states: the request it takes or the reason not
  to, the bytes it writes, the events it answers, and the error it ends with.
- Two replies are equal under `==` exactly if they are the same value, and equal replies have one hash.
- `Display` of the errors and of `StreamId` writes exactly their text for a plain `{}`, and fails only when its writer
  does.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, who imports it from
`Rattle.rattlebell__redis.specs.Lemmas.Laws`:

- A frame of RESP2 or RESP3 that is written within the limits is read as itself, and exactly its bytes are taken. The
  bytes a decoder took for a frame spell that frame, within the limits on its size, its elements, and its depth.
- Where the bytes of a stream are cut changes no frame, no fault, and no state of the decoder.
- The bytes of a command are read as the array of its parts, within the limits, and no other command starts with them,
  whatever follows. So no argument ends early or starts another command.
- Requests are answered in the order they were sent, where no script waits for its reply. No byte of a request goes to
  the output before the handshake is answered. An error is answered again to every later call.
- The contracts of `next_frame`, of `next_event`, and of `ServerError` state a relation, and it leaves one result: for
  each state of a `Decoder` or a `Connection` there is one answer and one state after it, and for each text of an error
  one `ServerError`.
- `==` of two replies says that they are one value.
- `StreamId::parse` gives back the id that its `Display` wrote.

Not proven: that the specs say what the specification of RESP and the servers say, which a reader has to compare; the
text `Display` writes for a hole with options such as `{:>60}`; the text `Debug` writes; and that the memory and the
stack suffice. The `Debug` of `Reply`, `Frame`, `Event`, `Execution`, and `Decoder` is partial.

## What the caller brings

- **The socket**, with its TLS where the server asks for it: write what `take_output` answers, hand what you read to
  `receive`, and close it once a call answers a `ConnectionError`.
- **The clock.** A connection knows no time, so a timeout is yours, also that of a blocking command, which the server
  ends by itself only at the wait you gave it.
- **The SHA-1 of a script**, if you want to send it by digest from the first call on. `Script::loaded` takes the digest
  from the server instead.
- **The random token of a lock**, and the choice of a server: a `MOVED` is an error like any other, and following a
  cluster is left to you.

## Example

```rust
use rattlebell__redis::commands::{self, Expiry, SetOptions};
use rattlebell__redis::{Connection, Event, Options, Protocol, Reply};

let mut connection = Connection::new(&Options::new(Protocol::Resp3));
let lock = SetOptions::default().if_absent().expire(Expiry::Seconds(30));
let request = connection.send(&commands::set_with(b"lock", b"token", &lock)).unwrap();
let hello = connection.take_output(); // write it to the socket

connection.receive(b"%1\r\n$6\r\nserver\r\n$5\r\nredis\r\n").unwrap(); // what the socket read
assert!(matches!(connection.next_event(), Ok(Some(Event::Ready { .. }))));
let set = connection.take_output(); // the commands follow once the server took the handshake

connection.receive(b"+OK\r\n").unwrap();
let reply = Reply::Simple(b"OK".to_vec());
assert_eq!(connection.next_event(), Ok(Some(Event::Reply { request, reply })));
assert_eq!(connection.next_event(), Ok(None));
```

The loop of a program is always this: send, write `take_output`, read, `receive`, then `next_event` until it answers
`None`, and `take_output` again, since an event can bring bytes to write.

## API

- `Connection`: one connection from its handshake on. It has no `Debug`, no comparison, and no `Hash`.
  - `new(options: &Options) -> Connection`.
  - `send(command: &Command)`, `send_transaction(commands: &[Command])`, and
    `send_script(script: &Script, keys, arguments)`, each `-> Result<RequestId, SendError>`. Any number may be sent
    before the first reply comes; each event names its request.
  - `subscribe(channels)`, `psubscribe(patterns)`, `unsubscribe(channels)`, and `punsubscribe(patterns)`, each of a
    `&[&[u8]]`, also `-> Result<RequestId, SendError>`.
  - `take_output() -> Vec<u8>`: the bytes to write since the last call.
  - `receive(bytes: &[u8]) -> Result<(), ConnectionError>` and `next_event() -> Result<Option<Event>, ConnectionError>`.
  - `pending() -> usize`: how many requests have no event yet.
- `Options`: `new(protocol)`, `with_password(password)`, `with_user(user, password)`, `with_client_name(name)`,
  `with_database(number)`, and `with_limits(limits)`. `Protocol` is `Resp2`, which every server speaks, or `Resp3`, of
  Redis 6 and later and of Valkey.
- `Event`: `Ready { hello }`, `Reply { request, reply }`, `Executed { request, execution }`,
  `Subscribed { request, subscriptions }`, `Message { pattern, channel, payload }`, and `Push { kind, data }`.
- `Execution`: what came of a transaction: `Done(replies)`, `Conflict` after a watched key changed,
  `Refused { command, error }`, and `Separate { error, replies }` where the server refused `MULTI` itself.
- `Command`: `new(name)`, `arg(argument)`, `args(arguments)`, `name()`, `arguments()`, and `encode()`. Every argument is
  sent with its length, so no value can end it early or start another command.
- `commands`: the builders, the types of their options, and the readers, each below.
- `Script`: `new(source, digest)` with the SHA-1 as 20 bytes, `loaded(source, reply)` with the reply of `SCRIPT LOAD`,
  `by_digest(keys, arguments)`, and `by_source(keys, arguments)`.
- `Reply`: `Null`, `Simple`, `Bulk`, `Error`, `Integer`, `Boolean`, `Double`, `BigNumber`, `Verbatim`, `Array`, `Set`,
  and `Map`. `is_null`, `as_bytes`, `as_i64`, `as_f64`, `as_bool`, `into_result`, `into_bytes`, `into_items`, and
  `into_pairs` read the form of RESP2 and that of RESP3 alike.
- `Decoder`: the frames of a stream without a connection: `new(limits)`, `receive(bytes)`, and
  `next_frame() -> Result<Option<Frame>, ProtocolError>`. `Frame` is a `Reply` or a `Push { kind, data }`.
- `Limits`: `with_max_depth`, `with_max_elements`, `with_max_line_bytes`, `with_max_frame_bytes`, and a getter for each.
- The errors, each with `Display`: `ServerError { code, message }`, with a code such as `WRONGTYPE`, `MOVED`, or
  `NOSCRIPT`; `ProtocolError { kind, offset }` with a `ProtocolErrorKind`; `ConnectionError`, a protocol error, a
  refused handshake, or `TransactionOpen(error)`, a transaction the server did not end; `SendError`, a request that was
  not sent; and `ReplyError`, a reply that is an error or has another form than its reader expects.

### The builders of `commands`

Each is a function named as its command, which answers a `Command`. A further argument the command takes, such as
`COUNT` and a number after an `xrange`, is a `Command::arg` behind it, and any other command is a `Command::new`. The
doc comment of a builder names the version of Redis it needs where Redis 5 does not know it.

- Strings and counters: `get`, `set`, `set_with`, `getdel`, `getex`, `mget`, `mset`, `incr`, `incrby`, `incrbyfloat`.
- Keys: `del`, `unlink`, `exists`, `expire`, `expire_with`, `persist`, `ttl`, `pttl`.
- Hashes: `hget`, `hset`, `hsetnx`, `hmget`, `hgetall`, `hdel`, `hexists`, `hlen`, `hkeys`, `hvals`, `hincrby`,
  `hincrbyfloat`.
- Lists: `lpush`, `rpush`, `lpop`, `rpop`, `lmove`, `llen`, `lrange`, `lrem`, `ltrim`, `blpop`, `brpop`, `blmove`.
- Sets: `sadd`, `srem`, `smembers`, `sismember`, `smismember`, `scard`, `spop`.
- Sorted sets: `zadd`, `zadd_with`, `zincrby`, `zrem`, `zcard`, `zscore`, `zrank`, `zcount`, `zrange`,
  `zrange_withscores`, `zrangebyscore`, `zremrangebyscore`, `zremrangebyrank`, `zpopmin`, `zpopmax`, `bzpopmin`,
  `bzpopmax`.
- Streams: `xadd`, `xadd_with`, `xlen`, `xdel`, `xtrim`, `xrange`, `xread`, `xgroup_create`, `xgroup_create_mkstream`,
  `xgroup_destroy`, `xreadgroup`, `xack`, `xpending`, `xpending_range`, `xautoclaim`.
- Iteration: `scan`, `hscan`, `sscan`, `zscan`.
- Scripts: `eval`, `evalsha`, `script_load`.
- The server and messages: `ping`, `watch`, `unwatch`, `publish`.

### The options of `commands`

Each struct has `default()` for no option and a method per option.

- `SetOptions`: `if_absent` or `if_present`, `expire(expiry)` or `keep_ttl`, and `return_old`. The last call of two that
  exclude each other holds.
- `ZaddOptions`: `with_condition(condition)` and `count_changed`.
- `XaddOptions`: `with_id(id)`, `with_trim(trim)`, and `only_existing`.
- `ReadOptions`: `with_count(count)` and `with_wait(wait)`.
- `ScanOptions`: `matching(pattern)` and `with_count(count)`.
- `Condition`: `IfAbsent`, `IfPresent`, `IfGreater`, `IfLess`. `Expiry`: `Seconds`, `Milliseconds`, `AtSeconds`,
  `AtMilliseconds`. `Wait`: `Forever`, `Milliseconds`. `ListEnd`: `Left`, `Right`. `ScoreBound`: `Inclusive`,
  `Exclusive`. `Trim`: `MaxLength`, `MinId`, and both with `About` before them.
- `StreamId { milliseconds, sequence }`: the id of an entry, with `parse(text)`, `Display`, `MIN`, and `MAX`.
  `StreamStart`: `End` or `After(id)`. `GroupStart`: `New` or `After(id)`.

### The readers of `commands`

Each takes the reply of its commands under either protocol: `read_name_page` for `scan` and `sscan`, `read_field_page`
for `hscan`, and `read_scored_page` for `zscan`, each a `ScanPage { cursor, items }`; `read_popped` for `blpop` and
`brpop`, `read_popped_member` for `bzpopmin` and `bzpopmax`, `read_scored_members`, `read_entries` for `xrange`,
`read_streams` for `xread` and `xreadgroup`, `read_claimed` for `xautoclaim`, and `read_pending_entries` for
`xpending_range`.

## Limits

`Limits::default()` holds each frame, one whole reply or push, to a depth of 32, 1,048,576 elements, lines of 64 KiB,
and 64 MiB in all. A frame beyond a limit is refused at the header that announces it, before its content arrives, and
no memory is reserved for a count or a length before what it announces is there. The element limit is what bounds the
memory of a frame of tiny elements, since a `Reply` takes far more memory than the three bytes a null needs. A drop, a
clone, a comparison, a hash, and a `Debug` of a reply recurse once per level, so raise the depth only as far as your
stack allows.

What waits is bounded by you: `receive` keeps the bytes it was given until `next_event` read them, so drain the events
before you read more, and `pending` tells how many requests are open.

## What it takes and refuses

- **A fault ends the connection.** After bytes that are not the protocol, a reply no request waits for, or a refused
  handshake, every later call answers the same `ConnectionError`. The requests without an event may or may not have
  run.
- **A transaction left open ends the connection.** A server before Redis 6.0.6 may refuse `EXEC` without ending the
  transaction, as with `BUSY`, and would only queue what follows. So after the `Executed` event every call answers
  `ConnectionError::TransactionOpen` with the error of `EXEC`.
- **RESP2 and RESP3 need no setting to be read.** Under RESP2 no `HELLO` is sent, so it reaches servers before Redis 6.
  Attributes of RESP3 are read and dropped. Its streamed strings and aggregates are refused, since no server sends them.
- **Requests wait for the handshake.** What you send before the server took the password and the database is written
  once it has, so no command runs as another user or on another database.
- **Commands that change how the server answers are refused** by `send` with `SendError::Reserved`: `HELLO`, `RESET`,
  `MULTI`, `EXEC`, `DISCARD`, the commands to subscribe and unsubscribe, `MONITOR`, `SYNC`, `PSYNC`, `REPLCONF`, and
  `CLIENT REPLY`. `send_transaction` and `subscribe` with its siblings send what is needed of them. A transaction takes
  no `WATCH`, which `send` takes before it.
- **Under RESP2 a subscribed connection takes only `PING` and more subscriptions**, as the server does; anything else is
  `SendError::Subscribed`. Sharded publish and subscribe is left out.
- **A script goes out by its digest.** Where the server answers `NOSCRIPT`, the connection sends `EVAL` with the source
  under the same request, and you see the final reply alone. A command sent after the script and before that answer runs
  before the script then, so wait for its event first where the order matters. For the same reason a connection of RESP2
  takes no `subscribe` while it waits for that answer: `SendError::ScriptUnanswered`.
- **The message of a refused handshake is cut before its first quote mark**, since a server that knows no `HELLO`
  repeats the password there. The message of any other server error may repeat parts of your command: think before you
  log it.
- **A password is not erased from memory** when an `Options` or a `Connection` ends.

## Lawful traits

The types derive the lawful `Eq`, `Ord`, and `Hash`, but for these:

- `Reply` holds replies, for which no derive is total, so its `Clone`, `PartialEq`, `Eq`, and `Hash` are written by hand
  and their laws proven. They give what a derive gives.
- `Options` holds the password, and so does the output of a `Connection`, so neither has `Debug`, a comparison, or a
  `Hash`.
- `Double` is an `f64` held by its bits, so its equality is that of the bits, with one NaN that equals itself, and
  `0.0` and `-0.0` differ. An order of bits is no order of numbers, so `Double` has no `Ord`, and neither has a type
  that holds one: `Reply`, `Frame`, `Event`, `Execution`, `ScoredMember`, `PoppedMember`, and
  `ScanPage<ScoredMember>`. A `ScanPage` of names or of fields has an order.
- `ScoreBound` holds an `f64`, for which the compiler takes no lawful derive, so it has none of them.
- `Decoder` has no comparison and no `Hash`: two decoders at the same place of a stream can hold it in different
  buffers.

## License

Apache License 2.0, see [LICENSE](LICENSE).
