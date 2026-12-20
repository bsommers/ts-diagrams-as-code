# Checkpoint

Last updated: 2026-12-20

## State
- Wave 0 (contract) is done and pushed: the scaffold, `src/py/format.ts` (verified on CPython
  floats), the corpus exporter (373 examples, 3 specs), and docs/PLAN.md and docs/PORTING.md.
- `src/py/math.ts` is a stub whose API is fixed, so modules can import it before its port lands.
- Wave 1 is done (1093 tests): py/math (CR + CPython hypot; 348 documented 1-ulp glibc cases), geometry, text, theme/style/icons, spec front end.

## Next
- When wave 1 reports: run the full typecheck and suite, review each report against PORTING.md,
  export the new modules from `src/index.ts`, commit and push.
- Then launch wave 2 (object model: drawing/labels/shapes, elements/groups/constraints,
  connections/primitives/solids).

## Decisions
- A separate repo, held to the Python reference by `conformance/`. A monorepo is reconsidered at parity.
- The corpus is generated with Python 3.13 (pinned). `sum()` is Neumaier, which `pySum` mirrors.
- The core uses no `node:*` imports, so it can run in a browser.
