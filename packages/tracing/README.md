# @rattlebell/tracing

The data of logs and spans, and their forms on the wire: the headers of W3C Trace Context, read and written; the JSON of
OTLP over HTTP; a line for a terminal; and a line of JSON for a log collector. Beside them a filter by level and target,
and a type that marks a value as secret. Bad input is an `Err`, never a panic, and no function does IO.

**The caller brings** the time, the random bytes of the ids, and everything that sends: the package reads no clock, draws
no randomness, and opens no connection. There is no ambient current span; a program passes its span on.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total: none panics and each ends, so a `#[total]` caller can call them.
- `from_traceparent`, `TraceState::parse`, and `Filter::parse`, and the two with a limit of the caller, return exactly
  what `specs/Contexts.antt`, `specs/Tracestate.antt`, and `specs/Filters.antt` compute for the text: what it says, or
  the first fault with its index. `traceparent()` and `Display` of a `TraceState` write exactly the header.
- `enabled` answers by the longest directive that covers the target.
- `to_line`, `to_json_line`, `otlp_traces`, and `otlp_logs` return exactly the text of `specs/Lines.antt`,
  `specs/JsonLines.antt`, and `specs/Otlp.antt`.
- A `Sampler` takes a trace exactly when the last 7 bytes of its id reach the threshold, which leaves of the 2^56 values
  the share that the ratio names, rounded to the nearest whole number.
- `Attributes`, `TraceState`, and `Span` hold after each change exactly what they held, what was given, and what their
  limits leave of it. `Attributes` and `Span` count what was dropped, a `TraceState` does not. An `EndedSpan` ends no
  earlier than it starts.
- Every other function returns exactly the part, the number, or the value it names, and so does each `From`.
- `Display` of each type writes exactly its text for a plain `{}`.
- `==` of a `Value` or of `Attributes` holds exactly for the same value, equal values hash alike, and a clone is the same
  value.

`lemmas/Laws.antt` holds what follows for the proofs of a caller. Import it from
`Rattle.rattlebell__tracing.specs.Lemmas.Laws`:

- A written `traceparent` has 55 bytes and reads back to the same ids and the same flag, and a written `tracestate` to the
  same state. The text of an id has two digits for each byte.
- A filter answers the same in whatever order its text names the directives, and where a level passes, a higher one does.
- After an `insert`, attributes hold the new value under its key and what they held before under every other, and no key
  twice. An empty key changes no entry and counts one more as dropped. In a `TraceState` the new entry stands first, and
  only the last one of a full list goes, for a new key.
- A value held to limits nests no deeper than they allow, no text and no bytes in it are longer, the keys of a map
  aside, and holding it again changes nothing.
- A sampler takes each trace that one of a lower ratio takes.
- No line holds a character that the escape rule names, whatever the texts in it hold.

Not proven: that the specs say what the standards say, which a reader has to compare; the text that `Debug` writes; any
text for a hole with options such as `{:>60}`; and that the memory and the stack suffice.

## Example

```rust
use rattlebell__tracing::{
    otlp_traces, Attributes, Filter, Level, LogRecord, Sampler, Secret, Span, SpanContext, SpanId, SpanKind, Status,
    Timestamp, TraceId, TraceState,
};

// What the caller brings: the headers, the time, and random bytes.
let traceparent = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
let tracestate = "congo=t61rcWkgMzE";
let start = Timestamp::from_unix_nanos(1_766_461_208_160_000_000);
let trace_id = TraceId::from_bytes([7; 16]).unwrap();
let span_id = SpanId::from_bytes([9; 8]).unwrap();

// A span under the caller of the request, or one that starts a trace.
let mut span = match SpanContext::from_traceparent(traceparent) {
    Ok(parent) => {
        let state = TraceState::parse(tracestate).unwrap_or_default();
        Span::child(&parent.with_state(state), span_id, "http", "GET", start)
    }
    Err(_) => {
        let sampled = Sampler::from_ratio(0.1).unwrap().samples(&trace_id);
        Span::root(SpanContext::new(trace_id, span_id, sampled), "http", "GET", start)
    }
}
.with_kind(SpanKind::Server);
span.set_name("GET /users");
span.set_attribute("http.response.status_code", 500);
span.set_attribute("http.request.header.authorization", Secret::new("Bearer abc"));

// A log record of that span.
let filter = Filter::parse("info,http=debug").unwrap();
if filter.enabled("http", Level::Debug) {
    let mut record = LogRecord::new(start, Level::Debug, "http", "no user \n\"root\"");
    record.context = Some(span.context().clone());
    assert_eq!(
        record.to_line(),
        "2025-12-23T03:40:08.16Z DEBUG http: \"no user \\n\\\"root\\\"\" \
         trace_id=4bf92f3577b34da6a3ce929d0e0e4736 span_id=0909090909090909"
    );
}

span.set_status(Status::Error(String::from("database down")));
let ended = span.end(Timestamp::from_unix_nanos(1_766_461_208_172_345_000));
assert_eq!(
    ended.to_line(),
    "2025-12-23T03:40:08.16Z SPAN  http: GET /users \
     {http.response.status_code=500 http.request.header.authorization=[redacted]} \
     kind=server duration=12.345ms status=error(\"database down\") \
     trace_id=4bf92f3577b34da6a3ce929d0e0e4736 span_id=0909090909090909 parent_id=00f067aa0ba902b7"
);

// The body of a POST to /v1/traces, which the caller sends as application/json.
let resource = Attributes::new().with("service.name", "shop");
let body = otlp_traces(&resource, &[ended]);
```

