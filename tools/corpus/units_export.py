"""Unit records for spec/export.py and the rest of spec/__init__.py: compact, to_spec, load_diagram, lint_diagram_spec.

``to_spec`` runs on recipe diagrams (see ``units_bom.py``) that are never solved, so the error messages and
the exported specs do not depend on the layout engine. The round trips (``load_diagram`` then ``to_spec``) and
``lint_diagram_spec`` do run the layout. ``rebuild`` holds what Python itself makes of the ``spec.json`` of an
example case whose spec does not reproduce the example's recorded output (a spec cannot say rank_gap, node_gap
or styles), so the TS conformance test can still check those cases against something Python produced.
"""
from __future__ import annotations

import json
import warnings

from units_bom import E, S, build

G = lambda label, id, ops, **o: {"op": "group", "label": label, "opts": {"id": id, **o}, "ops": ops}  # noqa: E731


def at(id, x, y, *anchor):
    return {"op": "call", "id": id, "method": "at", "args": [x, y, *anchor]}


def R(name, ops, **options):
    return {"name": name, "title": f"T {name}", "options": options, "ops": ops}


OK = [
    R("minimal", [S("a", "a"), S("B", "b")]),
    R("defaults_dropped", [S("a", "a", width=130, height=60, kind="box"), S("Other", "o", width=131, height=60)]),
    R("kinds", [S(k, f"n_{k}", kind=k) for k in ("box", "icon", "cylinder", "database", "server_rack", "cloud", "diamond")]
      + [S("I", "ic", kind="icon", icon="sensor")]),
    R("groups", [G("Outer", "outer", [S("A", "a"), G("Inner", "inner", [S("B", "b", metadata={"k": "v", "z": "9"})])]),
                 G("grp", "grp", [S("C", "c")]), S("D", "d"), E("a", "c", label="x"), E("outer", "d"), E("inner", "grp")]),
    R("pins", [S("A", "a"), S("B", "b"), S("C", "c"), at("a", 10, 20), at("b", 100.5, 50, "top_left"), at("c", 5, 5), at("c", 40, 60, "TOP_LEFT")]),
    R("edge_options", [S("A", "a"), S("B", "b"), E("a", "b"), E("a", "b", label="dash", style="dashed", color="#ff8800"),
                       E("b", "a", style="dotted", arrowHead=False), E("a", "b", arrowTail=True), E("a", "b", arrowHead=False, arrowTail=True),
                       E("a", "b", arrowHead=False), E("a", "b", twoWay=True), E("a", "b", routing="direct"), E("a", "b", routing="curve"),
                       E("a", "b", routing="orthogonal", label="o")]),
    R("caption", [S("A", "a"), {"op": "caption", "text": "Figure *one*", "opts": {"id": "cap"}}]),
    R("diagram_options", [S("A", "a"), S("B", "b"), E("a", "b")], theme="paper", layout="auto", direction="TB", width=500, rankGap=100),
    R("manual_layout", [S("A", "a"), at("a", 1, 2)], layout="manual"),
    R("metadata_strings", [S("A", "a", metadata={"owner": "me", "tier": "1"})]),
    R("empty", []),
    R("labels_equal_ids", [S("same", "same"), S("diff", "other")]),
]

