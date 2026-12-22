# ts-diagrams-as-code

A TypeScript port of [diagrams-as-code](https://github.com/bsommers/diagrams-as-code),
a declarative vector diagramming engine. You describe a diagram in code (or as JSON) and get
SVG, PNG, PDF and a Bill of Materials (BOM) back. It has constraint placement, Manhattan and
Bezier edge routing, themes, icons, technical-drawing kits (sequence diagrams, Gantt charts,
plots, drafting) and a lint pass for visual defects. It has no runtime dependencies, and the
core runs in Node and in browsers.

The Python package is the reference. This port reproduces its output byte for byte; see
[Conformance](#conformance).

**Status.** Functionally complete, not yet published to npm (`package.json` is `"private": true`).
For now, install from a clone. The package entry points are `.`, `./output`, `./sandbox`, `./mcp`, `./cli`, `./plot`, `./draft`,
`./sequence` and `./gantt`; `Plot` and `Draft` are imported from `ts-diagrams-as-code/plot` and
`ts-diagrams-as-code/draft` (in a clone: `src/plot.js` and `src/draft.js`).

## Install

```bash
git clone <this repository> ts-diagrams-as-code
cd ts-diagrams-as-code
npm ci
```

Node 22.13 or newer. PNG output needs one rasterizer: the optional peer
dependency `@resvg/resvg-js`, or Inkscape, or ImageMagick, found on `PATH`.

## First diagram

```ts
import { Diagram } from "./src/index.js";
import { renderAll } from "./src/output.js";

const diag = Diagram.run("Request path", { theme: "paper", layout: "auto", direction: "LR" }, (d) => {
  const web = d.shape("Web", { id: "web", icon: "laptop" });
  const api = d.shape("API", { id: "api", icon: "server" });
  const db = d.shape("Orders DB", { id: "db", kind: "database" });
  d.connect(web, api, { label: "HTTPS" });
  d.connect(api, db, { label: "SQL", routing: "curve" });
});

renderAll(diag, "out", "request_path", ["svg", "bom"]); // out/request_path.svg, out/request_path_README.md
```

Run it with `npx tsx first.ts`. `diag.renderSvg()` returns the SVG text without touching the
file system. The [guide](docs/guide.md) covers the API, layout, themes, JSON specs, the kits, the
CLI, the MCP server and the differences from Python.

## Command line

```bash
npx tsx src/cli.ts render examples/biology/01_central_dogma.ts --out out --format svg,pdf,bom
npx tsx src/cli.ts lint examples/cloud
npx tsx src/cli.ts render-spec conformance/specs/01_web_request_path/spec.json --out out
npx tsx src/cli.ts themes
```

Commands: `render`, `lint`, `layout export`, `mcp`, `themes`, `icons`, `api`, `examples`,
`source`, `render-spec`, `lint-spec`, `validate-spec`. Every command that reports results takes
`--json`. `npm run build` compiles to `dist/`, where `node dist/cli.js` (the
`diagrams-as-code-ts` bin) runs JavaScript scripts; TypeScript scripts need `tsx`.

## Examples

`examples/<domain>/<stem>.ts` holds 373 scripts across 35 domains and the top-level `_top` (cloud, network engineering,
datacenter, IIoT, ML models, physics, calculus, chemistry, CAD, project management and more).
Each exports `diagram()`. List them with `npx tsx src/cli.ts examples`, print one with
`npx tsx src/cli.ts source cad/third_angle_projection`, and run one with `npx tsx examples/cad/01_third_angle_projection.ts out`.

## MCP server

`diagrams-as-code-ts mcp --root DIR` serves 14 tools over stdio (`render`, `lint`,
`render_source`, `lint_source`, `render_spec`, `lint_spec`, `validate_spec`, `list_examples`,
`get_example`, `list_domains`, `describe_api`, `capabilities`, `list_themes`, `list_icons`).
See the [guide](docs/guide.md#mcp-server).

## Security

The MCP server and `render_source` run diagram scripts, which are arbitrary code. Each script runs
in a child process with a wall-clock timeout (default 60 s), CPU and memory limits (POSIX
`ulimit`, V8 heap cap), no stdin, discarded stdout, capped stderr and a scrubbed environment.
The child is also confined by Node's permission model (available on every supported Node): it can read only the
package directory, the script's directory and a scratch directory, write only the scratch
directory, and cannot start processes or load native addons. Node 25 and newer also denies
network access; on 22.13 to 24 the network is not blocked.

**This is not an OS sandbox.** The permission model is a Node feature with its own limits, and
PNG rasterization happens in the server process. Run scripts you did not write inside a
container or as a separate low-privilege user. Declarative JSON specs are data and execute
nothing; prefer them for untrusted input. Details: [guide](docs/guide.md#security) and the header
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
rules for porting code are in [docs/PORTING.md](docs/PORTING.md), the work breakdown in
[docs/PLAN.md](docs/PLAN.md).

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
License 1.1, [docs/OFL-STIX.txt](docs/OFL-STIX.txt)). The text metrics are
derived from Arimo (Apache-2.0).
