# Checkpoint

Last updated: 2026-12-22

## Resume here (2026-12-22, evening)
- Waves 0-6 and all follow-ups are done and pushed. Last code commit: ade8337 (the `layoutFile`
  warning); only docs (its changelog line and this checkpoint) were committed after it.
- The user approved that docs commit and push ("yes, commit and push"). Used up: ask before any new push.
- ade8337: CI and Pages passed. Typecheck clean and 4,911 tests pass, 10 skipped, on the build host.
  The changelog edit is docs only; no tests rerun for it.
- npm release prep (user chose it, 2026-12-22 night), committed and pushed ("yes, commit and push"; used up): version 0.1.0,
  `private` removed, `bin` path without `./` (npm 11 warned on it), exports `import` -> `default` so
  CommonJS can `require` (Node >=22.13 has require(esm)), new package test for that, README/guide
  install via `npm i`, CHANGELOG `## 0.1.0 (2026-12-22)`, capabilities.json + mcp test version.
  Verified on the build host: gate 4,911 pass / 11 skipped, package tests 9/9, publish dry-run clean,
  README sample runs from the tarball in CJS and ESM projects. Name `ts-diagrams-as-code` free on npm.
  Not done, left to the user: `npm login` (this machine is logged out), then `npm publish`.
- Other open items, for the user to decide:
  2. Monorepo with the Python package: to be reconsidered at parity, which the examples now meet.
  3. Whether to use Fable for router/pipeline/parity debugging (asked earlier, no answer).
- Several sessions have shared this tree. Before editing or running the gate, check for other writers
  (`git status` twice; processes with this directory as cwd). A gate run during another session's
  edits gave 2 false failures. Do not stop sessions you did not start.
- The stuck `tests/py/math.test.ts` run on the build host was killed at the user's request.
  No orphaned Python process belonging to this repo was found.

## State
- Wave 0 (contract): done and pushed.
- Wave 1 (foundations: py/math, geometry, text, theme/style/icons, spec front end): done and pushed.
- Wave 2 (object model: drawing, labels, shapes, elements, groups, constraints, connections,
  primitives, solids): done and pushed. 1,999 tests were passing.
- Wave 3 (engine: router, layout, renderers, Diagram/BOM/audit/output/spec build+export): done and pushed.
  3,470 tests pass (run locally; the build host was down). Spec conformance over 25 cases: 20 exact
  on every artifact, 0 fail, 5 known (since closed; all examples are exact as of wave 5).

## Wave 4 status (2026-12-20 23:45)
- DONE, committed and pushed: sequence, gantt, plot+draft, pdf+rasterize, cli+cli_spec+mcp+mcp_spec+
  agent_api+sandbox. Build host: typecheck clean, 36 files, 4,515 tests pass, 2 skipped.
- The first wave 4 run died because tools/corpus/units_gantt.py built minute/hour ticks over 300-year
  ranges (13 GB). It now skips those scales for ranges over 4 days. conformance/units/gantt.json is 7 MB.
- gantt is exported from index.ts as the `gantt` namespace (avoids Task/Palette/date collisions).
  mcp/cli are not in index.ts (they import node:*). `Diagram.connect` takes `manualWaypoints` (ConnectOptions).
- Sandbox (fixed 2026-12-21): now a child process like Python's (process-group kill, ulimit -t/-d, heap cap,
  fd 1 discarded) plus Node's permission model: reads only package/script dir/scratch, writes only scratch,
  no child processes/addons, no network on Node 25+. PNG is rasterized by the server from the child's SVG.
  Source mode allows workers (tsx needs one; permissions are inherited). Still not an OS sandbox: the MCP
  server warns on stderr when Node cannot confine; docs say to use a container/low-privilege user.

## Wave 5 status (2026-12-21): DONE, committed and pushed
- All 373 examples ported to examples/<domain>/<stem>.ts; exact on all 6 artifacts (0 near, 0 fail, 0 known).
  Build host: typecheck clean, 37 files, 4,888 tests pass, 2 skipped. Int marker: none needed (PORTING.md).
