# Plan: TypeScript port of diagrams-as-code

## Decision

This repository is a separate, parallel TypeScript implementation. The Python
repository stays the reference and keeps its own rules and releases. The two are
kept in step by a **conformance corpus** exported from Python
(`tools/export_corpus.sh`), not by hand. Merging the two into one monorepo
(`packages/py`, `packages/ts`, a shared `conformance/`) is reconsidered once
the TS port passes the whole corpus.

Scope: a full port (engine, kits, CLI, MCP, PDF), with a TypeScript builder API
in place of Python's `>>` and `with` syntax, and the JSON spec as the
language-neutral contract. The core runs in Node and in browsers.

## Lockstep rule (after parity)

A Python feature is done when its examples or spec cases are in the corpus. TS CI
regenerates nothing; it fails on any corpus case it does not reproduce, so a
Python change that the TS port has not followed is visible as a failing case
with a named owner module.

## Phases and waves

Each wave runs its agents in parallel. Each agent owns a disjoint set of files
(the TS modules, their tests, and its `tools/corpus/units_*.py`). Shared files
(`src/index.ts`, `package.json`, docs) are edited only by the coordinator
between waves. A wave ends with typecheck plus the full test suite green on the
Linux build host, then one commit and a push.

### Wave 0: contract (coordinator) - done
- Repo scaffold: strict TypeScript, ESM, Vitest, no runtime dependencies.
- `src/py/format.ts`: Python `round`, `repr`, `str`, `format(.nf)`, `//`, `%`,
  `sum` (Neumaier), and `renderer_svg._num`, verified on 4,638 CPython floats.
- Corpus exporter with `py_format`, `specs` (3 cases) and `examples` (373 scripts,
  22 of which spec v1 can express).
- Measured hazard: V8 `Math.hypot`, `atan2`, `sin`, `cos` disagree with
  CPython/glibc in 36%, 20%, 3% and 3% of samples. This makes `src/py/math.ts` a
  wave 1 task.

### Wave 1: foundations (5 agents, parallel)
1. `py/math.ts`: CPython `math.hypot` (vector_norm port), plus correctly rounded
   `sin`, `cos`, `tan`, `atan2`, `exp`, `log`, `log10`, `erf`, `pow` (double-double),
   matching glibc's results on a large corpus.
2. `geometry.ts`: Point, Size, Anchor, Rect, UnitBasis, Bezier curves, RoutedPath,
   flatten, units.
3. `text/`: metrics (generated Arimo and STIX widths), `rich`, `math` typesetting
   (generated STIX glyph outlines), plus top-level `metrics.ts` (wrap_text).
4. `theme.ts`, `style.ts`, `icon_glyphs.ts` (generated icon templates), `errors.ts`.
5. `spec/` model, parse, validate, schema: compared with every `normalized.json`
   and with error cases.

### Wave 2: object model (3 agents)
1. `drawing.ts`, `labels.ts`, `shapes.ts` (ShapeLibrary, icon catalog).
2. `elements.ts`, `groups.ts`, `constraints.ts`, `arrange.ts`, `context.ts`.
3. `connections.ts`, `primitives.ts`, `solids_mesh.ts`, `solids_view.ts`, `solids.ts`.
   The interfaces between these three come from the Python signatures. Agents read
   one another's files as they land, and the coordinator settles conflicts.

### Wave 3: engine (4 agents)
1. `router.ts`: orthogonal, Bezier, deflection, fillets.
2. `layout/`: base, layered, graph, flow, lanes, sidecar, badges, pipeline.
3. `renderer_svg.ts`, `renderer_interactive.ts`.
4. `diagram.ts` (builder API), `spec/build.ts`, `spec/export.ts`, `bom.ts`,
   `audit.ts`, `output.ts`.
Exit gate: all 3 spec cases and all 22 spec-expressible example cases reach
model parity and byte-identical SVG, BOM and lint output.

### Wave 4: kits and surfaces (5 agents)
1. `sequence.ts`. 2. `gantt.ts`. 3. `plot.ts` and `draft.ts`.
4. `pdf.ts` (zlib from `node:zlib`, behind an injectable deflate for browsers) and
   `rasterize.ts` (optional `@resvg/resvg-js` peer).
5. `cli.ts`, `cli_spec.ts`, `mcp.ts`, `mcp_spec.ts`, `agent_api.ts`, `sandbox.ts`
   (TS scripts run in a child process with resource limits and Node's permission model).

### Wave 5: examples (up to 6 agents, split by domain)
Translate the 373 example scripts to `examples/<domain>/<stem>.ts`. Each must
reproduce `conformance/examples/<domain>/<stem>/out.svg`. A conformance runner
reports pass, near and fail counts per domain.

### Wave 6: release surfaces
README, API reference generated from TSDoc, `llms.txt`, a browser playground on
GitHub Pages (spec in, SVG out), npm packaging, and a CI workflow. CI runs only
the TS suite against the committed corpus, on pull requests and pushes to main.

## Verification gates
- Per agent: typecheck plus the agent's own tests, on the Linux build host.
- Per wave: the full suite, a review of each agent's report against PORTING.md,
  a spot check of one rendered SVG diff, then a commit.
- Project: the conformance runner's pass count rises with each wave and never falls.

## Risks
- libm differences: these are left over even after `py/math.ts`. Any SVG that
  differs only by a 1 ulp rounding flip is reported as *near*, not hidden.
- Python `set` iteration order that reaches output. Porters must report each one.
- Corpus size (25 MB). This is acceptable as plain text for diffs; revisit if it
  passes 100 MB.
- Python keeps moving, so corpus regeneration is pinned to a recorded Python commit
  (`conformance/manifest.json`).
