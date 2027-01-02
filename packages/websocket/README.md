# @rattlebell/websocket

WebSocket of RFC 6455 for the server and the client, as a state machine without a socket. The handshake is header
values in and header values out. After it a `Connection` takes the bytes a socket received and answers the messages in
them, and takes messages and answers the bytes to write. Bad input is an `Err`, never a panic, and no function does IO.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them, those of `Connection<R>` for
  any `R`. Only `ServerHandshake::read` and `ClientHandshake::finish` run code of the caller, the `as_ref` of the
  headers. They end where it ends for each name and value they are given, and panic only where it panics for one of
  them. Under another status than 101, `finish` reads no header. A `#[total]` caller of these two has goals that the
  default tactic closes, so a project without `proofs/Lib.antt` runs `bell prove --default-tactic` once to get it.
- `receive` answers exactly the message, the `ReceiveError`, or the `None` that `specs/Receiving.antt` gives for the
  bytes so far, and leaves the connection in the state and with the reply that `specs/Connections.antt` states. Unless
  it answers an error, it takes no byte behind the message off `input`.
- No message it answers is beyond the limits: a text or a binary message has at most `max_message_bytes`, and a control
  message at most 125 bytes.
- `send` writes exactly the one frame of the message, with its header in the shortest form and its payload under the
  mask, or answers the one `SendError` that fits. `take_reply` hands out the reply that is due once, and the state it
  leaves is one in which `send` takes that reply.
- `ServerHandshake::read`, `check_origin`, and `accept`, and `ClientHandshake::new`, `headers`, and `finish` answer
  exactly what `specs/Handshakes.antt` gives for the header fields, down to the error and its index. The value of
  `Sec-WebSocket-Accept` is the base64 of the SHA-1 that the RFC defines.
- `close_code`, `status`, and the `headers` of a `RequestError` answer what fits the error, `CloseCode::new` takes
  exactly the codes that a frame may carry, and `Limits::default()` is 1 MiB for each limit.
- `Display` of the errors and of `State` writes exactly their text for a plain `{}`, and fails only when its writer
  does. A later version may word a text anew.

`lemmas/Laws.antt` holds what follows for the proofs of a caller, who imports it from
`Rattle.rattlebell__websocket.specs.Lemmas.Laws`:

- A message that one side sends is received by the other as it was, and exactly the bytes of its frame are taken, if
  the receiver still reads, so is `Open` or `Closing`, stands between two messages, and has limits that hold the
  message.
- However the bytes are cut, calls of `receive` until `None` give the same messages, the same error, and the same
  connection.
- A text is refused with the first byte that no later byte can mend, and not before while more of the text is due.
- A mask that is put on twice is off again.
- A server reads the handshake that a client writes, with its whole offer, and the client takes the answer of the
  server: the first subprotocol of the offer that the server supports.
- Headers leave one result of `ServerHandshake::read` and one of `ClientHandshake::finish`, if `as_ref` gives one text
  for each name and value.

Not proven: that the specs say what RFC 6455 says, which a reader has to compare; which bytes `input` still holds after
an error; what the handshake answers for a type whose `as_ref` does not answer the same text each time; the text
`Display` writes for a hole with options such as `{:>60}`; the text `Debug` writes; and that the memory suffices.

## What the caller brings

- **The HTTP around the handshake.** A server takes a handshake only from a `GET` of HTTP/1.1 or later with a `Host`,
  and limits the size of the header section it reads, since the work of the handshake grows with it. A client writes the
  request line, `Host`, and `Origin` where it wants one. Bytes that arrive right behind the handshake are the first
  frames: hand them to `receive`.
- **The socket**, with TLS under it for `wss`. Its end without a Close is what RFC 6455 calls code 1006.
- **The clock.** A connection knows no time. How often to send a Ping, how long to wait for its Pong, and how long to
  wait for the Close of the peer are deadlines of yours.
- **The random bytes**, 16 for the nonce of a client and 4 for each message it sends, always fresh and from a secure
  source of the system, never from `@rattlebell/rand`. A page may choose the text a client sends, and a masking key it
  could foresee would let it choose the bytes a proxy on the way reads as HTTP.

## Example

```rust
use rattlebell__websocket::{Connection, Limits, Message, Server, ServerHandshake};

let request = [
    ("Host", "example.com"),
    ("Upgrade", "websocket"),
    ("Connection", "Upgrade"),
    ("Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ=="),
    ("Sec-WebSocket-Version", "13"),
    ("Sec-WebSocket-Protocol", "chat.v2, chat.v1"),
    ("Origin", "https://example.com"),
];
let handshake = ServerHandshake::read(&request).unwrap();
handshake.check_origin(&["https://example.com"]).unwrap(); // or answer with the status of the error
let acceptance = handshake.accept(&["chat.v1"]); // write the status 101 and `acceptance.headers`
assert_eq!(acceptance.subprotocol.as_deref(), Some("chat.v1"));

let mut connection = Connection::<Server>::new(Limits::default());
let mut input: &[u8] = &[0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58]; // what the socket read
while let Some(message) = connection.receive(&mut input).unwrap() {
    assert_eq!(message, Message::Text(String::from("Hello")));
    let bytes = connection.send(&message).unwrap(); // write them to the socket
    assert_eq!(bytes, b"\x81\x05Hello");
}
```

