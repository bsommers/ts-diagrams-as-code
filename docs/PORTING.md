# Porting guide: Python reference to TypeScript

The Python package `diagrams_as_code` is the reference implementation. This
repository is a faithful port, held to it by the conformance corpus in
`conformance/`. Read this before porting any module.

## Rules

1. **One Python module, one TS module, same path.** `src/diagrams_as_code/router.py`
   becomes `src/router.ts`; `layout/pipeline.py` becomes `src/layout/pipeline.ts`.
   Keep function and class names (camelCase for functions, methods and fields:
   `segment_enters` becomes `segmentEnters`, `corner_radius` becomes `cornerRadius`).
   Keep the order of statements and loops. Do not "improve" algorithms: any change in
   iteration order or arithmetic changes output bytes.
2. **Output must match byte for byte.** Every number written into SVG, JSON or
   Markdown goes through `src/py/format.ts`: `svgNum`, `pyRepr`, `pyStr`,
   `pyRound`, `pyFormatFixed`. Never use `toFixed`, `String(x)` or a template
   literal on a float that reaches output.
3. **Arithmetic that differs between the two languages:**
   - `round(x, n)`: use `pyRound`. Python rounds exact ties to even.
   - `x // y` and `x % y`: use `pyFloorDiv` and `pyMod`.
   - `sum(xs)` of floats: use `pySum` (Neumaier summation, Python 3.12 and later).
     `a + b + c` written out stays plain `+`.
   - `math.hypot`, `sin`, `cos`, `tan`, `atan2`, `exp`, `log`, `log10`, `erf`, `**`:
     use `src/py/math.ts` (`pyHypot` etc.), never `Math.*`. V8 and glibc disagree in
     the last bit, and the sums above amplify it. `math.sqrt`, `floor`, `ceil`, `abs`,
     `min`, `max` are exact in both and can use `Math.*`.
   - `math.radians(x)` is `x * (Math.PI / 180)`, with the division done first.
   - `int(x)` truncates: `pyInt`. `float("...")` is `Number(...)`.
   - Integer and float print differently in Python (`2` vs `2.0`). Where Python
     interpolates a number with no format spec (`f"{w}"`, `str(w)`), work out whether
     it is an int or a float at that point and use `pyStr(w, isFloat)`.
4. **Iteration order.** Python `dict` keeps insertion order: use `Map` (never a
   plain object with numeric-looking keys, which JavaScript reorders). A Python
   `set` of ints or strings iterates in *hash* order, not insertion order: if
   output depends on the order of a set, sort it explicitly the way Python
   would see it, or report it. `sorted()` is stable in both; string comparison
   in Python is by code point, so compare with `<`/`>` on strings, not
   `localeCompare`. Sorting tuples compares element by element: write the comparator.
5. **Python operators and syntax:**
   - `a >> d.edge(...) >> b` becomes `d.connect(a, b, {...})` or
     `a.to(b, {...})`, which both go through the same code path.
   - `with diag.group("X") as g:` becomes `diag.group("X", (g) => { ... })`, which
     returns the group. A `with Diagram(...) as d:` becomes `new Diagram(...)` (the
     implicit current diagram is held in `src/context.ts`).
   - Keyword arguments become one trailing options object, with camelCase keys.
     Python `**kwargs` metadata (for example `Shape("db", "DB", cpu="2 vCPU")`)
     can be written either way, as in Python: `{cpu: "2 vCPU"}` as an extra top-level key
     (what `Element.__init__` does with `**kwargs`: `metadata.update(kwargs)`, after the
     `metadata` dict), or `metadata: {cpu: "2 vCPU"}`. Both give the same metadata in the same
     order. A ported example keeps whichever form the Python source used; new code should
     prefer `metadata: {...}`, which cannot collide with an option name.
   - Dataclasses become classes with the same fields; `dataclasses.replace` becomes
     a `with(...)` method or an object spread.
   - Enums become `as const` objects whose values are the Python `.value` strings.
   - `Optional[x]` maps to `x | null` where Python uses `None` deliberately, and
     to an optional parameter for an omitted argument.
   - Exceptions: `ValueError` becomes `ValueError` from `src/errors.ts` (a subclass
     of `Error`). Keep the message text the same: tests and lint compare it.
