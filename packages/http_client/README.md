# @rattlebell/http_client

The client side of HTTP/1.1 by RFC 9110 and RFC 9112, as values and one state machine without a socket: bytes in, bytes
out. A `Request` names what the caller connects to, an `Exchange` writes it, reads its response, and says whether the
connection can serve another one. A redirect policy, the retry rules, `Retry-After`, a tunnel through a proxy, and
helpers for JSON, forms, and basic and bearer authentication come with it. Bad input is an `Err`, never a panic, and no
function does IO.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

## What the caller brings

- The socket: connect to `Request::endpoint()`, write the bytes an exchange answers, and hand over the bytes read.
- TLS, when `endpoint().is_tls()` says so, with the check of the certificate against `endpoint().host()`.
- The clock: `Response::retry_after` takes the time as a `DateTime` of `rattlebell__datetime`.
- Every wait and every timeout. The package bounds memory and work, but a server that sends nothing is for the caller to
  give up on.

It needs no randomness.

## Example

```rust
use rattlebell__http_client::{Connection, Event, Exchange, Limits, Method, Request};
use rattlebell__url::parse;

let url = parse("https://example.com/items?page=2").unwrap();
let request = Request::new(Method::Get, &url).unwrap().with_header("accept", "text/plain").unwrap();
assert_eq!(request.endpoint().to_string(), "example.com:443");
assert!(request.endpoint().is_tls());

let (mut exchange, to_write) = Exchange::start(&request, Limits::default());
assert_eq!(to_write, b"GET /items?page=2 HTTP/1.1\r\nhost: example.com\r\naccept: text/plain\r\n\r\n");

let mut received = [&b"HTTP/1.1 200 OK\r\ncontent-le"[..], &b"ngth: 5\r\n\r\nhello"[..]].into_iter();
let mut body = Vec::new();
loop {
    match exchange.next_event().unwrap() {
        Some(Event::Interim(_)) => {}
        Some(Event::Response(response)) => assert_eq!(response.status(), 200),
        Some(Event::Body(part)) => body.extend_from_slice(&part),
        Some(Event::End { .. }) => break,
        // More bytes are due: here the caller reads its socket.
        None => match received.next() {
            Some(part) => exchange.receive(part),
            None => exchange.receive_end(),
        },
    }
}
assert_eq!(body, b"hello");
assert_eq!(exchange.finish(), Connection::Reusable);
```

## API

- `Method`: `Get`, `Head`, `Post`, `Put`, `Delete`, `Options`, `Trace`, `Patch`, and `Extension(ExtensionMethod)`, which
  only `Method::parse(text)` makes. `as_str()` and `is_idempotent()`. `CONNECT` is a `Tunnel`.
- `Request::new(method, &url) -> Result<Request, RequestError>` over a `Url` of `rattlebell__url`, then
  - `with_header(name, value)`, which replaces a header of the same name; `with_credential(name, value)`, the same for a
    secret such as an API key; `with_authorization(authorization)`;
  - `with_body(body)`, `with_json(&value)` over a `Value` of `rattlebell__json`, `with_form(&pairs)`;
  - `method()`, `url()`, `endpoint()`, `headers()`, `body()`, and `may_retry(failure) -> bool`.
- `Body`: `Empty`, `Whole(Vec<u8>)`, `Sized(u64)` for a known length, and `Chunked`.
- `Endpoint`: `host()`, `port()`, `is_tls()`, and `Display` as `host:port`, which `TcpStream::connect` takes.
- `Authorization::basic(user, password)` (RFC 7617) and `Authorization::bearer(token)` (RFC 6750), each a
  `Result<Authorization, AuthorizationError>`.
- `Tunnel::new(&endpoint)`, with `with_header` and `with_proxy_authorization`: a `CONNECT` for a proxy.
- `Exchange`, one request and its response on one connection:
  - `start(&request, limits)` and `connect(&tunnel, limits)` answer the exchange and the bytes to write;
  - `send_body(data)` and `finish_body()` answer the bytes to write for a `Sized` or a `Chunked` body;
  - `receive(data)` takes the bytes read, and `receive_end()` says that the server closed its side;
  - `next_event() -> Result<Option<Event>, ResponseError>`: `None` says that more bytes are due;
  - `finish() -> Connection`.
- `Event`: `Interim(Response)` for a 1xx but 101, `Response(Response)`, `Body(Vec<u8>)`, `End { trailers }`.
- `Connection`: `Reusable`, `MustClose`, and `HandedOver { received }` after a 101 or the 2xx of a tunnel, with the
  first bytes of the new protocol.
