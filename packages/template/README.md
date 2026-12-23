# @rattlebell/template

HTML templates that escape by default. `parse` reads a set of named templates once, follows the HTML in them, and gives
each value the escaping of its place; `render` writes the text as often as a program needs it. A place where no escaping
is safe is refused when the set is parsed. Bad input is an `Err`, never a panic, and no function does IO: the caller
brings the text of each template and sends the page.

Built without proofs so far: its functions are partial, so a `#[total]` caller cannot call them yet.

## Example

```rust
use rattlebell__template::{parse, Record, Value};

let templates = parse(&[
    ("layout", r#"<title>{% block title %}Shop{% endblock %}</title><main>{% block main %}{% endblock %}</main>"#),
    ("card", r#"<article><h2>{{ title }}</h2>{% slot %}{% endslot %}</article>"#),
    (
        "home",
        r#"{% extends "layout" %}
        {% block title %}Hello {{ user.name }}{% endblock %}
        {% block main %}{% for item in items %}{% component "card" title=item.title %}<a href="{{ item.url }}">{{ user.name }}</a>{% endcomponent %}{% endfor %}{% endblock %}"#,
    ),
])
.unwrap();

let item = Record::new().with("title", "Tea & milk").with("url", "javascript:alert(1)");
let values = Record::new()
    .with("user", Record::new().with("name", "<Ada>"))
    .with("items", vec![Value::from(item)]);
assert_eq!(
    templates.get("home").unwrap().render(&values).unwrap(),
    "<title>Hello &lt;Ada&gt;</title><main><article><h2>Tea &amp; milk</h2>\
     <a href=\"about:invalid#unsafe-url\">&lt;Ada&gt;</a></article></main>"
);

let error = parse(&[("page", "<p>\n<a href={{ url }}>")]).err().unwrap();
assert_eq!(
    error.to_string(),
    "a value has no safe escaping in an unquoted attribute, in template \"page\" at line 2, column 9"
);
```

## API

- `parse(sources: &[(&str, &str)]) -> Result<Templates, ParseError>`: the set of the given names and texts, checked
  whole. `parse_with(sources, limits)` does the same under other limits, which each render keeps to as well.
- `Templates::get(name) -> Option<Template>` and `Template::render(&Record) -> Result<String, RenderError>`.
- `Limits`: `Limits::default()`, `with_max_depth`, `with_max_output`, `with_max_steps`, and a getter of each; see
  "Limits".
- `Value`: `Null`, `Bool(bool)`, `Number(Number)`, `Text(String)`, `Html(Html)`, `List(Vec<Value>)`, `Record(Record)`.
  `From` a `bool`, `i32`, `i64`, `u64`, `Number`, `&str`, `String`, `Html`, `Vec<Value>`, and `Record`; `kind()` answers
  its `ValueKind`.
- `Number` is the one of `@rattlebell/json`: an integer from `i64::MIN` to `u64::MAX`, or a finite `f64` by
  `Number::from_f64`.
- `Record`: values by name. `new`, `with(name, value)`, `insert(name, value)`, `get(name)`, and `collect()` from pairs
  of a `String` and a `Value`, the one way that stays fast for many thousand fields; the last value of a repeated name
  stays.
- `Html::from_trusted(text)`: HTML that is written as it is. Only the caller can say that it is safe, and it has to be
  whole, with no tag, comment, or element left open. `as_str` reads it back.
- `ParseError { position, kind }` and `RenderError { position, kind }`, with `Display`.
  `Position { template, line, column }` counts lines and characters from 1. The kinds are `ParseErrorKind`, with
  `Expected` and `UnsafePlace`, and `RenderErrorKind`. An error names templates, blocks, slots, names, and fields, never
  a value.

## The language

`{{ expression }}` writes a value, `{% tag %}` is a tag, and `{# comment #}` is left out. `{{ "{{" }}` writes two
braces.

| Tag | What it does |
| --- | --- |
| `{% if a %} … {% elif b %} … {% else %} … {% endif %}` | The first part whose expression is true. |
| `{% for item in list %} … {% else %} … {% endfor %}` | One pass per item, or the `else` when there is none. |
| `{% for index, item in list %}`, `{% for key, value in record %}` | The index from 0, or the name of the field; fields come in the order of their names. |
| `{% extends "layout" %}` | First in its template, which then holds blocks alone: they fill those of the layout, which can extend another. |
| `{% block name %} … {% endblock %}` | A place of a layout that a template fills, with its own content where none does. |
| `{% include "part" %}` | Another template, with the names in scope. |
| `{% component "card" title=item.title, wide=true %} … {% endcomponent %}` | Another template that sees its arguments alone. |
| `{% slot name %} … {% endslot %}` | In a component, the place of what its caller gives, with its own content where the caller gives none. `{% slot %}` is the slot `default`. |
| `{% fill name %} … {% endfill %}` | In the content of a component, what goes to that slot; the rest of the content goes to `default`. It sees the names of the caller. |

