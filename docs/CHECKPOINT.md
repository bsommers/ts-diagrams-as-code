# Checkpoint

Last updated: 2026-12-20

## State
- Wave 0 (contract): done and pushed.
- Wave 1 (foundations: py/math, geometry, text, theme/style/icons, spec front end): done and pushed.
- Wave 2 (object model: drawing, labels, shapes, elements, groups, constraints, connections,
  primitives, solids): done and pushed. 1,999 tests were passing.
- Wave 3 (engine: router, layout, renderers, Diagram/BOM/audit/output/spec build+export): done and pushed.
  3,470 tests pass (run locally; the build host was down). Spec conformance over 25 cases: 20 exact
  on every artifact, 0 fail, 5 known (see "Next").

## Next (start here after /clear)
1. DONE (uncommitted): the "constraints.ts solver bug" was not in the solver. `ConstraintSolver` and
   `Group` match Python line for line. The test double `FakeDiagram.group` (tests/layout/scene.ts)
   skipped the `calculateBounds()` that Python's group context manager runs on exit, so a nested
   group was solved with stale 120x60 bounds. Fixed there; `random_013` and `random_039` now pass
   as plain tests (the `it.fails` markers are gone). The real `Diagram` already did this.
2. DONE: `Diagram.layoutEntries` already existed (wave 3: a getter that reads `layoutFile` through
   `diagramIO.readText`, installed by output.ts). The checkpoint was stale. Tests added in
   tests/diagram/api.test.ts: file applied, missing file = no overrides, bad version throws.
3. HELD, needs a decision: dropping `spec.json` for the 5 cases (cloud/09, datacenter/04, iiot/03,
   data_engineering/01, 02) would remove real coverage. tests/conformance/specs.test.ts already
   checks them against what Python's own `load_diagram` produces (`rebuild` in units/export.json),
   counted as "known". Dropping would leave `loadDiagram` untested on those specs.
4. DONE: `pyMin`/`pyMax` live in py/format.ts (geometry, drawing, router, labels, solids_mesh,
   primitives, solids import them). audit's `EPS` is now `AUDIT_EPS`; solids re-exports mesh's `EPS`.
   index.ts still lists audit exports by name, which keeps its internals out of the public API.
5. Wave 4 (5 Sonnet agents): sequence; gantt; plot+draft; pdf+rasterize; cli+cli_spec+mcp+
   agent_api+sandbox. Then wave 5 (examples: first settle the int marker) and wave 6 (docs/site/pkg).
- Tests run on the build host through a helper script kept outside the repo (rsync the tree, then
  ssh and run npx). If the helper is gone, recreate it: rsync with `--exclude node_modules
  --exclude .git`, then `ssh -o BatchMode=yes` (falling back to `-6`), and run in the repo dir.

## Decisions
- Separate repo, held to the Python reference by `conformance/`. A monorepo is reconsidered at parity.
- The corpus is generated with Python 3.13 (pinned). `sum()` is Neumaier, which `pySum` mirrors.
- The core uses no `node:*` imports, so it can run in a browser.
- Agents run on Sonnet. The user was asked whether to use Fable for router, pipeline and parity
  debugging; no answer yet.
- The build host is reached through a helper outside the repo, which falls back to `ssh -6`. It
  is intermittently unreachable, and agents fall back to running locally and say so.
