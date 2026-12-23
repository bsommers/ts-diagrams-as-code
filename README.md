# ts-diagrams-as-code

A TypeScript port of [diagrams-as-code](https://github.com/bsommers/diagrams-as-code),
a declarative vector diagramming engine. You describe a diagram in code (or as JSON) and get
SVG, PNG, PDF and a Bill of Materials (BOM) back. It has constraint placement, Manhattan and
Bezier edge routing, themes, icons, technical-drawing kits (sequence diagrams, Gantt charts,
plots, drafting) and a lint pass for visual defects. It has no runtime dependencies, and the
core runs in Node and in browsers.

The Python package is the reference. This port reproduces its output byte for byte; see
[Conformance](#conformance).

The package entry points are `.`, `./output`, `./sandbox`, `./mcp`, `./cli`, `./agent_api`, `./plot`,
`./draft`, `./sequence` and `./gantt`. `Plot` and `Draft` are imported from
`ts-diagrams-as-code/plot` and `ts-diagrams-as-code/draft`. Until 1.0, a minor version may change
the API; the [changelog](https://github.com/bsommers/ts-diagrams-as-code/blob/main/CHANGELOG.md) says how.

## Install

```bash
npm install ts-diagrams-as-code
```

To work on the port itself, clone it and run `npm ci`.

Node 22.13 or newer. PNG output needs one rasterizer: the optional peer
dependency `@resvg/resvg-js`, or Inkscape, or ImageMagick, found on `PATH`.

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

renderAll(diag, "out", "request_path", ["svg", "bom"]); // out/request_path.svg, out/request_path_README.md
```

Save it as `first.mjs` and run `node first.mjs`. `diag.renderSvg()` returns the SVG text without touching the
file system. The [guide](https://github.com/bsommers/ts-diagrams-as-code/blob/main/docs/guide.md) covers the API, layout, themes, JSON specs, the kits, the
CLI, the MCP server and the differences from Python.

## Command line

```bash
npx diagrams-as-code-ts source biology/central_dogma > central_dogma.mjs   # copy an example
npx diagrams-as-code-ts render central_dogma.mjs --out out --format svg,pdf,bom
npx diagrams-as-code-ts lint central_dogma.mjs
npx diagrams-as-code-ts render-spec spec.json --out out                    # a JSON spec
npx diagrams-as-code-ts themes
```

Commands: `render`, `lint`, `layout export`, `mcp`, `themes`, `icons`, `api`, `examples`,
`source`, `render-spec`, `lint-spec`, `validate-spec`. Every command that reports results takes
`--json`. Scripts are JavaScript modules that export
`diagram()`. TypeScript scripts work where Node strips types itself (22.18 and newer), or through `tsx`.

## Examples

The package ships 373 scripts across 35 domains and the top-level `_top` (cloud, network engineering,
datacenter, IIoT, ML models, physics, calculus, chemistry, CAD, project management and more).
Each exports `diagram()`. List them with `npx diagrams-as-code-ts examples`, print one with
`npx diagrams-as-code-ts source cad/third_angle_projection`. A printed example is a complete script: save it as
`.mjs` in a project that has the package installed, then `render` it or run it with `node example.mjs out`.
The TypeScript originals are in `examples/<domain>/<stem>.ts` in the repository.

## MCP server

`diagrams-as-code-ts mcp --root DIR` serves 14 tools over stdio (`render`, `lint`,
`render_source`, `lint_source`, `render_spec`, `lint_spec`, `validate_spec`, `list_examples`,
`get_example`, `list_domains`, `describe_api`, `capabilities`, `list_themes`, `list_icons`).
See the [guide](https://github.com/bsommers/ts-diagrams-as-code/blob/main/docs/guide.md#mcp-server).

## Security

The MCP server and `render_source` run diagram scripts, which are arbitrary code. Each script runs
in a child process with a wall-clock timeout (default 60 s), CPU and memory limits (POSIX
`ulimit`, V8 heap cap), no stdin, discarded stdout, capped stderr and a scrubbed environment.
The child is also confined by Node's permission model (available on every supported Node): it can read only the
package directory, the script's directory and a scratch directory, write only the scratch
directory, and cannot start processes, signal other processes or load native addons. Node 25 and newer
also denies network access; on 22.13 to 24 scripts can reach the network, including services on this
machine, so use Node 25 or newer for scripts you did not write.

**This is not an OS sandbox.** The permission model is a Node feature with its own limits, and
PNG rasterization happens in a separate process that has the resource limits only. Run scripts you did not write inside a
container or as a separate low-privilege user. Declarative JSON specs are data and execute
nothing; prefer them for untrusted input. Details: [guide](https://github.com/bsommers/ts-diagrams-as-code/blob/main/docs/guide.md#security) and the header
of `src/sandbox.ts`.

## Conformance

`tools/export_corpus.sh` runs the Python reference and records, for every example script and
spec, the SVG, the solved layout (`model.json`), the BOM, the README and the lint findings.
These records are in `conformance/`. The test suite must reproduce them:

- 373 example scripts: exact on all six artifacts (0 near, 0 failing, 0 known failures).
- 25 JSON spec cases (3 hand-written, 22 derived from examples): compared the same way.
- Unit records for number formatting, math, geometry, text, theme, spec validation and the Gantt
  kit.

Never hand-edit `conformance/` or `src/data/`; regenerate them against a Python checkout. The
rules for porting code are in [docs/PORTING.md](https://github.com/bsommers/ts-diagrams-as-code/blob/main/docs/PORTING.md), the work breakdown in
[docs/PLAN.md](https://github.com/bsommers/ts-diagrams-as-code/blob/main/docs/PLAN.md).

## Develop

```bash
npm ci
npm run typecheck
npm test            # unit, model and output parity
npm run conformance # only the corpus comparison
# regenerate the corpus (needs uv and a Python checkout)
DAC_PY_REPO=../diagrams-as-code tools/export_corpus.sh
```

## License

Apache-2.0. The math glyph outlines are derived from STIX Two Math (SIL Open Font
License 1.1, [docs/OFL-STIX.txt](https://github.com/bsommers/ts-diagrams-as-code/blob/main/docs/OFL-STIX.txt)). The text metrics are
derived from Arimo (Apache-2.0).