ERRORS = [
    R("text", [S("A", "a"), {"op": "text", "text": "note", "opts": {"id": "note"}}]),
    R("bracket", [{"op": "bracket", "label": "b", "opts": {"id": "br"}}]),
    R("polygon", [{"op": "polygon", "points": [[0, 0], [1, 0], [0, 1]], "opts": {"id": "poly"}}]),
    R("point", [S("A", "a"), {"op": "point", "x": 1, "y": 2, "opts": {"id": "pt"}}]),
    R("relative", [S("A", "a"), S("B", "b"), {"op": "call", "id": "b", "method": "right_of", "args": [{"ref": "a"}]}]),
    R("below_and_pin", [S("A", "a"), S("B", "b"), at("b", 1, 1), {"op": "call", "id": "b", "method": "below", "args": [{"ref": "a"}]}]),
    R("center_pin", [S("A", "a"), at("a", 10, 10, "center")]),
    R("bad_kind", [S("A", "a", kind="weird")]),
    R("nesting", [S("A", "a"), S("B", "b"), {"op": "call", "id": "b", "method": "inside", "args": [{"ref": "a"}]}]),
    R("label_position", [S("A", "a", labelPosition="bottom")]),
    R("fit_label", [S("A", "a", fitLabel=False)]),
    R("metadata_int", [S("A", "a", metadata={"n": 5})]),
    R("metadata_mixed", [S("A", "a", metadata={"s": "x", "n": None})]),
    R("group_padding", [G("G", "g", [S("A", "a")], padding=10)]),
    R("group_header", [G("G", "g", [S("A", "a")], headerHeight=40)]),
    R("group_style", [G("G", "g", [S("A", "a")], style={"$style": {"fill": "#eee"}})]),
    R("group_child_style", [G("G", "g", [S("A", "a")], childStyle={"$style": {"stroke": "#111"}})]),
    R("group_flow", [G("G", "g", [S("A", "a"), S("B", "b")]), {"op": "call", "id": "g", "method": "vertical_flow", "args": []}]),
    R("edge_port", [S("A", "a"), S("B", "b"), E("a", "b", sourcePort="east")]),
    R("edge_target_port", [S("A", "a"), S("B", "b"), E("a", "b", targetPort="north")]),
    R("edge_waypoints", [S("A", "a"), S("B", "b"), E("a", "b", manualWaypoints=[[1, 2]])]),
    R("edge_head", [S("A", "a"), S("B", "b"), E("a", "b", head="stealth")]),
    R("edge_width", [S("A", "a"), S("B", "b"), E("a", "b", width=3)]),
    R("edge_arrow_size", [S("A", "a"), S("B", "b"), E("a", "b", arrowSize=2)]),
    R("edge_ellipsis", [S("A", "a"), S("B", "b"), E("a", "b", ellipsis=True)]),
    R("edge_metadata", [S("A", "a"), S("B", "b"), E("a", "b", metadata={"k": "v"})]),
    R("edge_z", [S("A", "a"), S("B", "b"), E("a", "b", z=1)]),
    R("edge_corner", [S("A", "a"), S("B", "b"), E("a", "b", cornerRadius=4)]),
    R("edge_corner_zero", [S("A", "a"), S("B", "b"), E("a", "b", cornerRadius=0)]),
    R("edge_clearance", [S("A", "a"), S("B", "b"), E("a", "b", clearance=3)]),
    R("edge_via", [S("A", "a"), S("B", "b"), E("a", "b", via=[[5, 5]])]),
    R("edge_trunk", [S("A", "a"), S("B", "b"), E("a", "b", trunk=20)]),
    R("edge_style_bold", [S("A", "a"), S("B", "b"), E("a", "b", style="bold")]),
    R("edge_routing_spline", [S("A", "a"), S("B", "b"), E("a", "b", routing="spline")]),
    R("two_captions", [{"op": "caption", "text": "one", "opts": {"id": "c1"}}, {"op": "caption", "text": "two", "opts": {"id": "c2"}}]),
    R("theme_override", [S("A", "a")], theme="paper", themeOverrides={"background": "#000000"}),
    R("group_before_node", [G("G", "g", [S("A", "a", kind="weird")], padding=1)]),
    R("node_before_edge", [S("A", "a", kind="weird"), S("B", "b"), E("a", "b", sourcePort="east")]),
    R("edge_to_anchor", [S("A", "a"), S("B", "b"), {"op": "anchor", "id": "a", "side": "right", "fraction": 0.25, "name": "ar"}, E({"ref": "ar"}, "b")]),
]

