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

## Wave 4 status (2026-12-20 23:45)
- DONE and committed (not pushed): sequence, gantt, plot+draft, pdf+rasterize, cli+cli_spec+mcp+mcp_spec+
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

## Wave 5 status (2026-12-21): DONE, committed (not pushed)
- All 373 examples ported to examples/<domain>/<stem>.ts; exact on all 6 artifacts (0 near, 0 fail, 0 known).
  Build host: typecheck clean, 37 files, 4,888 tests pass, 2 skipped. Int marker: none needed (PORTING.md).
- Only failure found was a translation bug (cad/08: Python's `.replace(",", "\\,")` covers the whole string).
- Follow-ups (cleanup, no output impact): `:g`/thousands formatters are duplicated across examples
  (calculus_math/_fmt.ts, physics/_fmt.ts, local fmtG; project_management imports calculus_math/_fmt.ts);
  finance/01 carries a local MT19937 `PyRandom`; physics/05 and engineering/09 use Math.asin/acos and
  chemistry/04 computes erfc as 1 - pyErf (py/math.ts has no asin/acos/erfc). Consider src/py homes for these.

## Wave 6 status (2026-12-21, in progress)
- Done before it: sandbox confined child process (436c5e2); src/py helpers consolidated, examples use them (406141c).
  Gate: 4,906 tests pass, 373/373 examples exact. Local main is ahead of origin by 9+ commits; NOT pushed
  (pushing needs the user's OK).
- 3 Sonnet agents: (A) README, docs/guide.md, llms.txt, CHANGELOG; (B) package.json, tsconfig.build.json,
  .github/workflows/ci.yml, a package smoke test (npm pack -> install -> import/cli/mcp); (C) site/ playground
  + typedoc API reference + .github/workflows/pages.yml (C does not edit package.json: it reports devDeps).
  Nothing is published or pushed; package stays private until the user decides.

## Next (start here after /clear)
1. DONE (uncommitted): the "constraints.ts solver bug" was not in the solver. `ConstraintSolver` and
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
6. DONE: wave 5. NEXT: the follow-ups above, then wave 6 (docs/site/pkg). Old note: wave 5 (examples: first settle the int marker) and wave 6 (docs/site/pkg).
- Tests run on the build host through a helper script kept outside the repo (rsync the tree, then
  ssh and run npx). If the helper is gone, recreate it: rsync with `--exclude node_modules
  --exclude .git`, then `ssh -o BatchMode=yes` (falling back to `-6`), and run in the repo dir.

## Resume notes (written 2026-12-20)
- HEAD 7044f6c, tree clean, nothing pushed. 3,473 tests pass; typecheck clean (run on the build host).
- Items 1, 2 and 4 are done. Item 1's cause was the FakeDiagram test double, not the solver.
- Before starting wave 4, confirm no other session is writing here: two idle `claude` processes had
  this directory as cwd (ps + readlink /proc/PID/cwd), and "Diagrams-as-code TypeScript rewrite
  evaluation" is the session that built waves 0-3.
- Wave 4 agents: pass `model: "sonnet"`. Each owns disjoint files; run typecheck plus the full suite
  on the build host between agents' work. Python reference: /home/bill/src/ai/diagrams-as-code.
- Dead end: do not look for the layout bug in constraints.ts or groups.ts; both match Python.

## Decisions
- Separate repo, held to the Python reference by `conformance/`. A monorepo is reconsidered at parity.
- The corpus is generated with Python 3.13 (pinned). `sum()` is Neumaier, which `pySum` mirrors.
- The core uses no `node:*` imports, so it can run in a browser.
- Agents run on Sonnet. The user was asked whether to use Fable for router, pipeline and parity
  debugging; no answer yet.
- The build host is reached through a helper outside the repo, which falls back to `ssh -6`. It
  is intermittently unreachable, and agents fall back to running locally and say so.