## API

**The data**

- `Timestamp`: nanoseconds since the Unix epoch. `from_unix_nanos(u64)`,
  `from_system_time(SystemTime) -> Result<Timestamp, TimestampOutOfRange>`, `unix_nanos()`, and `Display` as RFC 3339 in
  UTC.
- `TraceId` and `SpanId`, which are `Id<16>` and `Id<8>`: `from_bytes([u8; N]) -> Result<Id<N>, ZeroId>`, `to_bytes()`,
  and `Display` as lower-case hex. All zero bytes are no id.
- `Level`: `Trace`, `Debug`, `Info`, `Warn`, `Error`, `Fatal`, in this order, with `name()`, `severity_number()`, and
  `Display`, which writes the name.
- `Value`: `Empty`, `String`, `Bool`, `Int`, `Double`, `Bytes`, `Array`, `Map`, `Redacted`. It comes `From` text, `bool`,
  `f64`, every integer up to 64 bits, `Vec<Value>`, `Attributes`, and a `Secret`. An integer above `i64::MAX` becomes its
  decimal text, as OpenTelemetry says.
- `Double`: a float held by its bits, `Double::from(f64)`, `get()`, and `Display`.
- `Attributes`: values under unique keys, in the order of insertion. `new`, `insert(key, value)`, `with(key, value)`,
  `get(key)`, `len`, `is_empty`, `iter()` (also by `for (key, value) in &attributes`), `dropped()`, and
  `limited(&limits)`. `insert` replaces the value of a present key; an empty key drops the attribute and counts it.
- `Entries`: the iterator of `Attributes::iter`, with items `(&str, &Value)`.
- `Limits`: `with_max_items` (128: the attributes of one collection, and the events and the links of a span),
  `with_max_value_length` (no limit), `with_max_value_depth` (64), and a getter for each. `Limits::default()` gives the
  values in brackets.
- `Secret<T>`: `new(value)`, `expose()`, and `Display`, which writes `[redacted]`.
- `LogRecord { time, level, target, message, attributes, context }`, with `new(time, level, target, message)`.
- `Event { name, time, attributes }` with `new(name, time)`, and `Link { context, attributes }` with `new(context)`.
- `Span`, open for changes: `root(context, target, name, start)`, `child(&parent, id, target, name, start)`,
  `with_kind(kind)`, `with_limits(limits)`, `set_name`, `set_attribute(key, value)`, `add_event`, `add_link`,
  `set_status`, a getter for each part, and `end(time) -> EndedSpan`.
- `EndedSpan`: `span()`, `end()`, `duration_nanos()`.
- `SpanKind`: `Internal`, `Server`, `Client`, `Producer`, `Consumer`. `Status`: `Unset`, `Ok`, `Error(description)`.

**W3C Trace Context**

- `SpanContext`: what a span hands on. `new(trace_id, span_id, sampled)`,
  `from_traceparent(text) -> Result<SpanContext, TraceparentError>`, `traceparent()`, `trace_id()`, `span_id()`,
  `is_sampled()`, `is_remote()`, `state()`, `with_sampled(bool)`, `with_state(TraceState)`.
- `TraceState`: `parse(text)`, `parse_with(text, max_length)`, `get(key)`, `insert(key, value)`, `remove(key)`, `len`,
  `is_empty`, and `Display` as the header value. An empty state is sent as no header.
- `Sampler`: `ALWAYS`, `NEVER`, `from_ratio(f64) -> Result<Sampler, InvalidRatio>`, and `samples(&TraceId) -> bool`.

**The forms**

- `otlp_traces(&resource, &spans) -> String` and `otlp_logs(&resource, &records) -> String`: the bodies of `/v1/traces`
  and `/v1/logs`.
- `to_line()` and `to_json_line()` of a `LogRecord` and an `EndedSpan`, both without a line feed at the end.

**The filter**

- `Filter::parse(text)`, `Filter::parse_with(text, max_directives)`, `Filter::at(level)`, and `enabled(target, level)`.

Each parser has its error, `TraceparentError`, `TraceStateError`, or `FilterError`, which names the byte index of a
fault that has one place. Every error has a `Display`.

## Trace Context

- **Level 1, the Recommendation of 2021, by its grammar.** A header value comes without the white space around it, as an
  HTTP parser gives it. Several `tracestate` headers are one value joined by commas.