6. **No runtime dependencies.** `dependencies` in `package.json` stays empty. Node
   built-ins (`node:fs`, `node:zlib`, `node:path`) are allowed only in modules that
   are I/O by nature (`output`, `cli`, `mcp`, `pdf`'s deflate, `rasterize`). The core
   (geometry through renderer) must import nothing from `node:*`, so it runs in a
   browser.
7. **Generated data stays generated.** Tables (font metrics, glyph outlines, icon
   bodies, theme palettes) are written into `src/data/*.ts` by a module in
   `tools/corpus/`, from the Python sources. Do not hand-edit them.

## The conformance corpus

`tools/export_corpus.sh` runs every `tools/corpus/*.py` module against the
Python checkout (`DAC_PY_REPO`) with a pinned Python version, and writes:

- `conformance/units/<module>.json`: input and output records for single functions
  (number formatting, geometry, text measurement, word wrap, and more).
- `conformance/specs/<name>/`: a JSON spec, with the `out.svg`, `model.json`
  (solved boxes and routed edges at full precision), `bom.json`, `README.md`,
  `lint.json` and `normalized.json` it produces.
- `conformance/examples/<domain>/<stem>/`: the same outputs for every Python
  example script, plus `spec.json` when spec version 1 can express the diagram.
- `src/data/*.ts`: generated tables.

Each corpus module writes only its own files. A porter adds
`tools/corpus/units_<module>.py` to record what its TS tests need, regenerates
only that module (`--only units_<module>`), and commits the JSON with the port.

## Test layers (each must pass before the next is trusted)

1. **Unit parity:** `tests/<area>/*.test.ts` compares single functions with
   `conformance/units/*.json`. Compare exact values (`toBe`, or `pyRepr` equality).
2. **Model parity:** a spec or example built in TS, solved, and dumped like
   `tools/corpus/_model.py` must equal `model.json`.
3. **Output parity:** `out.svg`, `bom.json`, `README.md` and `lint.json` must equal
   the corpus byte for byte. `tests/conformance/` reports cases that are only equal
   within 0.001 px as *near* and lists them; any other difference is a failure.

## Done means

- `npm run typecheck` and `npm test` pass.
- The module's unit parity tests exist and pass against corpus records that cover
  every public function, including edge cases (zero, negative, empty, very large).
- No `Math.hypot/sin/cos/atan2`, `toFixed` or raw float interpolation in the module.
- The module's docstrings are carried over as TSDoc.

## Open issues found while porting

- **Int-valued numbers that users pass in: settled, no marker.** Python prints `2` and `2.0`
  differently, but checked across all 373 examples (2026-12-21) the difference never reaches an
  artifact through the library: SVG numbers go through `svgNum` (no trailing `.0`), and no
  `model.json`/`bom.json`/README value depends on it. It reaches output only through strings
  the example script formats itself (Python f-strings), and the script decides that: a
  float is `pyRepr(x)` (`200.0`), an int is `String(n)`.
- **`pyMin`/`pyMax`** (Python `min`/`max`, where the first of equal values wins,
  so `-0.0` survives) are defined privately in `geometry.ts`, `text/rich.ts` and
  `text/math.ts`, and exported from `solids_mesh.ts`. Move them into
  `py/format.ts` once wave 3 is done.
- **glibc is not always correctly rounded.** `py/math.ts` is; the rare 1-ulp cases
  are listed in `tests/py/math.test.ts` and can make an SVG number *near*
  instead of exact.
- **Python 3.13 "Did you mean" suffixes** on `TypeError` messages are not
  reproduced; tests strip them.

## Example scripts (wave 5)

`examples/<domain>/<stem>.ts` ports `examples/<domain>/<stem>.py` (`_top` is the top-level
scripts and `main.py`). `examples/biology/01_central_dogma.ts` is the reference port.
- Export `diagram(): Diagram`. Python's `with Diagram(...) as d:` is `Diagram.run(title, options, (d) => ...)`.
- End with `runIfMain(import.meta.url, diagram)` from `examples/_run.ts` (Python's `__main__` block).
- Keyword arguments become camelCase options; positional `shape(label, w, h)` becomes `{ width, height }`
  options. Keep the Python constants, comments and docstring (as TSDoc).
- Every number inside a string the script builds follows the Python type at that point:
  `pyRepr(x)` for a float, `String(n)` for an int. Python `round`, `%` and `int()` are
  `pyRound`, `pyMod` and `pyInt` from `src/py/format.ts`; `math.*` comes from `src/py/math.ts`.
- `tests/conformance/examples.test.ts` compares all six artifacts. A failure that is not the
  script's fault goes in `tests/conformance/known.json` with the reason.
