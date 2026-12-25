# @rattlebell/template

HTML templates that escape by default. `parse` reads a set of named templates once, follows the HTML in them, and gives
each value the escaping of its place; `render` writes the text as often as a program needs it. A place where no escaping
is safe is refused when the set is parsed. Bad input is an `Err`, never a panic, and no function does IO: the caller
brings the text of each template and sends the page.

## What is proven

`bell check` proves these claims, which the contracts in `src/` state in the words of `specs/`:

- Every function is total, but for `Record::from_iter`: none panics and each ends, so a `#[total]` caller can call them.
  `from_iter` never panics, but the pairs it is given may never end. `collect()` into a `Record` does not call it, and
  ends where its iterator does.
- Each `From` of `Value`, `Value::kind`, and each function of `Html`, `Limits`, and `Record`, with `collect()`, returns
  exactly the value it names.
- `Display` of the errors, their kinds, `Position`, and `ValueKind` writes exactly its text for a plain hole such as
  `{}`. Of a name it quotes, the contract leaves open which characters past ASCII are escaped.
- `==` holds exactly for the same value, equal values hash alike, and a clone is the same value. Two sets of templates
  are compared by their names, texts, and limits alone, and hashed by them.
- `parse` and `parse_with` answer exactly what `specs/Sets.antt` says: each text read by the grammar of
  `specs/Tokens.antt`, `specs/Expressions.antt`, and `specs/Grammar.antt`, the templates checked against each other, or
  the first fault with its position. `Templates::get` answers the template of a name, or `None`.
- The scanner, which follows the HTML, and the writer do exactly what `specs/Scanning.antt` and `specs/Writing.antt`
  say: which place a value stands in, which places are refused, and what is written for a value at its place.

`lemmas/Laws.antt` holds what follows for the proofs of a caller. Import it from
`Rattle.rattlebell__template.specs.Lemmas.Laws`:

- After an `insert` or a `with`, `get` finds the new value under its name and what it found before under every other.
- A collected record holds what its pairs leave, set one after the other, so of a repeated name the last value stays.
- A set that was parsed holds its texts as they were given. Each is found by its name, and no other name finds one.
  Nothing in it is nested deeper than `max_depth`, by the count of `templates_depth` in `specs/Depths.antt`, which leaves
  out a `fill` tag and parentheses. A `ParseError` stands in one of the templates that were given.
- The text of a value that is no `Html` holds no `<`, `>`, `"`, or `'` once it is escaped for HTML, and the JSON of a
  value holds no `<`, `>`, or `&`.
- A value that is a whole URL has one of the four schemes or none, or it leads nowhere. After the start of a URL it is
  one component, which decodes to the text of the value.

Two more laws speak of the private types of the scanner and the writer, so they stand in files of `lemmas/` that may
change with those:

- The scanner lets a value stand only where a browser is in a state of its place, by the tokenizer of the HTML standard,
  and after the value the browser is in that state again, whatever the value holds (`Scanner.antt`, `Places.antt`,
  `Joins.antt`, `Statics.antt`). Only an `Html` has to end between elements itself. The law leaves out `plaintext`, what
  stands in an `svg` or a `math`, and a `noscript` with scripting, as "What the escaping does not cover" says.
- A browser reads the text of a value that is no `Html` back as it was, also right after a static `&` or a `<pre>`
  (`References.antt`). A carriage return and a U+0000 come back as something else, a line feed that starts a value right
  after a carriage return is read as one with it, and an `Html` that ends in an open character reference changes how the
  text after it is read.

Not proven: what `render` answers, so also that it hands every text and value to the writer, which is tested; that the
grammar in `specs/` says what "The language" and "Places" say below, that `specs/Markup.antt`, `specs/References.antt`,
and `specs/Schemes.antt` say what the standards say, and that `url_names` in `specs/Scanning.antt` lists the attributes
that hold a URL, all of which a reader has to compare; the text of `Debug`; any text for a hole with options such as
`{:>60}`; and that the memory and the stack suffice.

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
  of a `String` and a `Value`; the last value of a repeated name stays.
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
  of JSON, a number, `true`, `false`, `null`), `==` `!=` `<` `<=` `>` `>=`, `not`, `and`, `or`, and parentheses.
  `a ?? b` is `b` where `a` is missing or null; it binds closer than a comparison.