RAWS = {
    "minimal": {"version": 1, "nodes": [{"id": "a"}]},
    "defaults_spelled": {"version": 1, "title": "Diagram", "theme": "iiot_dark_gold", "layout": "auto", "direction": "LR",
                         "nodes": [{"id": "a", "label": "a", "kind": "box", "width": 130, "height": 60}],
                         "edges": [], "groups": []},
    "kitchen_sink": {"version": 1, "title": "Sink", "theme": "paper", "layout": "auto", "direction": "TB", "caption": "Cap *tion*",
                     "groups": [{"id": "g1", "label": "Group one"}, {"id": "g2", "parent": "g1"}],
                     "nodes": [{"id": "a", "label": "Alpha", "kind": "database", "group": "g2", "metadata": {"k": "v"}},
                               {"id": "b", "kind": "icon", "icon": "sensor", "width": 150, "height": 70, "group": "g1"},
                               {"id": "c", "label": "Gamma", "kind": "cloud"}],
                     "edges": [{"from": "a", "to": "b", "label": "x", "style": "dashed", "color": "#336699", "arrow": "both", "routing": "curve"},
                               {"from": "b", "to": "c", "arrow": "back"}, {"from": "c", "to": "g1", "arrow": "none", "routing": "direct"}]},
    "manual": {"version": 1, "layout": "manual", "nodes": [{"id": "a", "at": [10, 20]}, {"id": "b", "at": [300.5, 40.25], "width": 100}],
               "edges": [{"from": "a", "to": "b"}]},
    "grown_label": {"version": 1, "layout": "auto", "nodes": [{"id": "a", "label": "A label that is much too long for a narrow node", "width": 40, "height": 24},
                                                           {"id": "b", "label": "$x^2$ and more text to force growth", "width": 30, "height": 20}],
                    "edges": [{"from": "a", "to": "b", "label": "link"}]},
    "pinned_overlap": {"version": 1, "layout": "auto", "nodes": [{"id": "a", "at": [100, 100]}, {"id": "b", "at": [100, 100]}, {"id": "c"}],
                       "edges": [{"from": "a", "to": "c"}]},
    "empty_label": {"version": 1, "nodes": [{"id": "a", "label": ""}, {"id": "b", "label": "b"}]},
}


def dumps_text(d):
    from diagrams_as_code.spec import dumps
    return dumps(d)


def call(fn):
    try:
        return {"out": fn()}
    except Exception as exc:  # noqa: BLE001
        return {"error": type(exc).__name__, "message": str(exc)}


def export(ctx) -> dict:
    from _model import model_dump, outputs
    from diagrams_as_code.spec import compact, lint_diagram_spec, load_diagram, load_spec, to_spec

    ok = [{"name": r["name"], **call(lambda r=r: dumps_text(to_spec(build(r))))} for r in OK]
    errors = [{"name": r["name"], **call(lambda r=r: dumps_text(to_spec(build(r))))} for r in ERRORS]

    compacts, roundtrips, lints = [], [], []
    for name, raw in RAWS.items():
        compacts.append({"name": name, **call(lambda raw=raw: dumps_text(compact(load_spec(raw))))})
        roundtrips.append({"name": name, **call(lambda raw=raw: dumps_text(to_spec(load_diagram(raw))))})
        for ignore in ([], ["canvas_mostly_empty"], ["canvas_mostly_empty", "node_overlap", "nope"]):
            lints.append({"name": name, "ignore": ignore, **call(lambda raw=raw, ignore=ignore: lint_diagram_spec(load_spec(raw), ignore))})
    # build_diagram on a spec, then the model: what the spec build produces beyond the conformance cases
    models = []
    for name in ("kitchen_sink", "manual", "grown_label"):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            models.append({"name": name, "model": model_dump(load_diagram(RAWS[name]))})

    rebuild = {}
    for spec_path in sorted((ctx.out / "examples").glob("*/*/spec.json")):
        case_dir = spec_path.parent
        rel = f"examples/{case_dir.parent.name}/{case_dir.name}"
        raw = json.loads(spec_path.read_text(encoding="utf-8"))
        want = (case_dir / "out.svg").read_text(encoding="utf-8")
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                diag = load_diagram(raw)
            files = outputs(diag, case_dir.name)
        except Exception as exc:  # noqa: BLE001
            rebuild[rel] = {"error": f"{type(exc).__name__}: {exc}"}
            continue
        if files["out.svg"] != want:
            rebuild[rel] = {"files": files}

    out = {
        "recipes": OK + ERRORS, "to_spec": ok, "errors": errors, "raws": RAWS, "compact": compacts,
        "roundtrip": roundtrips, "lint": lints, "models": models, "rebuild": rebuild,
    }
    ctx.write_json("units/export.json", out)
    return {"to_spec": len(ok), "errors": len(errors), "rebuild": sorted(rebuild)}
