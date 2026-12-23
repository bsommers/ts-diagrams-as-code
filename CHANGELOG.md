# Changelog

## 0.1.0 (2026-12-22)

First version of the TypeScript port of the Python `diagrams-as-code` package, and the first
published to npm. The Python package is the reference: every example and spec is compared with its output.

Built in waves, each ending with the type check and the full test suite green:

- **Wave 0, contract.** Strict ESM TypeScript scaffold with no runtime dependencies; Python-compatible
  number formatting (`round`, `repr`, `str`, `format`, `//`, `%`, Neumaier `sum`); the conformance
  corpus exporter and the first records.
- **Wave 1, foundations.** Python-exact `math` (hypot, trigonometry, exp, log, erf, pow), geometry,
  text metrics and math typesetting, themes, styles and icon glyphs, and the JSON spec front end
  (parse, validate, schema).
- **Wave 2, object model.** Drawing, labels, shapes, elements, groups, constraints, arrangement,
  connections, primitives and solids.
- **Wave 3, engine.** Edge router, layout pipeline (manual, layered auto-layout, lanes, badges), SVG
  and interactive renderers, `Diagram`, the Bill of Materials, lint (`auditFindings`), output
  writers, and spec build and export.
- **Wave 4, kits and tools.** Sequence diagrams, Gantt charts and timelines (`gantt` namespace),
  `Plot` and `Draft`, vector PDF export, PNG rasterization (resvg-js, Inkscape or ImageMagick),
  the CLI, the MCP server, the agent API and the script sandbox.
- **Wave 5, examples.** All 373 example scripts ported; exact on all six artifacts (SVG, solved
  model, BOM, README, lint findings, layout warnings), with 0 near, 0 failing and 0 known failures.
  25 JSON spec cases are also exact.
- **Sandbox.** Scripts run in a confined child process (wall-clock, CPU and memory limits, scrubbed
  environment, Node permission model, network denied on Node 25 and newer) instead of a worker
  thread. It is not an OS sandbox; run untrusted scripts in a container or as a low-privilege user.
- **Shared helpers.** `:g` and thousands formatters, `asin`, `acos`, `erfc` and a Python-compatible
  `random.Random` moved into `src/py`.
- **Layout files.** A `layoutFile` set with no file reader installed (core import only) now raises a
  `LayoutWarning` naming the file, where it was silently ignored.
- **Sandbox hardening.** On Node 22 to 24 a script could signal the MCP server to open its debugger and
  then run code in the server, outside the sandbox. Scripts can no longer signal processes, and the
  server ignores that signal. Also: output files are capped at 64 MiB; PNGs are rasterized in a separate
  process with a time limit, and only from SVGs with no external references; scripts end with the server;
  `get_example` does not follow links out of the examples; `run` refuses to run unconfined.
- **Packaged examples.** The package ships the examples as standalone JavaScript that imports
  `ts-diagrams-as-code`, so what `source` and `get_example` print runs as is. `runIfMain` is exported
  from `./output`.
- **Public API.** `./agent_api` is an entry point, and `api` lists `./output`. The package can be loaded
  with `require()`. Internal wiring (`diagramIO`, `setEdgeFactory`, `objectId`, `linkKey` and others) is
  no longer exported. `TypeError_` extends `TypeError`. Async callbacks to `Diagram.run`, `group` and the
  kits throw instead of losing elements. Loading `./output` or `./cli` keeps I/O hooks you installed.
- **CLI.** Output piped to a reader that stops early (`examples | head`) no longer prints a stack trace.
- **Packaging.** ES modules with ten entry points (`.`, `output`, `sandbox`, `mcp`, `cli`, `agent_api`,
  `plot`, `draft`, `sequence`, `gantt`); CommonJS projects can `require` them too. The
  `diagrams-as-code-ts` command is the CLI.
- **Documentation.** README, guide, `llms.txt`, this changelog.

Differences from Python: `with` blocks are `Diagram.run` and `group` callbacks, keyword arguments
are option objects, `a >> edge >> b` is `connect`/`to`, PNG uses resvg-js, Inkscape or ImageMagick
in place of cairosvg. See `docs/guide.md`.
