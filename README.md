# ts-diagrams-as-code

A TypeScript port of [diagrams-as-code](https://github.com/bsommers/diagrams-as-code),
a declarative vector diagramming engine with constraint placement, Manhattan and
Bezier edge routing, themes, icons, technical-drawing kits and Bill of Materials
output, with zero runtime dependencies.

**Status: in progress.** See [docs/PLAN.md](docs/PLAN.md) for the phases.

## How it stays in step with Python

The Python package is the reference. `tools/export_corpus.sh` runs it and records
what it produces for every example script and JSON spec: the SVG, the solved
layout, the BOM and the lint findings. Those records are in `conformance/`. The
TypeScript test suite must reproduce them byte for byte, so the two
implementations cannot drift apart unnoticed. See [docs/PORTING.md](docs/PORTING.md).

## Develop

```bash
npm ci
npm run typecheck
npm test
# regenerate the corpus (needs uv and a Python checkout)
DAC_PY_REPO=../diagrams-as-code tools/export_corpus.sh
```

## License

Apache-2.0. The math glyph outlines are derived from STIX Two Math (SIL Open Font
License 1.1, [docs/OFL-STIX.txt](docs/OFL-STIX.txt)). The text metrics are
derived from Arimo (Apache-2.0).
