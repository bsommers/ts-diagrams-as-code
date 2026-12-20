"""Shared helpers: dump a solved Diagram as the language-neutral records the TS tests compare."""
from __future__ import annotations

import json
import tempfile
import warnings
from pathlib import Path
from typing import Any


def model_dump(diag: Any) -> dict:
    """Canvas size, every element's box and every routed edge, at full float precision."""
    diag._ensure_solved()
    elements = []
    for el in diag.all_elements():
        b = el.bounds
        parent = getattr(el, "parent", None)
        elements.append({
            "id": el.id, "type": type(el).__name__,
            "x": float(b.x), "y": float(b.y), "width": float(b.width), "height": float(b.height),
            "parent": getattr(parent, "id", None),
        })
    edges = []
    routes = getattr(diag, "routes", {}) or {}
    for e in diag.edges:
        path = routes.get(e)
        rec = {"source": getattr(e.source, "id", None), "target": getattr(e.target, "id", None),
               "label": e.label or ""}
        if path is not None:
            rec["kind"] = path.kind.value if hasattr(path.kind, "value") else str(path.kind)
            rec["points"] = [[float(p.x), float(p.y)] for p in path.points]
            rec["corner_radius"] = float(path.corner_radius)
        edges.append(rec)
    return {"title": diag.title, "theme": diag.theme.name,
            "canvas": {"width": float(diag.width), "height": float(diag.height)},
            "elements": elements, "edges": edges}


def outputs(diag: Any, stem: str) -> dict[str, Any]:
    """Every output of ``diag`` the corpus records, keyed by file name."""
    from diagrams_as_code.agent_api import findings_json
    from diagrams_as_code.audit import audit_findings

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        svg = diag.render_svg()
        model = model_dump(diag)
    out: dict[str, Any] = {"out.svg": svg, "model.json": model}
    out["layout_warnings.json"] = [str(w.message) for w in caught]
    bom = diag.bom
    if callable(bom):
        bom = bom()
    out["bom.json"] = json.loads(bom.to_json())
    with tempfile.TemporaryDirectory() as tmp:
        readme = Path(tmp) / "README.md"
        diag.generate_readme(f"{stem}.svg", readme)
        out["README.md"] = readme.read_text(encoding="utf-8")
    try:
        out["lint.json"] = findings_json(audit_findings(diag))
    except Exception as exc:  # lint is optional per case
        out["lint.json"] = {"error": f"{type(exc).__name__}: {exc}"}
    return out


def write_case(ctx: Any, rel_dir: str, files: dict[str, Any]) -> None:
    for name, value in files.items():
        if name.endswith(".json"):
            ctx.write_json(f"{rel_dir}/{name}", value)
        else:
            ctx.write_text(f"{rel_dir}/{name}", value)
