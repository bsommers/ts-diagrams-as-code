# Agent guidelines

This is a TypeScript port of the Python `diagrams-as-code` package, which is the
reference implementation. Before you change code, read `docs/PORTING.md` (the
rules) and `docs/PLAN.md` (who owns what).

- Use `npm` only: `npm ci`, `npm run typecheck`, `npm test`.
- Do not add runtime dependencies. The core (`src/` except I/O modules) imports
  nothing from `node:*`.
- Never hand-edit `conformance/` or `src/data/`. Regenerate them with
  `tools/export_corpus.sh --only <module>` against a Python checkout (`DAC_PY_REPO`).
- Every number that reaches output goes through `src/py/format.ts`; every
  transcendental function goes through `src/py/math.ts`.
- Do not commit a failing suite. Conformance cases may be listed as known
  failures only in `tests/conformance/known.json`, with a reason.
