"""Unit records for audit.py: edge_problems, side, shared_run, label_overflows, Finding and audit_findings.

``audit_findings`` runs on recipe diagrams (see ``units_bom.py``) whose boxes and routes are given by hand
(``bounds`` ops and ``routes``), so the records do not depend on the layout engine or the router.
"""
from __future__ import annotations

from units_bom import E, S, build

G = lambda label, id, ops, **o: {"op": "group", "label": label, "opts": {"id": id, **o}, "ops": ops}  # noqa: E731
B = lambda id, x, y, w, h: {"op": "bounds", "id": id, "x": x, "y": y, "w": w, "h": h}  # noqa: E731


def R(edge, points, kind="polyline", cornerRadius=0.0):
    return {"edge": edge, "kind": kind, "points": points, "cornerRadius": cornerRadius}


def recipe(name, ops, routes, **options):
    return {"name": name, "title": name, "options": {"width": 400, "height": 240, **options}, "ops": ops, "routes": routes}


def overlay_boxes(*boxes):
    return [B(i, *b) for i, b in boxes]


RECIPES = [
    recipe("clean", [S("A", "a"), S("B", "b"), E("a", "b", label="ok"), B("a", 40, 80, 80, 40), B("b", 280, 80, 80, 40)],
           [R(0, [[120, 100], [280, 100]])], width=400, height=200),
    recipe("through_node", [S("A", "a"), S("B", "b"), S("Wall", "w"), E("a", "b"),
                            B("a", 20, 100, 60, 40), B("b", 320, 100, 60, 40), B("w", 170, 90, 60, 60)],
           [R(0, [[80, 120], [320, 120]])]),
    recipe("own_endpoint", [S("A", "a"), S("B", "b"), E("a", "b"), B("a", 20, 100, 100, 60), B("b", 300, 100, 60, 60)],
           [R(0, [[70, 130], [300, 130]])]),
    recipe("tangent", [S("A", "a"), S("B", "b"), E("a", "b"), B("a", 20, 20, 80, 60), B("b", 220, 20, 80, 60)],
           [R(0, [[100, 30], [100, 120], [220, 120], [220, 70]])]),
    recipe("tangent_arrival_both", [S("A", "a"), S("B", "b"), E("a", "b"), B("a", 40, 40, 80, 60), B("b", 240, 40, 80, 60)],
           [R(0, [[120, 40], [120, 100], [240, 100], [240, 40]])]),
    recipe("fixed_route_tangent", [S("A", "a"), S("B", "b"), E("a", "b", manualWaypoints=[[1, 1]]), B("a", 40, 40, 80, 60), B("b", 240, 40, 80, 60)],
           [R(0, [[120, 40], [120, 100], [240, 100], [240, 40]])]),
    recipe("edge_on_edge", [S("A", "a"), S("B", "b"), S("C", "c"), S("D", "d"), E("a", "b"), E("c", "d"),
                            B("a", 10, 20, 60, 40), B("b", 330, 20, 60, 40), B("c", 10, 150, 60, 40), B("d", 330, 150, 60, 40)],
           [R(0, [[70, 40], [200, 40], [200, 100], [330, 100], [330, 60]]), R(1, [[70, 170], [150, 170], [150, 100], [260, 100], [260, 170], [330, 170]])]),
    recipe("shared_trunk_ok", [S("A", "a"), S("B", "b"), S("C", "c"), E("a", "b"), E("a", "c"),
                               B("a", 10, 90, 60, 40), B("b", 300, 20, 60, 40), B("c", 300, 160, 60, 40)],
           [R(0, [[70, 110], [200, 110], [200, 40], [300, 40]]), R(1, [[70, 110], [200, 110], [200, 180], [300, 180]])]),
    recipe("badges", [S("A", "a"), S("B", "b"), S("C", "c"), S("D", "d"), S("Block", "blk"),
                      E("a", "b", label="alpha"), E("c", "d", label="beta"), E("a", "d", label="gamma"),
                      B("a", 20, 20, 60, 40), B("b", 320, 20, 60, 40), B("c", 20, 160, 60, 40), B("d", 320, 160, 60, 40),
                      B("blk", 180, 85, 60, 40)],
           [R(0, [[80, 40], [320, 40]]), R(1, [[80, 180], [320, 180]]), R(2, [[80, 50], [200, 50], [200, 110], [200, 180], [320, 180]])]),
    recipe("badge_overlap_and_crossing", [S("A", "a"), S("B", "b"), S("C", "c"), S("D", "d"),
                                          E("a", "b", label="same text"), E("c", "d", label="other text"), E("a", "d"),
                                          B("a", 20, 100, 60, 40), B("b", 320, 100, 60, 40), B("c", 20, 160, 60, 40), B("d", 320, 160, 60, 40)],
           [R(0, [[80, 120], [320, 120]]), R(1, [[80, 124], [320, 124]]), R(2, [[200, 20], [200, 200]])]),
    recipe("badge_wrapped_and_shared", [S("A", "a"), S("B", "b"), S("C", "c"),
                                        E("a", "b", label="a rather long edge label that wraps"), E("a", "c", label="a rather long edge label that wraps"),
                                        B("a", 20, 100, 60, 40), B("b", 320, 20, 60, 40), B("c", 320, 180, 60, 40)],
           [R(0, [[80, 120], [200, 120], [200, 40], [320, 40]]), R(1, [[80, 120], [200, 120], [200, 200], [320, 200]])]),
    recipe("groups", [G("Left", "gl", [S("A", "a"), S("B", "b")]), G("Right with a very long title here", "gr", [S("C", "c")]),
                      S("Stray", "s"), E("a", "c", label="cross"), E("b", "c"),
                      B("a", 30, 60, 60, 40), B("b", 30, 140, 60, 40), B("c", 250, 60, 60, 40), B("s", 150, 100, 60, 40),
                      B("gl", 10, 10, 120, 200), B("gr", 220, 10, 90, 100)],
           [R(0, [[90, 80], [250, 80]]), R(1, [[90, 160], [160, 160], [160, 80], [250, 80]])]),
    recipe("group_overlap", [G("One", "g1", [S("A", "a")]), G("Two", "g2", [S("B", "b")]), G("Outer", "go", [G("Inner", "gi", [S("C", "c")])]),
                             B("a", 20, 40, 60, 40), B("b", 100, 60, 60, 40), B("c", 250, 60, 60, 40),
                             B("g1", 10, 10, 120, 100), B("g2", 90, 30, 120, 100), B("go", 230, 10, 140, 120), B("gi", 240, 40, 100, 80)], []),
    recipe("node_overlap", [S("A", "a"), S("B", "b"), S("C", "c"), S("Inside", "in"),
                            {"op": "call", "id": "in", "method": "inside", "args": [{"ref": "c"}]},
                            B("a", 20, 20, 80, 50), B("b", 60, 40, 80, 50), B("c", 250, 20, 100, 100), B("in", 270, 40, 40, 30)], []),
    recipe("titles", [G("Titled group", "g", [S("In", "in")]), S("L", "l"), S("R", "r"), S("L2", "l2"), S("R2", "r2"),
                      E("l", "r", label="lbl"), E("l2", "r2", label="other"),
                      B("g", 100, 100, 200, 130), B("in", 130, 160, 60, 40), B("l", 10, 100, 20, 30), B("r", 370, 100, 20, 30),
                      B("l2", 10, 20, 20, 30), B("r2", 370, 20, 20, 30)],
           [R(0, [[30, 112], [370, 112]]), R(1, [[30, 35], [200, 35], [200, 112], [370, 35]])]),
    recipe("overflow", [S("This label is far too long for its box", "a"), S("Fits", "b"), S("", "c"),
                        S("Icon", "d", icon="sensor", kind="icon"), S("DB label that is long", "e", kind="database"),
                        S("Below", "f", labelPosition="bottom"),
                        B("a", 20, 20, 40, 20), B("b", 20, 80, 100, 40), B("c", 150, 80, 10, 10), B("d", 150, 20, 30, 20),
                        B("e", 220, 20, 50, 30), B("f", 220, 100, 30, 20)], []),
    recipe("clipped_and_empty", [S("A", "a"), S("B", "b"), B("a", 20, 20, 60, 40), B("b", 380, 200, 60, 60)], [], width=400, height=240),
    recipe("mostly_empty", [S("A", "a"), B("a", 10, 10, 60, 40)], [], width=400, height=240),
    recipe("no_route", [S("A", "a"), S("B", "b"), E("a", "b", label="x"), B("a", 20, 20, 60, 40), B("b", 300, 20, 60, 40)], []),
    recipe("pinned_and_nested", [S("Box", "box"), S("A", "a"), {"op": "point", "x": 0, "y": 0, "opts": {"id": "pt"}},
                                 E("a", {"ref": "ptref"}) if False else E("a", "pt"),
                                 S("Child", "child"), {"op": "call", "id": "child", "method": "inside", "args": [{"ref": "box"}]},
                                 E("a", "child"),
                                 B("box", 200, 60, 120, 100), B("a", 20, 90, 60, 40), B("pt", 260, 110, 0, 0), B("child", 230, 90, 40, 40)],
           [R(0, [[80, 110], [260, 110]]), R(1, [[80, 110], [230, 110]])]),
    recipe("bezier_and_degenerate", [S("A", "a"), S("B", "b"), S("C", "c"), E("a", "b", routing="curve"), E("a", "c"),
                                     B("a", 20, 20, 60, 40), B("b", 300, 20, 60, 40), B("c", 300, 150, 60, 40)],
           [R(0, [[80, 40], [150, 40], [230, 40], [300, 40]], kind="bezier_chain"), R(1, [[80, 40]])]),
]


