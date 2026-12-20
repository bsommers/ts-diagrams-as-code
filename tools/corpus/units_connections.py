"""Unit records for connections.py: Edge construction and validation, ports, routing, may_share_a_line."""
from __future__ import annotations

import re
import sys


def _snake(s: str) -> str:
    return re.sub(r"([A-Z])", lambda m: "_" + m.group(1).lower(), s)


def export(ctx) -> dict:
    from diagrams_as_code.connections import Edge, EdgeStyle, Port, Routing, may_share_a_line
    from diagrams_as_code.elements import Junction, Shape
    from diagrams_as_code.geometry import PathKind, Point, RoutedPath

    def enc(v):
        if isinstance(v, bool) or v is None or isinstance(v, (int, str)):
            return v
        if isinstance(v, float):
            return repr(v)
        if isinstance(v, Point):
            return {"Point": [repr(v.x), repr(v.y)]}
        if isinstance(v, (list, tuple)):
            return [enc(x) for x in v]
        raise TypeError(type(v))

    def call(fn):
        try:
            return {"out": enc(fn())}
        except Exception as e:  # noqa: BLE001
            return {"error": type(e).__name__, "message": str(e)}

    def special(v):
        """JSON stand-ins for floats JSON cannot hold: {"f": "nan"}."""
        if isinstance(v, dict) and set(v) == {"f"}:
            return float(v["f"])
        if isinstance(v, list):
            return [special(x) for x in v]
        return v

    shapes = {
        "a": lambda: Shape("a", "A", 100, 40).at(60, 60),
        "b": lambda: Shape("b", "B", 100, 40).at(400, 60),
        "c": lambda: Shape("c", "C", 80, 30).at(200, 200),
    }

    def end(spec, pool):
        if "shape" in spec:
            return pool[spec["shape"]]
        if "anchor" in spec:
            i, side, frac = spec["anchor"]
            return pool[i].anchor(side, frac)
        if "point" in spec:
            return tuple(spec["point"])
        if "pointobj" in spec:
            return Point(*spec["pointobj"])
        return special(spec["raw"])

    def opts_of(opts, pool):
        out = {}
        for k, v in opts.items():
            k = _snake(k)
            v = special(v)
            if k == "manual_waypoints":
                v = [Point(*p) for p in v]
            elif k == "via":
                v = [Point(*p["pointobj"]) if isinstance(p, dict) else (tuple(p) if isinstance(p, list) else p) for p in v]
            out[k] = v
        return out

    def describe(e):
        d = {
            "source": [e.source.id, type(e.source).__name__, enc([e.source.bounds.x, e.source.bounds.y])],
            "target": [e.target.id, type(e.target).__name__, enc([e.target.bounds.x, e.target.bounds.y])],
            "label": e.label, "color": e.color, "style": e.style,
            "source_port": e.source_port.value if e.source_port else None,
            "target_port": e.target_port.value if e.target_port else None,
            "source_anchor": enc(e.source_anchor), "target_anchor": enc(e.target_anchor),
            "width": enc(e.width), "head": e.head, "tail": e.tail, "arrow_size": enc(e.arrow_size),
            "via": enc(e.via), "trunk": enc(e.trunk), "ellipsis": e.ellipsis, "z": enc(e.z),
            "routing": e.routing.value, "corner_radius": enc(e.corner_radius), "arc_radius": enc(e.arc_radius),
            "clearance": enc(e.clearance), "arrow_head": e.arrow_head, "arrow_tail": e.arrow_tail,
            "metadata": [[k, enc(v)] for k, v in e.metadata.items()],
            "manual_waypoints": enc(e.manual_waypoints), "waypoints": enc(e.waypoints),
            "custom_arrows": e.custom_arrows, "fixed_route": e.fixed_route,
        }
        return d

    edges = []

    def edge_case(name, source, target, opts=None, after=None):
        pool = {k: f() for k, f in shapes.items()}
        spec = {"source": source, "target": target, "opts": opts or {}}
        try:
            e = Edge(end(source, pool), end(target, pool), **opts_of(opts or {}, pool))
        except Exception as ex:  # noqa: BLE001
            edges.append({"name": name, "spec": spec, "error": type(ex).__name__, "message": str(ex)})
            return
        rec = {"name": name, "spec": spec, "state": describe(e)}
        if after:
            rec["after"] = after(e)
        edges.append(rec)

    A, B, C = {"shape": "a"}, {"shape": "b"}, {"shape": "c"}
    edge_case("default", A, B)
    for i, o in enumerate([
        {"label": "go", "color": "#FF0000", "style": "dashed"},
        {"width": 3}, {"width": 2.5}, {"width": "2mm"}, {"width": "3px"},
        {"head": "stealth"}, {"head": "none", "tail": "bar"}, {"head": "open", "arrowTail": True, "tail": "diamond"},
        {"arrowHead": False}, {"twoWay": True}, {"twoWay": True, "tail": "circle"}, {"arrowSize": 1.5}, {"arrowSize": 1},
        {"ellipsis": True}, {"z": 1}, {"z": 2.5},
        {"routing": "direct"}, {"routing": "ORTHOGONAL"}, {"routing": "Curve"}, {"routing": "spline"},
        {"cornerRadius": 8}, {"cornerRadius": 4.5}, {"arcRadius": 6}, {"cornerRadius": 3, "arcRadius": 9}, {"cornerRadius": 0},
        {"clearance": 0}, {"clearance": 30}, {"clearance": 2.5},
        {"trunk": 40}, {"trunk": -25.5}, {"trunk": "1cm"}, {"trunk": 0},
        {"sourcePort": "north", "targetPort": "SOUTH"}, {"sourcePort": "east", "targetPort": "west"},
        {"metadata": {"k": 1, "j": "x", "f": 1.5}}, {"metadata": {}},
        {"manualWaypoints": [[100.5, 100.25], [200.5, 100.75]]}, {"manualWaypoints": []},
        {"via": [[150, 20], [250, 90]], "routing": "spline"}, {"via": [{"pointobj": [10.5, 20.25]}, ["5mm", "1cm"]]}, {"via": []},
        {"label": "", "color": None, "style": "dotted"},
    ]):
        edge_case(f"opts_{i}", A, B, o)
    for i, o in enumerate([
        {"head": "fancy"}, {"tail": "x"}, {"head": ""}, {"width": 0}, {"width": -1}, {"width": -2.5}, {"width": {"f": "nan"}},
        {"width": {"f": "inf"}}, {"width": "abc"}, {"width": "nan"}, {"width": "0"},
        {"arrowSize": 0}, {"arrowSize": -1}, {"arrowSize": {"f": "nan"}}, {"arrowSize": {"f": "inf"}}, {"arrowSize": -0.5},
        {"cornerRadius": -1}, {"cornerRadius": {"f": "nan"}}, {"cornerRadius": {"f": "inf"}}, {"cornerRadius": "3"},
        {"cornerRadius": True}, {"arcRadius": -4}, {"arcRadius": "x"},
        {"clearance": -1}, {"clearance": {"f": "inf"}}, {"clearance": "5"}, {"clearance": False},
        {"routing": "zigzag"}, {"routing": 3}, {"sourcePort": "up"}, {"targetPort": "NORTHEAST"}, {"sourcePort": 7},
        {"via": ["x"]}, {"via": [[1, 2, 3]]}, {"via": [5]}, {"via": [[1]]},
        {"colour": "red"}, {"bogus": 1}, {"label": "x", "stlye": "dashed"},
        {"trunk": "abc"}, {"z": "q"},
    ]):
        edge_case(f"bad_{i}", A, B, o)
    # endpoints
    edge_case("anchor_right", {"anchor": ["a", "right", 0.25]}, B)
    edge_case("anchor_left_target", A, {"anchor": ["b", "left", 0.75]})
    edge_case("anchor_both", {"anchor": ["a", "bottom", 1.0]}, {"anchor": ["b", "top", 0.0]})
    edge_case("anchor_overrides_port", {"anchor": ["a", "east", 0.5]}, {"anchor": ["b", "w", 0.5]},
              {"sourcePort": "north", "targetPort": "south"})
    edge_case("anchor_compass", {"anchor": ["a", "n", 0.1]}, {"anchor": ["c", "s", 0.9]})
    edge_case("point_source", {"point": [10, 20]}, B)
    edge_case("point_target", A, {"point": [700.5, 300]})
    edge_case("point_units", {"point": ["1cm", "5mm"]}, {"point": [3, "2pt"]})
    edge_case("point_obj", {"pointobj": [1.5, 2.5]}, {"pointobj": [3, 4]})
    for i, junk in enumerate(["a", 5, [1, 2, 3], None, {"f": "nan"}, True, [1, [2]], ["a", "b"]]):
        edge_case(f"junk_source_{i}", {"raw": junk}, B)
        edge_case(f"junk_target_{i}", A, {"raw": junk})
    edge_case("anchor_bad_fraction", {"anchor": ["a", "right", 1.5]}, B)
    edge_case("anchor_bad_side", {"anchor": ["a", "middle", 0.5]}, B)

    # ---- mutation of a built edge: setters and resolved state ----
    def mutate(e):
        log = []

        def step(name, fn):
            log.append({"step": name, "result": call(fn)})

        for val in ("direct", "curve", "SPLINE", "bogus", None, 4):
            def setr(val=val):
                e.routing = val
                return e.routing.value
            step(f"routing={val!r}", setr)
        e.routing = None
        e._resolved_style = EdgeStyle(Routing.CURVE, 5.0, 20.0)
        step("style_routing", lambda: e.routing.value)
        e._resolved_style = None
        e._resolved_path = RoutedPath(PathKind.BEZIER_CHAIN, (Point(0.0, 0.0), Point(1.0, 1.5), Point(2.0, 2.0), Point(3.0, 3.0)), 7.0)
        step("path_routing", lambda: e.routing.value)
        step("path_corner", lambda: e.corner_radius)
        step("path_waypoints", lambda: e.waypoints)
        e.corner_radius = 2.0
        step("own_corner", lambda: e.corner_radius)
        e.corner_radius = None
        e._resolved_path = RoutedPath(PathKind.POLYLINE, (Point(0.0, 0.0), Point(5.0, 0.0)), 0.0)
        step("polyline_routing", lambda: e.routing.value)
        for val in (-3, 4, "x", True, {"nan": 1}, None):
            def setc(val=val):
                e.corner_radius = special(val) if not isinstance(val, dict) else float("nan")
                return e.corner_radius
            step(f"corner_radius={val!r}", setc)
        def setarc():
            e.arc_radius = 11
            return [e.arc_radius, e.corner_radius]
        step("arc_radius", setarc)
        for val in (-3, 4, "x", None, 0):
            def setcl(val=val):
                e.clearance = val
                return e.clearance
            step(f"clearance={val!r}", setcl)
        def setw():
            e.waypoints = [Point(1.0, 2.0), Point(3.0, 4.0)]
            return [e.waypoints, e._resolved_path is None]
        step("waypoints", setw)
        def clearw():
            e.waypoints = None
            return e.waypoints
        step("clear_waypoints", clearw)
        return log

    edge_case("mutate", A, B, {}, after=mutate)
    edge_case("mutate_with_options", A, B, {"routing": "direct", "cornerRadius": 9, "clearance": 12, "manualWaypoints": [[1.5, 2.5]]}, after=mutate)

    # ---- enums ----
    out_enums = {
        "port": {p.name: p.value for p in Port},
        "routing": {r.name: r.value for r in Routing},
        "port_anchor": {p.value: p.to_anchor().value for p in Port},
    }

    # ---- may_share_a_line ----
    s = {k: f() for k, f in shapes.items()}
    t = {"d": Shape("d", "D"), "e": Shape("e", "E")}
    s.update(t)
    combos = []
    names = list(s)
    import itertools
    edge_sets = [
        [("a", "b"), ("a", "c")],
        [("a", "c"), ("b", "c")],
        [("a", "c"), ("b", "d")],
        [("a", "c"), ("a", "d"), ("b", "c"), ("b", "d")],
        [("a", "c"), ("a", "d"), ("b", "c")],
        [("a", "b"), ("b", "a")],
        [("a", "b"), ("c", "d"), ("a", "d"), ("c", "b")],
    ]
    for ei, pairs in enumerate(edge_sets):
        es = [Edge(s[x], s[y]) for x, y in pairs]
        links = {(id(e.source), id(e.target)) for e in es}
        res = [[i, j, may_share_a_line(es[i], es[j], links)] for i in range(len(es)) for j in range(len(es))]
        combos.append({"edges": pairs, "result": res})

    out = {"python": sys.version.split()[0], "edges": edges, "enums": out_enums, "share": combos}
    ctx.write_json("units/connections.json", out)
    return {"edges": len(edges), "share": len(combos)}