- Only failure found was a translation bug (cad/08: Python's `.replace(",", "\\,")` covers the whole string).
- Follow-ups (DONE in 406141c: shared formatters, asin/acos/erfc, random.Random). They were: `:g`/thousands formatters are duplicated across examples
  (calculus_math/_fmt.ts, physics/_fmt.ts, local fmtG; project_management imports calculus_math/_fmt.ts);
  finance/01 carries a local MT19937 `PyRandom`; physics/05 and engineering/09 use Math.asin/acos and
  chemistry/04 computes erfc as 1 - pyErf (py/math.ts has no asin/acos/erfc). Consider src/py homes for these.

## Wave 6 status (2026-12-21): DONE, committed and pushed
- Playground + API docs (site/, tools/site/, typedoc.json, pages.yml), packaging + CI (exports ., ./output,
  ./sandbox, ./mcp, ./cli; sideEffects removed; engines >=22.13 by the user's decision; CI matrix 22.13/22/24/
  newest + package job; tests/package behind DAC_PACKAGE_TEST=1), docs (README, docs/guide.md, llms.txt,
  CHANGELOG.md). Gate on the build host: typecheck, 4,906 tests, 373/373 examples exact, build, package
  test 7/7, site build (typedoc 0 errors, 17 warnings).
- USER DECISIONS (2026-12-21, verbatim: "yes raise to 22.13 and push"). Pushed 00f77b4.
- First CI run: test on Node 22.13 failed in source mode only (tsx on Node 22 < ~22.24 starts esbuild as a
  child process, which the sandbox's permission model denies). Fixed in CI: source-mode tests run on
  22/24/newest; the package job (compiled, no tsx) runs on 22.13 and 22 (verified 7/7 on 22.13).
- Pages: enabled by the user's decision (verbatim: "yes enable pages and re-run the deploy") with
  build_type=workflow; deploy of 6a78783 succeeded; https://bsommers.github.io/ts-diagrams-as-code/ and
  /api/ return 200. CI on 6a78783: all 5 jobs green.
- Follow-ups 1-6 DONE (857ad3a, pushed 2026-12-22): ./plot ./draft ./sequence ./gantt
  subpath exports (api listing tested against exports); `source cad/01` fails in Python too (not a bug);
  docs/capabilities.json hand-written like Python's, shipped, MCP falls back to it; Shape extra keys = metadata
  as in Python (docs fixed); layoutEntries empty without output.ts/setDiagramIO (documented + tested; now
  warns, see the top section); typedoc 0 warnings. Gate on the build host: 4,911 tests,
  373 exact, package 8/8, site build clean.
- Follow-ups found by the docs agent (all handled, see the line above):
  1. Plot and Draft are not exported (no index re-export, no ./plot or ./draft subpath); `api` lists a
     nonexistent `ts-diagrams-as-code/plot` path. Docs currently say to import from src/plot.js.
  2. CLI `source cad/01` fails ("no example '01'") though help says the numeric prefix is optional.
  3. MCP `capabilities` reads docs/capabilities.json, which this repo lacks (returns not_found).
  4. Some examples pass Shape metadata as extra top-level keys; PORTING.md says `metadata: {...}`.
  5. `layoutEntries?.size` was 0 after loading a valid layout file via `layoutFile` (uninvestigated).
  6. typedoc warns about 17 referenced-but-unexported types (Box, Pt, Dict, WarningHandler...).

## Earlier follow-ups after wave 3 (history, all closed)
1. DONE: the "constraints.ts solver bug" was not in the solver. `ConstraintSolver` and
   `Group` match Python line for line. The test double `FakeDiagram.group` (tests/layout/scene.ts)
   skipped the `calculateBounds()` that Python's group context manager runs on exit, so a nested
   group was solved with stale 120x60 bounds. Fixed there; `random_013` and `random_039` now pass
   as plain tests (the `it.fails` markers are gone). The real `Diagram` already did this.
2. DONE: `Diagram.layoutEntries` already existed (wave 3: a getter that reads `layoutFile` through
   `diagramIO.readText`, installed by output.ts). The checkpoint was stale. Tests added in
   tests/diagram/api.test.ts: file applied, missing file = no overrides, bad version throws.
3. SKIPPED by the user's decision ("skip item 3"): keep spec.json for the 5 example cases. The "known"
   checks against Python's `load_diagram` (`rebuild` in units/export.json) stay. Do not revisit.
4. DONE: `pyMin`/`pyMax` live in py/format.ts (geometry, drawing, router, labels, solids_mesh,
   primitives, solids import them). audit's `EPS` is now `AUDIT_EPS`; solids re-exports mesh's `EPS`.
   index.ts still lists audit exports by name, which keeps its internals out of the public API.
5. DONE: Wave 4 (5 Sonnet agents, disjoint files, per docs/PLAN.md): sequence; gantt; plot+draft; pdf+rasterize; cli+cli_spec+mcp+
   agent_api+sandbox.
6. DONE: waves 5 and 6.
- Tests run on the build host through a helper script kept outside the repo (rsync the tree, then
  ssh and run npx). If the helper is gone, recreate it: rsync with `--exclude node_modules
  --exclude .git`, then `ssh -o BatchMode=yes` (falling back to `-6`), and run in the repo dir.

## Notes that still apply
- Dead end: do not look for the layout bug in constraints.ts or groups.ts; both match Python. The
  cause was the FakeDiagram test double.
- Python reference: the checkout named by DAC_PY_REPO. Pass `model: "sonnet"` to agents.

## Decisions
- Separate repo, held to the Python reference by `conformance/`. A monorepo is reconsidered at parity.
- The corpus is generated with Python 3.13 (pinned). `sum()` is Neumaier, which `pySum` mirrors.
- The core uses no `node:*` imports, so it can run in a browser.
- Agents run on Sonnet. The user was asked whether to use Fable for router, pipeline and parity
  debugging; no answer yet.
- The build host is reached through a helper outside the repo, which falls back to `ssh -6`. It
  is intermittently unreachable, and agents fall back to running locally and say so.

## 2026-12-22
- USER DECISION (verbatim: "yes push and add the warning"): a `layoutFile` with no installed reader now emits a
  LayoutWarning once per diagram and file (src/diagram.ts layoutEntries; test in tests/diagram/api.test.ts).
  Build-host gate: typecheck clean, 4,911 tests pass, 373/373 examples exact, package test 8/8, site build clean.
  Pushed with 857ad3a and 8bb21e2. Nothing pending.