- A name, a field, or an index that is missing is an error. Null writes nothing and has no items. An index of a list is
  an integer, so `1.0` is none.
- False are null, `false`, `0`, and an empty text, HTML, list, or record; `and`, `or`, and `not` answer a boolean.
- `==` takes null on either side, or two booleans, two numbers, or two texts; `<` and the like take two numbers. Another
  pair is an error. Numbers compare by value and exactly, so `1 == 1.0`.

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
`poster`, `profile`, `src`, and `xlink:href`.

Refused when the set is parsed, each with its `UnsafePlace`: a value in the name of a tag or an attribute, elsewhere in
a tag, in an unquoted attribute, in an attribute whose name starts with `on`, in `style` or `srcdoc`, in the `type` of
a `script`, in JavaScript, in `style`, `xmp`, `iframe`, `noembed`, or `noframes`, in a comment or a declaration, inside
a string of JSON, and in a URL of another static scheme. To hand values to JavaScript, write them as JSON into a
`<script type="application/json">` and read its text there.

- A colon in the first segment of a URL needs one of the four schemes before it. So a file `report 12:30.pdf` is written
  as `./report 12:30.pdf` or after a static `/`, as RFC 3986, section 4.2, asks, although a browser would take it.
- No value chooses a scheme together with the template: a static colon after a value in the first segment is refused, so
  `{{ host }}:8080/` is written as `//{{ host }}:8080/`. The parts of an `if` can, each with a safe one:
  `http{% if a %}s{% endif %}://example.com/{{ b }}` is fine.
- The parts of an `if` end in one place of the HTML, and a loop where it starts.
  `<option {% if a %}selected{% endif %}>` is fine.
- A value stays apart from the text before it. Right after a static `&`, or the start of a character reference, a first
  character that could go on in it is written as a decimal reference, so `Q&{{ a }}` with `region` shows `Q&region`. A
  browser drops one line feed after `<textarea>`, `<pre>`, and `<listing>`, so a value that starts with one there gets
  another before it. An `Html` stays as it is.
- `include` and `component` stand between elements, `block` and `slot` there or in `title` and `textarea`. Each template
  and each piece closes the tags, comments, and `script`, `style`, `title`, and `textarea` elements it opens; other
  elements may stay open.
- `title` and `textarea` hold text alone, and so does what fills a block or a slot there: a tag or a comment is refused,
  a `<` that opens none, as in `a < b`, is text. An `Html` is an error there, as in an attribute and in JSON.
- A `<!--` in a `script` is refused, since a browser then reads past the next `</script>`.

What the escaping does not cover:

- A URL that passes is safe to follow, not trusted: a value that is the whole `src` of a `script` or an `iframe` picks
  the code that runs. A value `.` or `..` in a path stays as it is, since a browser reads its percent-encoded form
  alike.
- `srcset`, `ping`, the `content` of a `meta` refresh, and the attributes a client library reads as code, such as
  `x-on:click` or `hx-get`, are ordinary attributes here.
- An inline SVG or MathML is read as HTML: a `script` or a `style` in it that holds a `<` before a letter is read
  otherwise by a browser, and so is a `<![CDATA[`; the values of `animate` and `set` are ordinary attributes.
- After a `plaintext`, a browser reads neither a tag nor a character reference, so a value there is safe but shows its
  references.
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
  nesting of a value that you build from hostile input. The drop of `Templates` recurses too, no deeper than `max_depth`
  lets a template nest; its comparison, its hash, and its `Debug` read the names, the texts, and the limits alone.

## Lawful traits

`Html`, `Limits`, `ValueKind`, `Position`, and the errors with their kinds derive the lawful `Eq`, `Ord`, and `Hash`.
`Value`, `Record`, `Templates`, and `Template` have `Eq` and `Hash` but no `Ord`, because `Number` has none. Two sets
are equal when they hold the same texts under the same names, in the same order and under the same limits. The package
writes these impls of `Value`, `Record`, and `Templates` itself and proves their laws, because the compiler proves no
derived one for types that hold each other.

## License

Apache License 2.0, see [LICENSE](LICENSE).