- **A decision to sample travels with the trace.** `Span::child` keeps the flag of its parent, and a `Sampler` decides for
  a trace that starts here. A caller who does not trust the flag of a stranger decides anew, with
  `let sampled = sampler.samples(&parent.trace_id())` and then `parent.with_sampled(sampled)`.
- A `Sampler` compares the last 7 bytes of the trace id with a threshold, as the `ProbabilitySampler` of OpenTelemetry
  does, so every trace a low ratio samples, a higher one samples too.
- **A `tracestate` that breaks the grammar is refused whole,** also where the conformance tests of the W3C pass it on: with
  a repeated key, since the standard allows one entry per key, and with a key the grammar of level 1 does not take, such
  as `foo@=1`, `foo@bar@baz=1`, or a tenant of 242 characters.
- Every flag but the sampled one is written as zero, as level 1 demands, also the random flag of the draft level 2.
- `TraceState` holds at most 32 entries. `insert` puts an entry first and drops the last one of a full list.

## OTLP

- The JSON of `ExportTraceServiceRequest` and `ExportLogsServiceRequest`: ids in hex, 64-bit integers and times as decimal
  strings, enums as numbers, bytes as base64, and `NaN`, `Infinity`, and `-Infinity` as strings.
- One resource, and one scope for each target, in the order the targets first appear.
- An unsampled span is written like any other: leave it out where `span().context().is_sampled()` is false.
- The package writes these requests and does not read them, nor the answer of a collector.

## The lines

```text
<time> <LEVEL> <target>: <message> {<key>=<value> ...} trace_id=<id> span_id=<id>
<time> SPAN  <target>: <name> {<key>=<value> ...} kind=<kind> duration=<time> status=<status> ...
```

- **No text forges a line or drives a terminal.** Control characters (C0, DEL, C1), line and paragraph separators, and the
  marks that reorder text never reach either line as they are. The terminal line writes `\n` or `\u{1b}`, the JSON line
  the escapes of JSON.
- **No text passes for another part.** A text that holds a mark of the grammar, such as `=`, `{`, or `"`, stands in
  quotes. So as the value of an attribute, `[redacted]` without quotes is a secret, and `"[redacted]"` is text. In a
  message or a name the word proves nothing, since anyone can write it there.
- The terminal line does not tell the type of a value: the text `5` and the number 5 read alike. The JSON line does.
- In the JSON line the attributes stand in an object of their own, so no key of theirs replaces a field.
- The terminal line gives the number of the events and the links of a span; the JSON line gives them whole.

## The filter

`info,http=debug` lets `Info` and above pass everywhere, and `Debug` and above for `http` and every target below it, such
as `http::server` and `http.server`, but not `http_client`. The longest target that covers one decides. A level is
`trace`, `debug`, `info`, `warn`, `error`, `fatal`, or `off`, in any case. Without a bare level, everything else is off. A
bare word that is no level is an error, so a typo shows at once.

## Secrets

`Secret<T>` marks a value. As an attribute it becomes `Value::Redacted`, which holds nothing of the value, so no form can
write it. `expose()` is the only way to the value; text built from it is text like any other, and the package cannot
redact that. The value is not erased from memory at its end.

## Limits

- `traceparent` is read to its 56th byte at most. `tracestate` takes 16 447 bytes and 32 members, a filter 128
  directives; `parse_with` sets the first and the last. One more is an `Err`.
- A `Span` applies its `Limits` to all it takes in, and counts what it drops. For a log record, call `limited` on its
  attributes, above all where a stranger chooses their number or their length. The name, the target, a key, the message,
  and the description of an error are kept whole.
- `Attributes` read their entries in order, so an insert takes time in proportion to their number.
- A drop, a clone, a comparison, a hash, and each form recurse once per level of a nested value. `Limits` holds a value to
  64 levels; one built deeper and not limited can overflow the stack of the caller.
- `Ok` is the last status of a span, as OpenTelemetry says: a later `Error` changes nothing.
- An end before the start, as when the clock was set back, counts as the start.

## Lawful traits

`Value`, `Double`, `Attributes`, `Event`, `Link`, `Span`, `EndedSpan`, and `LogRecord` have the lawful `Eq` and `Hash`, and
no `Ord`: they can hold a float by its bits, whose order is no order of numbers. So two values are equal when their bits
are: a `NaN` equals itself, and `0.0` and `-0.0` differ. Two `Attributes` are equal when they hold the same entries in the
same order and dropped as many. `Value` and `Attributes` hold each other, and a derive says nothing of the result for
such types, so these impls are written, with their proof; the others are derived. `Secret` has no comparison, no `Hash`,
and no `Debug`, since each could tell something of the value; a type that holds one cannot derive them. `Entries` has none
of these. Every other type derives the lawful `Eq`, `Ord`, and `Hash`.

## License

Apache License 2.0, see [LICENSE](LICENSE).
