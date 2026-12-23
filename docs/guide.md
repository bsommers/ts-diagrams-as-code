# Guide

ts-diagrams-as-code builds vector diagrams from code or from JSON. This guide covers the whole
public surface in the order you will need it. For what is exported and with what signatures, ask the package itself:
`npx diagrams-as-code-ts api [NAME]` (add `--json` for machines).

Contents: [Install](#install) | [First diagram](#first-diagram) | [Diagram API](#diagram-api-essentials) |
[Layout](#layout) | [Styles, themes, icons](#styles-themes-and-icons) | [Spec JSON](#declarative-spec-json) |
[Kits](#kits) | [Outputs](#outputs) | [CLI](#cli) | [MCP server](#mcp-server) |
[Security](#security) | [Agent API](#agent-api) | [Browser](#browser-use-of-the-core) |
[Differences from Python](#differences-from-python)

## Install

```bash
npm install ts-diagrams-as-code
```

Requirements:

- Node 22.13 or newer. This is the first release line with the permission model that the MCP
  server uses to confine scripts; Node 25 and newer also denies them network access.
- PNG output needs a rasterizer: the optional peer dependency `@resvg/resvg-js`
  (`npm i @resvg/resvg-js`), or `inkscape`, or ImageMagick (`magick`/`convert`) on `PATH`.
  SVG, PDF and BOM output need nothing.
- There are no runtime dependencies.

The package's entry points are `.`, `./output`, `./sandbox`, `./mcp`, `./cli`, `./agent_api`,
`./plot`, `./draft`, `./sequence` and `./gantt`. The samples below are ES modules: save one as
`file.mjs` and run `node file.mjs`. `Plot` and `Draft` are not re-exported from `.` (their names
would collide with the core's); import them from `ts-diagrams-as-code/plot` and
`ts-diagrams-as-code/draft`.

To work in a clone instead, run `npm ci`, then run TypeScript directly: `npx diagrams-as-code-ts` is the
command line, and `./src/index.js` is what `ts-diagrams-as-code` resolves to.

## First diagram

```ts
import { Diagram } from "ts-diagrams-as-code";
import { renderAll } from "ts-diagrams-as-code/output";

const diag = Diagram.run("Request path", { theme: "paper", layout: "auto", direction: "LR" }, (d) => {
  const web = d.shape("Web", { id: "web", icon: "laptop" });
  const api = d.shape("API", { id: "api", icon: "server" });
  const db = d.shape("Orders DB", { id: "db", kind: "database" });
  d.connect(web, api, { label: "HTTPS" });
  d.connect(api, db, { label: "SQL", routing: "curve" });
});

renderAll(diag, "out", "request_path", ["svg", "bom"]);
```

`Diagram.run(title, options, body)` creates the diagram, makes it the current diagram while `body`
runs, and returns it. Nothing is solved until you render. `renderAll` writes
`out/request_path.svg` and `out/request_path_README.md` (the BOM). To get the text instead of a
file: `diag.renderSvg()` and `diag.generateReadme("request_path.svg")`.

Example scripts follow one convention: they export `diagram(): Diagram` and end with
`runIfMain(import.meta.url, diagram)` (from `ts-diagrams-as-code/output`) so that `node script.mjs [outDir]`
writes the outputs. The CLI and the MCP server load a script by calling its `diagram()` export;
an optional `OUTPUT_STEM` export names the output files.

## Diagram API essentials

Options are always one trailing object with camelCase keys.

```ts
const diag = Diagram.run("Plant to cloud", { theme: "iiot_light" }, (d) => {
  const sensor = d.shape("Sensor", { id: "sensor", icon: "sensor", metadata: { bus: "Modbus RTU" } }).at(80, 120);
  const gw = d.shape("Gateway", { id: "gw", icon: "gateway" }).rightOf(sensor, { margin: 80 });
  const broker = d.shape("Broker", { id: "broker", icon: "broker" });
  const cloud = d.group("Cloud", () => {
    d.add(broker);
  });
  cloud.rightOf(gw, { margin: 100 });
  const hist = d.shape("Historian", { id: "hist", kind: "database" }).below(gw, { margin: 60 });
  d.connect(sensor, gw, { label: "Modbus" });
  d.connect(gw, broker, { label: "MQTT", style: "dashed", color: "#B03A3A" });
  d.edge("SQL", { routing: "curve" }).connect(gw, hist);
});
```

- **Diagram options** (`DiagramOptions`): `theme`, `themeOverrides`, `layout` (`"manual"` or
  `"auto"`), `direction` (`"LR"` or `"TB"`), `layoutFile`, `width`, `height`, `rankGap`,
  `nodeGap`, `routing`, `cornerRadius`, `arcRadius`, `clearance`, `labelPosition`, `fitLabels`,
  `interactive`, `shadow`, `scale`, `fontFamily`, `fontFile`, `precision`, `pixelSnap`, `grid`.
- **Shapes**: `d.shape(label, { id, kind, icon, labelPosition, fitLabel, style, metadata, ... })`.
  `metadata` entries appear in the BOM, in insertion order. Other element methods: `text`,
  `caption`, `bracket`, `polygon`, `polyline`, `path`, `point`, `solid`, `cuboid`, `band`, `group`.
- **Placement** (on any element or group): `at(x, y, anchor?)`, `rightOf`, `leftOf`, `below`,
  `above`, `alignWith`, `moveTo`, plus the arrangement helpers `flow`, `horizontalFlow`,
  `verticalFlow` and `grid`. The relative ones take `(other, { margin, align })`.
- **Edges**: `d.connect(a, b, options)`, `a.to(b, options)`, the builder `d.edge(label, options)
  .connect(a, b)`, and the bulk forms `d.fanOut(source, targets)` and `d.fanIn(sources, target)`.
  Edge options include `label`, `color`, `style` (`"solid"`, `"dashed"`, ...), `routing`
  (`"manhattan"` or `"curve"`), `sourcePort`, `targetPort`, `arrowHead`, `arrowTail`, `twoWay`,
  `width`, `via`, `cornerRadius`, `clearance` and `metadata`.
- **Without the callback**: `new Diagram(title, options)` then `diag.build((d) => { ... })`.
- **Errors**: invalid input throws `ValueError` (from `ts-diagrams-as-code`) with the same message
  as the Python reference.

Lint a diagram from code with `auditFindings(diag)`, which returns structured findings:

```ts
import { auditFindings } from "ts-diagrams-as-code";
auditFindings(diag).map(String); // e.g. ["edge_through_node: 'A' -> 'C' crosses 'B'"]
```

## Layout

Two modes, chosen with the `layout` option:

- `"manual"` (default): you pin shapes and groups with `at`, `rightOf`, `below`, and so on.
  Shapes you do not place are positioned by the constraint solver relative to the ones you do.
- `"auto"`: a layered layout places unpinned shapes and groups from the edge structure.
  `direction` is `"LR"` or `"TB"`; `rankGap` and `nodeGap` set the spacing. Pinned elements
  still hold their positions.

Edges are routed as Manhattan (orthogonal) paths with optional rounded corners
(`cornerRadius`), or as cubic Bezier curves (`routing: "curve"`) that deflect around obstacles.

A **layout file** records solved positions so you can nudge them by hand and re-render:

```bash
npx diagrams-as-code-ts layout export script.ts -o script.layout.json
npx diagrams-as-code-ts render script.ts --layout-file script.layout.json
```

The `layoutFile` option accepts the same file. The core does no file I/O (it must run in a
browser), so reading the file needs the reader that `ts-diagrams-as-code/output` installs when it is
imported (the CLI, the MCP server and the sandbox already import it). In a script that imports only
the core from `.`, `layoutFile` is ignored with a `LayoutWarning` and `diag.layoutEntries` is an empty map until
`import "ts-diagrams-as-code/output"` (or `setDiagramIO({ readText })`) has run. `render`, `lint` and the spec commands share
`--layout {manual,auto}`, `--direction {LR,TB}` and `--layout-file`.

## Styles, themes and icons

**Themes.** There are 14 built-in palettes: `blueprint`, `crimson`, `cyber_slate`, `dracula`,
`emerald`, `high_contrast`, `iiot_dark_gold` (the default), `iiot_light`, `monochrome`, `nord`,
`paper`, `pastel_light`, `solarized_light` and `synthwave`. List them with `listThemes()` or
`npx diagrams-as-code-ts themes`. Derive and register your own, or override fields for one diagram:

```ts
import { Diagram, Style, createTheme, registerTheme } from "ts-diagrams-as-code";

registerTheme(createTheme("mine", "paper", { accent: "#0A7" }));
const diag = Diagram.run("T", { theme: "mine", themeOverrides: { nodeFill: "#EEF" } }, (d) => {
  d.shape("A", { id: "a", style: new Style({ fill: "#FFE", stroke: "#B03A3A", strokeWidth: 2 }) }).at(40, 40);
});
```

Theme fields: `background`, `groupBg`, `groupStroke`, `nodeFill`, `nodeStroke`, `accent`, `text`,
`subtext`, `edgeColor`, `fontFamily`, `serifFamily`, `nodeStrokeWidth`, `nodeRadius`,
`groupStrokeWidth`, `groupRadius`, `groupDash`, `edgeWidth`, `shadow`.

**Styles.** `new Style({ fill, stroke, strokeWidth, radius, dash, shadow })` overrides a theme
value on one element; groups also take `childStyle` for everything inside them.

**Icons.** 92 vector icons across ten domains, chosen with `icon: "name"` on a shape (or
`kind: "icon"` for a borderless icon). List them with `npx diagrams-as-code-ts icons [--domain iiot]`
or `ShapeLibrary.ICON_CATALOG` (name to `[domain, description]`).

**Labels** support light markup (`**bold**`, newlines) and TeX-like math in `$...$`
(`\frac`, `\sqrt`, `\binom`, accents, `\ce{H2O}`), set with the bundled STIX Two Math outlines.

## Declarative spec JSON

A spec is data, not code: nothing in it is executed. Version 1 describes nodes, edges, nested
groups and a caption.

```json
{
  "version": 1, "title": "Request path", "theme": "paper", "direction": "LR",
  "nodes": [
    { "id": "web", "label": "Web", "icon": "laptop" },
    { "id": "db", "label": "DB", "kind": "database" }
  ],
  "edges": [ { "from": "web", "to": "db", "label": "SQL" } ]
}
```

Real specs are in `conformance/specs/*/spec.json`. From code:

```ts
import { spec } from "ts-diagrams-as-code";

const diag = spec.loadDiagram(jsonText);  // parse + validate + build
const norm = spec.loadSpec(jsonText);     // normalized spec, or throws spec.SpecError
const back = spec.toSpec(diag);           // Diagram back to spec data
```

`SpecError` carries `issues`, one per problem with a JSON pointer, for example
`{ path: "/nodes/1/id", message: "duplicate id 'a' (first used in /nodes/0); ..." }`. The JSON
Schema is `spec.specSchema`. Specs are size-capped.

From the CLI (each takes files, directories of `*.json`, or `-` for stdin):

```bash
npx diagrams-as-code-ts validate-spec spec.json   # every problem, with pointers; exit 1 if invalid
npx diagrams-as-code-ts lint-spec spec.json       # visual defects
npx diagrams-as-code-ts render-spec spec.json --out out --format svg,png,pdf,bom
```

`render-spec` also takes `--theme`, `--name STEM` (one spec only), `--interactive`,
`--no-interactive`, `--layout`, `--direction`, `--layout-file` and `--json`. A spec can express
only part of what a script can; scripts remain the full interface.

## Kits

Each kit draws onto an ordinary `Diagram`, so themes, lint and every output format apply.

**Sequence diagrams** (`SequenceDiagram`, exported from the package entry):

```ts
import { SequenceDiagram } from "ts-diagrams-as-code";

const seq = new SequenceDiagram("Login", { theme: "paper" });
const user = seq.participant("User");
const api = seq.participant("API");
const db = seq.participant("DB", { kind: "database" });
seq.message(user, api, "POST /login", { activate: true });
seq.message(api, db, "SELECT user");
seq.reply(db, api, "row");
seq.reply(api, user, "200 OK");
const diag = seq.build(); // a Diagram
```

Also `note`, `activate`, `deactivate`, `space`, and frames `loop`, `opt`, `alt`, `par`,
`critical` that take a callback (call `frame.branch(guard)` inside `alt` to start a new branch).
See `examples/sequence/`.

**Gantt charts and timelines** (the `gantt` namespace: `GanttChart`, `Timeline`, `Task`,
`schedule`, `date`, `datetime`, `Palette`):

```ts
import { Diagram, gantt } from "ts-diagrams-as-code";
const { GanttChart, date } = gantt;

const diag = Diagram.run("Plan", { theme: "pastel_light" }, (d) => {
  const g = new GanttChart(d, { today: date(2026, 3, 30), width: 700, origin: [40, 40] });
  g.task("a", "Research", { start: date(2026, 3, 2), duration: 10 });
  g.task("b", "Build", { after: "a", duration: 15 });
  g.milestone("m", "Ship", { after: "b" });
  g.draw();
});
```

Start dates, durations and `after` dependencies drive the schedule, and the critical path is
computed. See `examples/project_management/`.

**Plots** (`Plot`, from `ts-diagrams-as-code/plot`): a data window drawn with the diagram's own primitives.

```ts
import { Diagram } from "ts-diagrams-as-code";
import { Plot } from "ts-diagrams-as-code/plot";

const diag = Diagram.run("Parabola", { theme: "paper" }, (d) => {
  const p = new Plot(d, { x: [0, 5], y: [0, 5], origin: [70, 330], size: [400, 280] });
  p.grid({ xstep: 1, ystep: 1 });
  p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1 });
  p.function((x) => 0.2 * x * x + 0.5, { stroke: "#1F2F57", width: 2.2 });
});
```

Log axes (`xscale: "log"`), lines, dots, labels and orbits are also available; see
`examples/calculus_math/`, `examples/physics/` and `examples/engineering/`.

**Drafting** (`Draft`, from `ts-diagrams-as-code/draft`): helpers for dimensioned technical drawings,
hatching, smooth outlines and section views. See `examples/cad/` and `examples/medical/`.

**Primitives and solids**: `polygon`, `polyline`, `path`, `bracket`, and `cuboid`/`solid` in
oblique or isometric projection with hidden edges and cutaways. See `examples/primitives/` and
`examples/technical/`.

## Outputs

| Format | Written by | Notes |
| --- | --- | --- |
| `svg` | `diag.renderSvg()`, `writeSvg`, `renderAll` | Always available. `interactive: true` adds pan/zoom, search and a minimap, with no external scripts. |
| `png` | `diag.renderPng(path)`, `renderAll` | Needs resvg-js, Inkscape or ImageMagick. `scale` (default 1.5) sets the size relative to the viewBox. |
| `pdf` | `diag.renderPdf(path?)` returns the bytes | One-page vector PDF built from the SVG; no external tool. |
| `bom` | `diag.generateReadme(imageFile)`, `renderAll` | Markdown Bill of Materials: components, metadata and connections. `diag.bom` gives the generator. |

`renderAll(diag, outDir, stem, formats)` (from `ts-diagrams-as-code/output`) takes any of `svg`, `png`,
`pdf`, `bom` (default `svg,png,bom`), creates the directory and returns a `Map` from format to
path. The BOM file is named `<stem>_README.md`. The CLI's default is `svg,bom`.

## CLI

Run it with `npx diagrams-as-code-ts <command>`. It runs JavaScript scripts and spec files. TypeScript
scripts work where Node strips types itself (22.18 and newer), or through `tsx`.

| Command | Purpose |
| --- | --- |
| `render PATH...` | Render scripts or directories of scripts. `--out DIR`, `--format svg,png,pdf,bom`, `--theme`, `--interactive`/`--no-interactive`, `--shadow`, `--scale`, `--font`, `--font-file`, layout flags, `--json`. Output goes beside each script unless `--out` is given. |
| `lint PATH...` | Report visual defects; exit 1 if any. `--ignore KIND[,KIND]`, `--quiet`, layout flags, `--json`. |
| `layout export SCRIPT` | Write positions to a layout file. `-o FILE`. |
| `render-spec`, `lint-spec`, `validate-spec` | The same for JSON specs; see [Spec JSON](#declarative-spec-json). |
| `themes`, `icons [--domain D]` | Catalogs. `--json` available. |
| `api [NAME]` | Reference of exported names, signatures and class members. |
| `examples [--domain D] [--dir DIR]`, `source EXAMPLE` | Browse and print the gallery, e.g. `source cad/third_angle_projection`. |
| `mcp [--root DIR] [--timeout S] [--memory-mb MB]` | Serve the tools below over stdio. |

Exit status: 0 ok, 1 a finding or failure, 2 a usage error. With `--json`, stdout carries exactly
one JSON document and diagnostics go to stderr. Failures are structured as
`{ code, message, line? }` with a stable `code` (`invalid_spec`, `not_found`, `script_error`,
`timeout`, `resource_limit`, ...).

## MCP server

`diagrams-as-code-ts mcp --root DIR` is a JSON-RPC 2.0 server over stdio (newline-delimited, MCP
revision 2025-06-18) written without an MCP SDK. Scripts and outputs are confined to `--root`
(default: the current directory). Tools:

| Tool | Purpose |
| --- | --- |
| `render` | Render a script file (or every script in a directory) under the root. Inputs: `path`, `out`, `formats`, `theme`. |
| `lint` | Visual defects for script files. Inputs: `path`, `ignore`. |
| `render_source`, `lint_source` | The same for script text passed inline (no file needed). `render_source` also takes `inline`, `out`, `name`. |
| `render_spec`, `lint_spec`, `validate_spec` | The same for a declarative spec, given as `spec` (object or JSON text) or `path`. |
| `list_examples`, `list_domains`, `get_example` | Browse the gallery; `get_example` returns a script and its committed SVG as a template. |
| `describe_api` | Structured API reference, optionally filtered by `name`. |
| `capabilities` | Summary of `docs/capabilities.json` when that file exists under the root or the package. |
| `list_themes`, `list_icons` | Catalogs. |

To register it with an MCP client, use stdio with the command
`npx diagrams-as-code-ts mcp --root /path/to/project`. Prefer the spec tools for input
you do not control.

## Security

The MCP server runs diagram scripts, which are arbitrary code. That includes the `source` given to
`render_source` and `lint_source`. What the server does, exactly (see the header of
`src/sandbox.ts`):

- Each script runs in a **child process**, never in the server. Its whole process group is killed
  at the wall-clock timeout (`--timeout`, default 60 s). On POSIX, CPU time (`ulimit -t`) and the
  data segment (`ulimit -d`) are capped, and V8's heap is capped at `--memory-mb` (default 2048).
- The child has no stdin, its stdout is discarded, its stderr is capped at 4 KiB, and its
  environment is scrubbed. Results come back through a file, not a pipe a script could write to.
- The child runs under Node's permission model, present on every supported Node (22.13 and
  newer): it may read only the package directory, the script's directory and its scratch
  directory, may write only the scratch directory, and cannot spawn processes, load native
  addons or use the inspector. It also cannot signal other processes or start worker threads.
- **Node 25 and newer** also denies network access. On 22.13 to 24 the network is open to scripts,
  including services listening on this machine. Use Node 25 or newer to run scripts you did not write.
- A file a script writes may be at most 64 MiB. Scripts still running when the server ends are killed.
- All script and output paths are confined to `--root`. Spec tools run no user code.

What it does **not** do: this is not an OS sandbox. The permission model is a Node feature with
its own limits, and it is weaker than a container or a separate user account. When running from
TypeScript source (tests, `tsx`), Node lets the child use worker threads because `tsx` needs one;
scripts still cannot create any. PNG output is rasterized from the
SVG the child produced in a second process, with the same time, CPU and memory limits but without the
permission model; an SVG that refers to anything outside itself (files, URLs) is refused. Reads
follow symlinks, so a link in a script's directory gives the script what it points to. **Run scripts you did not write inside a container or as a
low-privilege user, in addition to these limits.**

## Agent API

For tools and agents that want facts as data rather than text, `ts-diagrams-as-code/agent_api` has the
helpers the CLI's `--json` mode and the MCP server share (they call the same functions, so the
surfaces cannot drift):

```ts
import { Diagram, auditFindings } from "ts-diagrams-as-code";
import { apiReference, formatApi } from "ts-diagrams-as-code/agent_api";

const ref = await apiReference("SequenceDiagram"); // { total, returned, truncated, entries, modules }
console.log(formatApi(ref));                       // one line per name, members for a class
const findings = auditFindings(diag);              // Finding[]: kind, detail, element ids
```

Also in that module: `errorDict(code, message, line?)` and `ERROR_CODES`, `listExamples`,
`domains`, `resolveExample`, `readExample`, and `capabilitiesSummary`. JavaScript keeps no
docstrings or types at run time, so an API entry's `summary` is empty and its `signature` is the
parameter list as written in the source; read the TSDoc in `src/` or the `.d.ts` files for
prose. For a map of these docs aimed at agents, see [`llms.txt`](../llms.txt).

## Browser use of the core

Everything except the I/O modules imports nothing from `node:*`, so the core runs in a browser
bundle: `Diagram`, the solver, routers, renderers, `renderSvg()`, the BOM text, `renderPdf()`
(returning bytes), the spec pipeline and the kits. What needs Node: `renderAll` and `writeSvg`
(`src/output.ts`), PNG rasterization (`src/rasterize.ts`), the CLI, MCP server and sandbox, and
embedding a font from a path (`fontFile`).

```ts
import { Diagram } from "ts-diagrams-as-code";

const d = Diagram.run("B", (d) => { d.shape("A", { id: "a" }).at(40, 40); });
d.renderSvg();   // string
d.renderPdf();   // Uint8Array; streams are stored uncompressed unless you install a deflate
```

To compress PDF streams, call `setPdfDeflate(fn)` (from `ts-diagrams-as-code`). To supply your own file
access, rasterizer or font loader, call `setDiagramIO({ readText, readBytes, writeBytes,
rasterize })`. Calling `renderPng`, or `renderPdf(path)`, without the matching hook installed
throws an error that says which to install.

## Differences from Python

The Python package is the reference, and the output is the same. The API follows TypeScript
idiom. The full porting rules are in [PORTING.md](PORTING.md).

| Python | TypeScript |
| --- | --- |
| `with Diagram("T", theme="paper") as d:` | `Diagram.run("T", { theme: "paper" }, (d) => { ... })` |
| `with d.group("G") as g:` | `d.group("G", () => { ... })`, which returns the group |
| Keyword arguments (`label="x"`) | One trailing options object, camelCase (`{ label: "x" }`) |
| `Shape("db", "DB", cpu="2 vCPU")` (`**kwargs` metadata) | `{ metadata: { cpu: "2 vCPU" } }`, or, as in Python, extra top-level keys (`{ cpu: "2 vCPU" }`), which `Shape` and `d.shape` store in `metadata` after the `metadata` entries; prefer `metadata` |
| `a >> d.edge("x") >> b` | `d.edge("x").connect(a, b)`, `a.to(b, { label: "x" })` or `d.connect(a, b, { label: "x" })` |
| `snake_case` names | `camelCase` (`right_of` is `rightOf`, `corner_radius` is `cornerRadius`) |
| Enums | `as const` objects with the Python `.value` strings |
| `dataclasses.replace` | `with(...)` methods or object spread |
| `dict`/`set` | `Map` (insertion order); sets are sorted explicitly where order matters |
| `int` and `float` print differently (`2` vs `2.0`) | JavaScript has one number type |
| `uv run python main.py` | `npx tsx examples/_top/main.ts` |
| A script defines a diagram function | A module that exports `diagram(): Diagram` |

Things that follow from these differences:

- **Numbers in strings.** Numbers the library writes into SVG, JSON and Markdown always match
  Python (they go through `src/py/format.ts`). A string your own script builds is up to the
  script: where Python's f-string printed a float as `200.0`, use `pyRepr(200)` (exported from
  the package); for an int use `String(n)`. This matters only for text you format yourself.
- **Math and rounding.** Where results reach output, use `pyRound`, `pyFloorDiv`, `pyMod`,
  `pyInt` and the `py*` math functions (`pyHypot`, `pyPow`, ...) from the package. `Math.hypot`,
  `Math.sin` and friends can differ from Python in the last bit, and `toFixed` rounds
  differently from Python.
- **Sandbox.** Both servers run scripts in a resource-limited child process. This one adds
  Node's permission model (see [Security](#security)).
- **PNG.** Python tries `cairosvg`; this port uses `@resvg/resvg-js`, Inkscape or ImageMagick.
- **Kits.** `GanttChart`, `Timeline` and friends live in the `gantt` namespace; `Plot` and
  `Draft` are imported from their own modules.
- **Script loading.** The CLI imports a script and calls `diagram()`. It loads `.js` and
  `.mjs`; a `.ts` script needs Node 22.18 or newer, or `tsx`.
