"""Spec cases: JSON spec in, SVG/model/BOM/lint out (the language-neutral tier)."""
from __future__ import annotations

import json

from _model import outputs, write_case


def export(ctx) -> dict:
    from diagrams_as_code.spec import load_diagram, load_spec

    count = 0
    index = []
    for path in sorted((ctx.py_repo / "examples" / "specs").glob("*.json")):
        stem = path.stem
        raw = json.loads(path.read_text(encoding="utf-8"))
        diag = load_diagram(raw)
        files = outputs(diag, stem)
        files["spec.json"] = raw
        files["normalized.json"] = load_spec(raw)
        write_case(ctx, f"specs/{stem}", files)
        index.append(stem)
        count += 1
    ctx.write_json("specs/index.json", index)
    return {"cases": count}