The loop of a program is always this: read, `receive` until it answers `None`, then send what `take_reply` answers, the
Pong or the Close that is due, and act on `state`. After an `Err` of `receive` the reply due is the Close that tells the
peer why.

A client starts with `ClientHandshake::new(nonce, subprotocols)`, writes its `headers`, and hands the response to
`finish`. Its `Connection::<Client>` works alike, but `send` takes a masking key too.

## A server checks the origin

Any page may open a WebSocket to any server, and the browser sends the cookies of the user along. Nothing like CORS
stands in between. So a server that knows its users by cookies calls `check_origin` with the origins of its own pages
before it accepts, or a foreign page reads and writes as the user.

A request without `Origin` passes, since it comes from no browser, and such a client can claim any origin. The check
guards the users of browsers and is no login. The origin `null` never passes, even when the list names it, since every
page can take it on.

## API

- `ServerHandshake`: the handshake a client asked for.
  - `read(headers: &[(N, V)]) -> Result<ServerHandshake, RequestError>`, where `N` and `V` are any `AsRef<str>`. A field
    that stands twice in the request is two pairs.
  - `subprotocols() -> &[String]`, the favourite of the client first, and `origin() -> Option<&str>`.
  - `check_origin(allowed: &[&str]) -> Result<(), RequestError>`: each entry is a whole origin, such as
    `https://example.com:8443`.
  - `accept(supported: &[&str]) -> Acceptance { headers, subprotocol }`: the response, with the first subprotocol of the
    client that `supported` holds.
- `ClientHandshake`: `new(nonce: [u8; 16], subprotocols: &[&str]) -> Result<ClientHandshake, SubprotocolError>`,
  `headers()`, and `finish(status, headers) -> Result<Option<String>, ResponseError>`, which answers the subprotocol in
  use.
- `Connection<R>`: one connection after its handshake, where `R` is `Server` or `Client`, both of the sealed trait
  `Role`. It may hold a part of a message, so it has no `Debug`.
  - `new(limits: Limits) -> Connection<R>`.
  - `receive(input: &mut &[u8]) -> Result<Option<Message>, ReceiveError>`: the next whole message. It takes what it read
    off the front of `input` and answers `None` once that needs more bytes.
  - `take_reply() -> Option<Message>`: the Pong or the Close the connection owes the peer, once. Give it to `send`.
  - `send(message: &Message) -> Result<Vec<u8>, SendError>` of a server, and
    `send(message: &Message, masking_key: [u8; 4])` of a client: the bytes of one frame.
  - `state() -> State`.
- `Message`: `Text(String)`, `Binary(Vec<u8>)`, `Ping(Vec<u8>)`, `Pong(Vec<u8>)`, and `Close(Option<CloseReason>)`.
- `CloseReason { code, text }`, and `CloseCode`, a code a frame may carry: `new(code: u16) -> Option<CloseCode>`,
  `value()`, and a constant for each one the RFC or the registry of IANA gives a meaning.
- `Limits`: `with_max_frame_bytes`, `with_max_message_bytes`, and a getter for each.
- The errors, each with `Display`: `RequestError`, whose `status()` and `headers()` are the response that refuses the
  handshake; `ResponseError`, `HeaderError`, and `SubprotocolError`; `ReceiveError`, whose `close_code()` is the code of
  the Close that is due; and `SendError`, a message that was not sent.

## The closing handshake

| `state()` | What it says | What it still sends | What the caller does |
| --- | --- | --- | --- |
| `Open` | No side has closed. | Everything. | Go on. |
| `Closing` | This side sent its Close. | Ping and Pong. | Read on, up to a deadline of its own. |
| `CloseDue` | The peer closed or broke the protocol. | A Close. | Send what `take_reply` answers, or another Close. |
| `Closed` | Both sides are done. | Nothing. | End the TCP connection. |

In `Closed` a server ends the TCP connection at once. A client gives the server a moment to do so first, by RFC 6455,
section 7.1.1. In `CloseDue` and `Closed`, `receive` drops what arrives. The echo of a Close carries its code and no
text.

## Limits

`Limits::default()` holds each frame and each message to 1 MiB. A frame beyond a limit is refused at its header with
code 1009, before its payload arrives, and no memory is reserved for a length before the bytes are there. A control
frame counts for neither limit, since the protocol holds it to 125 bytes. A connection holds at most one message, one
control frame, and one reply: of many pings, only the latest is answered, as RFC 6455, section 5.5.3, allows.

`receive` hands out one message at a time, so what waits is the `input` you still hold.

## What it takes and refuses

- **The protocol is checked in full**: the direction of the mask, reserved bits and opcodes, the shortest form of a
  length, the order of fragments, and UTF-8 as its bytes arrive, across fragments. The first fault ends the connection.
- **A text or a binary message is sent as one frame.** Fragments are received and joined, never sent.
- **Extensions are left out**, the compression of RFC 7692 among them. A server declines every offer by its silence, and
  a client refuses a response that names one.
- **WebSocket over HTTP/2 and HTTP/3** (RFC 8441, RFC 9220) has another handshake, which is left out.

## License

Apache License 2.0, see [LICENSE](LICENSE).