- `Response`: `status()`, `headers()`, and `retry_after(now) -> Result<Option<Duration>, RetryAfterError>`.
- `Headers`: `get(name)`, `get_str(name)`, `get_all(name)`, `iter()`, `len()`, `is_empty()`; names in any case.
- `RedirectPolicy`: the public fields `max_redirects` and `is_downgrade_allowed`, `Default`, and
  `next_request(&request, &response, followed) -> Result<Option<Request>, RedirectError>`.
- `Failure`: `NotSent`, `ConnectionLost`, `Status(u16)`, for `Request::may_retry`.
- `Limits`: one public field for each bound below, and `Default`. Write
  `Limits { max_head_bytes: 1024, ..Limits::default() }`, so that a bound added later does not break the call.
- `RequestError`, `AuthorizationError`, `SendError`, `ResponseError`, `RedirectError`, `RetryAfterError`, each with
  `Display`.

## A request

- The URL is absolute, of scheme `http` or `https`, without user info. Its host is an IP address or a name of letters,
  digits, `-`, `.`, and `_`: a percent escape or a sub-delimiter, which two resolvers may read two ways, is refused.
- A header name is a token; a value holds no control byte but a tab and neither starts nor ends with whitespace, so no
  header can split the request. `host`, `content-length`, and `transfer-encoding` are the package's to write, and
  `proxy-authorization` belongs to a `Tunnel`. No error shows a value.
- `Body::Chunked` needs a server that speaks HTTP/1.1. A `TRACE` takes no body.

## A response

- The rules against response smuggling are strict. A `content-length` beside a `transfer-encoding`, two lengths that
  differ, a length that is no number, a `transfer-encoding` other than `chunked` alone or over HTTP/1.0, and an interim
  response that declares a body are faults. So are a bare CR or LF, whitespace before the colon of a field, and a 101 to
  a protocol the request did not offer in `upgrade`.
- Repeated lengths of one value count as that value, and a folded field line is joined with a space, as the RFC asks.
- After a `ResponseError` the connection must close. After `ClosedBeforeResponse` on a connection that served an
  exchange before, the server most likely closed it while it was idle: `Failure::ConnectionLost` says whether to try
  again.
- Call `receive_end` for a clean end alone, under TLS its `close_notify`, because a body until close cannot tell a cut
  from its end.
- The work is linear in the received bytes, however they are cut, and the bounds are, each a field of `Limits`:

| Field | Bound | Default |
| --- | --- | --- |
| `max_head_bytes` | bytes of a head, and of the trailers | 64 KiB |
| `max_fields` | fields of a head, and of the trailers | 128 |
| `max_interim_responses` | interim responses | 16 |
| `max_chunk_line_bytes` | bytes of the line of a chunk size, with its extensions | 4 KiB |
| `max_body_bytes` | bytes of a body | 64 MiB |

## Redirects and retries

- 301, 302, 303, 307, and 308 with a `location` are followed, 10 at most. A 303 turns every method but `HEAD` into
  `GET`, a 301 and a 302 turn `POST` into `GET`, and a turn to `GET` drops the body and the headers that describe it. A
  307 and a 308 keep both, so they may carry the body to another server.
- A redirect from https to http is refused unless the policy allows it.
- Another scheme, host, or port gets no credential: no `authorization`, no `cookie`, and no header set by
  `with_credential`. One set by `with_header` under another name goes along.
- The server chooses where a redirect leads, inner addresses among them, so a caller that must not reach those checks
  `endpoint()` of each next request, and the address its host resolves to.
- A request that was never sent may be sent again. After a lost connection, and after 408, 429, 502, 503, or 504, only
  one of an idempotent method may be. How often is for the caller to say.
- `retry_after` reads seconds and the three date layouts of RFC 9110. The server chooses the wait, so cap it.

## Left out

- Pipelining: one exchange at a time per connection.
- The trailers of a request, and the absolute-form of a target, which a proxy without a tunnel needs.
- Transfer codings other than `chunked`, and the decoding of a `content-encoding`: the body comes as sent.
- A store of cookies.
- The repair of a `location` that is no URI reference, such as one with a space.
- The version of a response, which decides only whether the connection persists.

## Lawful traits

Every public type derives the lawful `Eq`, `Ord`, and `Hash`, but for two. `Authorization` holds a secret, so it has no
`Debug`, no comparison, and no hash. `Exchange` holds received bytes not yet read, a cookie among them, so it has none
of them either.

`Debug` of `Headers`, and with it of `Request`, `Tunnel`, and `Response`, shows `***` for `authorization`,
`proxy-authorization`, `cookie`, `set-cookie`, and each header set by `with_credential`. `Debug` of `Body`, `Event`, and
`Connection` shows the count of the bytes and never the bytes. A secret in a URL is shown, so keep it out of there.

## License

Apache License 2.0, see [LICENSE](LICENSE).