def synthetic():
    """Cases for edge_problems / side / shared_run / label_overflows with no Diagram."""
    nodes = {
        "plain": {"a": [0, 0, 100, 50], "b": [300, 0, 100, 50], "others": [[150, 0, 50, 50]]},
        "clear": {"a": [0, 0, 100, 50], "b": [300, 0, 100, 50], "others": [[150, 100, 50, 50]]},
        "nested": {"a": [0, 0, 200, 200], "b": [50, 50, 50, 50], "others": []},
        "point_end": {"a": [0, 0, 100, 50], "b": [300, 25, 0, 0], "others": []},
        "touch": {"a": [0, 0, 100, 50], "b": [300, 0, 100, 50], "others": [[100, 0, 200, 50]]},
    }
    paths = {
        "straight": ("polyline", [[100, 25], [300, 25]]),
        "enters_own": ("polyline", [[50, 25], [300, 25]]),
        "tangent_e": ("polyline", [[100, 0], [100, 80], [300, 80], [300, 50]]),
        "tangent_both": ("polyline", [[100, 10], [100, 70], [300, 70], [300, 10]]),
        "degenerate": ("polyline", [[100, 25]]),
        "bezier": ("bezier_chain", [[100, 25], [150, 25], [250, 25], [300, 25]]),
        "bezier_tangent": ("bezier_chain", [[100, 0], [100, 80], [300, 80], [300, 50]]),
        "to_point": ("polyline", [[100, 25], [300, 25]]),
        "inf": ("polyline", [[100, 25], [300, 25], [300, 25]]),
    }
    cases = []
    for nk, n in nodes.items():
        for pk, (kind, pts) in paths.items():
            for fixed in (False, True):
                cases.append({"name": f"{nk}/{pk}/{'fixed' if fixed else 'auto'}", "a": n["a"], "b": n["b"], "others": n["others"],
                              "kind": kind, "points": pts, "fixed": fixed})
    return cases