- An expression is a name, a field `a.b`, an index `a[0]`, `a["key"]`, or `a[b]`, a literal (`"text"` with the escapes
  of JSON, a number, `true`, `false`, `null`), `==` `!=` `<` `<=` `>` `>=`, `not`, `and`, `or`, and parentheses. `a ?? b`
  is `b` where `a` is missing or null; it binds closer than a comparison.
- A name, a field, or an index that is missing is an error. Null writes nothing and has no items. An index of a list is
  an integer, so `1.0` is none.
- False are null, `false`, `0`, and an empty text, HTML, list, or record; `and`, `or`, and `not` answer a boolean.
- `==` takes null on either side, or two booleans, two numbers, or two texts; `<` and the like take two numbers. Another
  pair is an error. Numbers compare by value, so `1 == 1.0`; an integer and a float compare as floats, which lose digits
  beyond 2^53.

There are no filters, no arithmetic, no calls, no assignments, no control of whitespace, and no way to write the content
a block replaces.

## Places

| Place | What is written |
| --- | --- |
| Text, `title`, `textarea`, a quoted attribute | The text with `&`, `<`, `>`, `"`, and `'` as character references. |
| The start of a URL attribute, quoted | The value, if it is relative or of the scheme `http`, `https`, `mailto`, or `tel`, else `about:invalid#unsafe-url`. |
| A URL attribute after its start | The value as one component: every byte but letters, digits, `-`, `.`, `_`, and `~` percent-encoded. |
| `<script type="application/json">`, also `text/json` and any type that ends in `+json` | The whole value as JSON, with `<`, `>`, `&`, U+2028, and U+2029 as escapes. |

URL attributes are `action`, `background`, `cite`, `codebase`, `data`, `formaction`, `href`, `longdesc`, `manifest`,
`poster`, `profile`, `src`, `usemap`, and `xlink:href`.

Refused when the set is parsed, each with its `UnsafePlace`: a value in the name of a tag or an attribute, elsewhere in
a tag, in an unquoted attribute, in an attribute whose name starts with `on`, in `style` or `srcdoc`, in the `type` of
a `script`, in JavaScript, in `style`, `xmp`, `iframe`, `noembed`, or `noframes`, in a comment or a declaration, inside a
string of JSON, and in a URL of another static scheme. To hand values to JavaScript, write them as JSON into a
`<script type="application/json">` and read its text there.

- A colon in the first segment of a URL needs one of the four schemes before it. So a file `report 12:30.pdf` is written
  as `./report 12:30.pdf` or after a static `/`, as RFC 3986, section 4.2, asks, although a browser would take it.
- The parts of an `if` end in one place of the HTML, and a loop where it starts.
  `<option {% if a %}selected{% endif %}>` is fine.
- `include` and `component` stand between elements, `block` and `slot` there or in `title` and `textarea`. Each template
  and each piece closes the tags, comments, and `script`, `style`, `title`, and `textarea` elements it opens; other
  elements may stay open.
- `title` and `textarea` hold text alone, and so does what fills a block or a slot there: write a `<` as `&lt;`. An
  `Html` is an error there, as in an attribute and in JSON.
- A `<!--` in a `script` is refused, since a browser then reads past the next `</script>`.

What the escaping does not cover:

- A URL that passes is safe to follow, not trusted: a value that is the whole `src` of a `script` or an `iframe` picks
  the code that runs. A value `.` or `..` in a path stays as it is, since a browser reads its percent-encoded form
  alike.
- `srcset`, `ping`, the `content` of a `meta` refresh, and the attributes a client library reads as code, such as
  `x-on:click` or `hx-get`, are ordinary attributes here.
- An inline SVG or MathML is read as HTML: a `script` or a `style` in it that holds a `<` before a letter is read
  otherwise by a browser, and so is a `<![CDATA[`; the values of `animate` and `set` are ordinary attributes.
- A `noscript` is read as a browser without scripting reads it. One with scripting ends it at the first `</noscript`,
  also inside an attribute or a comment, so write none there.
- The page must be sent as UTF-8, with its charset named.

## Limits

- `max_depth`, 128: how many tags, nested expressions, layouts, includes, components, slots, and lists and records of
  JSON are open at once. It is also the depth of recursion of a parse and a render, so raise it only as far as the stack
  allows.
- `max_output`, 16 MiB: the bytes of one rendered text.
- `max_steps`, 10,000,000: the nodes, expressions, passes of loops, and values of JSON of one render. It ends nested
  loops that write nothing.
- The set itself has no limit on its size: its parse takes time and memory in proportion to the texts.
- A drop, a clone, a comparison, a hash, and `Debug` of a `Value` recurse once per level of its nesting, so bound the
  nesting of a value that you build from hostile input.

## Lawful traits

`Html`, `Limits`, `ValueKind`, `Position`, and the errors with their kinds derive the lawful `Eq`, `Ord`, and `Hash`.
`Value` and `Record` derive `Eq` and `Hash` but no `Ord`, because `Number` has none. `Templates` and `Template` derive
none, since nothing compares a parsed set.

## License

Apache License 2.0, see [LICENSE](LICENSE).