def export(ctx) -> dict:
    from diagrams_as_code.agent_api import findings_json
    from diagrams_as_code.audit import (DEFECTS, EPS, Finding, _shared_run, _side, audit_diagram, audit_findings,
                                        edge_problems, label_overflows)
    from diagrams_as_code.connections import Edge
    from diagrams_as_code.elements import Shape
    from diagrams_as_code.geometry import PathKind, Point, Rect, RoutedPath

    def box(v):
        return Rect(*v)

    cases = []
    for c in synthetic():
        a, b = Shape("a", "A"), Shape("b", "B")
        a.bounds, b.bounds = box(c["a"]), box(c["b"])
        e = Edge(a, b, manual_waypoints=[Point(1, 1)] if c["fixed"] else None)
        path = RoutedPath(PathKind(c["kind"]), tuple(Point(*p) for p in c["points"]))
        try:
            res = {"out": list(edge_problems(e, path, [box(o) for o in c["others"]]))}
        except Exception as exc:  # noqa: BLE001
            res = {"error": type(exc).__name__, "message": str(exc)}
        cases.append({**c, **res})

    sides = []
    r = Rect(10, 20, 100, 60)
    for p in [(10, 20), (10, 50), (110, 50), (60, 20), (60, 80), (10.4, 50), (9.5, 50), (10.6, 50), (60, 80.5), (60, 81),
              (9, 19), (10, 19.5), (10, 80.5), (110.5, 20), (50, 50), (110, 80), (110, 81), (0, 0)]:
        sides.append({"p": list(p), "side": _side(Point(*p), r)})

    runs = []
    segs = [((0, 0), (100, 0)), ((50, 0), (150, 0)), ((0, 0.4), (80, 0.4)), ((0, 1), (100, 1)), ((0, 0), (0, 100)),
            ((0, 50), (0, 200)), ((0.5, 10), (0.5, 90)), ((200, 0), (300, 0)), ((100, 0), (200, 0)), ((0, 0), (50, 50)),
            ((10, 0), (10, 100)), ((10.4, 20), (10.4, 40)), ((100, 0), (0, 0)), ((0, 100), (0, 0))]
    for i, s1 in enumerate(segs):
        for s2 in segs:
            runs.append({"s1": s1, "s2": s2, "run": _shared_run(tuple(Point(*p) for p in s1), tuple(Point(*p) for p in s2))})

    findings_cases = []
    for rec in RECIPES:
        d = build(rec)
        found = audit_findings(d)
        findings_cases.append({
            "name": rec["name"],
            "findings": [{"kind": f.kind, "detail": f.detail, "ids": list(f.ids)} for f in found],
            "json": findings_json(found),
            "counts": dict(audit_diagram(d)),
            "str": [str(f) for f in found],
            "overflow": {s.id: label_overflows(s) for s in d.shapes},
        })

    fj = findings_json([Finding("k", "d", ("a", "b")), Finding("k2", "d2")], ["warn one", 2])
    out = {
        "defects": list(DEFECTS), "eps": EPS,
        "recipes": RECIPES, "edge_problems": cases, "sides": sides, "shared_run": runs, "findings": findings_cases,
        "findings_json": fj,
        "finding_str": str(Finding("edge_through_node", "A -> B crosses 'C'")),
    }
    ctx.write_json("units/audit.json", out)
    kinds = {}
    for f in findings_cases:
        for x in f["findings"]:
            kinds[x["kind"]] = kinds.get(x["kind"], 0) + 1
    return {"edge_problems": len(cases), "findings": kinds}
