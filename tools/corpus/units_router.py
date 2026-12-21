"""Unit records for router.py: routing scenes (shapes, groups, edges) and every router call on them.

A scene is plain JSON (floats as ``repr`` strings). It is built here to run the Python router and
again in the TS tests to run the port; each scene carries ``ops``, the router calls made on it,
and each op records its exact output (``out``) or the exception (``error``).

Scene fields: ``elements`` (id, kind shape|group, bounds, parent index, obstacle flag), ``edges``
(source and target index, ``opts`` with the Edge keywords in snake_case), ``canvas``, ``ops``.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path


def enc(v):
    """Floats become repr strings; tuples become lists."""
    if isinstance(v, bool) or v is None or isinstance(v, (int, str)):
        return v
    if isinstance(v, float):
        return repr(v)
    if isinstance(v, (list, tuple)):
        return [enc(x) for x in v]
    if isinstance(v, dict):
        return {k: enc(x) for k, x in v.items()}
    raise TypeError(type(v))


def export(ctx) -> dict:
    from diagrams_as_code.connections import Edge, EdgeStyle, Port, Routing
    from diagrams_as_code.elements import Shape
    from diagrams_as_code.geometry import Point, Rect
    from diagrams_as_code.groups import Group
    from diagrams_as_code.router import (
        CurveRouter, EdgeRouter, OrthogonalRouter, RoutingScene, path_collides, port_facing,
        port_point, route_all, segment_intersects_rect, smooth_chain,
    )

    F = float

    # ------------------------------------------------------------------ building
    def build(sc):
        els = []
        for e in sc["elements"]:
            x, y, w, h = (F(v) for v in e["bounds"])
            el = Group(e["id"], e["id"]) if e["kind"] == "group" else Shape(e["id"], e["id"], w, h)
            el.bounds = Rect(x, y, w, h)
            el.width, el.height = w, h
            if e.get("obstacle") is False:
                el.obstacle = False
            els.append(el)
        for i, e in enumerate(sc["elements"]):
            if e["parent"] is not None:
                els[e["parent"]].add(els[i])
        edges = []
        for ed in sc["edges"]:
            o = ed["opts"]
            kw = {}
            for k, v in o.items():
                if k in ("corner_radius", "clearance", "trunk"):
                    v = F(v)
                elif k in ("via", "manual_waypoints"):
                    v = [Point(F(p[0]), F(p[1])) for p in v]
                kw[k] = v
            edges.append(Edge(els[ed["s"]], els[ed["t"]], **kw))
        return els, edges

    def rect_of(r):
        return Rect(*(F(v) for v in r))

    def pt(p):
        return Point(F(p[0]), F(p[1]))

    def style_of(s):
        if s is None:
            return None
        return EdgeStyle(routing=Routing(s["routing"]), corner_radius=F(s["corner_radius"]), clearance=F(s["clearance"]))

    def obstacles_of(items, els):
        if items is None:
            return None
        return [els[i["el"]] if "el" in i else rect_of(i["rect"]) for i in items]

    # ------------------------------------------------------------------ recording
    def out_path(p):
        return {"kind": p.kind.value, "points": [[repr(q.x), repr(q.y)] for q in p.points],
                "corner_radius": repr(p.corner_radius)}

    def out_rect(r):
        return [repr(r.x), repr(r.y), repr(r.width), repr(r.height)]

    routers = {"edge": EdgeRouter(), "orthogonal": OrthogonalRouter(), "curve": CurveRouter()}

    def run_ops(sc):
        els, edges = build(sc)
        canvas = rect_of(sc["canvas"]) if sc.get("canvas") else None

        def make_scene(offsets):
            scene = RoutingScene.build(els, canvas=canvas)
            if offsets:
                scene = scene.with_anchor_offsets({edges[int(k)]: (F(a), F(b)) for k, (a, b) in offsets.items()})
            return scene

        for op in sc["ops"]:
            try:
                kind = op["op"]
                if kind == "route":
                    edge = edges[op["edge"]]
                    scene = make_scene(op.get("offsets")) if op.get("scene") else None
                    vals = {"scene": scene, "style": style_of(op.get("style")),
                            "obstacles": obstacles_of(op.get("obstacles"), els),
                            "clearance": None if op.get("clearance") is None else F(op["clearance"])}
                    if op.get("bool_clearance"):
                        vals["clearance"] = True
                    pos = op.get("pos", ["scene", "style"])
                    slots = [None, None]
                    for i, name in enumerate(pos):
                        slots[i] = vals[name]
                    kwargs = {n: vals[n] for n in ("obstacles", "clearance") if n not in pos}
                    path = routers[op["router"]].route(edge, slots[0], slots[1], **kwargs)
                    op["out"] = out_path(path)
                    if scene is not None:
                        op["collides"] = path_collides(edge, path, scene)
                elif kind == "resolve_ports":
                    edge = edges[op["edge"]]
                    scene = make_scene(None)
                    obs = scene.obstacles_for(edge, clearance=0.0) if op.get("obstacles") == "scene" else obstacles_of(op.get("obstacles"), els)
                    r = routers[op["router"]]
                    if op["router"] == "edge":
                        ports = r.resolve_ports(edge, obstacles=obs, style=style_of(op.get("style")))
                    else:
                        ports = r.resolve_ports(edge, obstacles=obs)
                    op["out"] = [p.value for p in ports]
                elif kind == "obstacles_for":
                    scene = make_scene(None)
                    op["out"] = [out_rect(r) for r in scene.obstacles_for(edges[op["edge"]], clearance=F(op["clearance"]))]
                elif kind == "scene_rects":
                    scene = make_scene(None)
                    op["out"] = {"rects": [[els[i].id, out_rect(r)] for i, r in
                                           ((els.index(e), r) for e, r in scene.rects.items())],
                                 "ancestors": [[e.id, sorted(a.id for a in anc)] for e, anc in scene.ancestors.items()],
                                 "canvas": out_rect(scene.canvas)}
                elif kind == "route_all":
                    routes = route_all([edges[i] for i in op["edges"]], [els[i] for i in op["elements"]],
                                       [els[i] for i in op["groups"]], canvas)
                    op["out"] = [out_path(routes[edges[i]]) for i in op["edges"]]
                elif kind == "seg_rect":
                    op["out"] = segment_intersects_rect(pt(op["p1"]), pt(op["p2"]), rect_of(op["rect"]))
                elif kind == "port_point":
                    p = port_point(rect_of(op["bounds"]), Port(op["port"]), F(op["offset"]))
                    op["out"] = [repr(p.x), repr(p.y)]
                elif kind == "port_facing":
                    op["out"] = port_facing(rect_of(op["bounds"]), pt(op["toward"])).value
                elif kind == "smooth_chain":
                    op["out"] = [[repr(p.x), repr(p.y)] for p in smooth_chain([pt(p) for p in op["points"]])]
                else:
                    raise ValueError(kind)
            except Exception as ex:  # noqa: BLE001
                op.pop("out", None)
                op["error"] = type(ex).__name__
                op["message"] = str(ex)
        return sc

    # ------------------------------------------------------------------ scene helpers
    def el(i, x, y, w, h, kind="shape", parent=None, obstacle=None):
        d = {"id": f"e{i}", "kind": kind, "bounds": [x, y, w, h], "parent": parent}
        if obstacle is not None:
            d["obstacle"] = obstacle
        return d

    def S(i, x, y, w, h, **kw):
        return el(i, F(x), F(y), F(w), F(h), **kw)

    def style_dict(routing="orthogonal", cr=0.0, cl=15.0):
        return {"routing": routing, "corner_radius": cr, "clearance": cl}

    def std_ops(k, scene=True, style=None, curve=True, extra_clear=None):
        """The standard router calls on edge ``k``."""
        ops = []
        for r in ("edge", "orthogonal") + (("curve",) if curve else ()):
            ops.append({"op": "route", "router": r, "edge": k, "scene": False})
            if scene:
                ops.append({"op": "route", "router": r, "edge": k, "scene": True})
                if style is not None:
                    ops.append({"op": "route", "router": r, "edge": k, "scene": True, "style": style})
        ops.append({"op": "resolve_ports", "router": "edge", "edge": k, "obstacles": "scene"})
        ops.append({"op": "resolve_ports", "router": "orthogonal", "edge": k})
        ops.append({"op": "resolve_ports", "router": "curve", "edge": k})
        return ops

    scenes = []

    def add(name, elements, edges, ops, canvas=None):
        for e in elements:  # an element with children is a Group
            if e["parent"] is not None:
                elements[e["parent"]]["kind"] = "group"
        scenes.append({"name": name, "elements": elements, "edges": edges, "canvas": canvas, "ops": ops})

    def E(s, t, **opts):
        return {"s": s, "t": t, "opts": opts}

    # ------------------------------------------------------------------ hand scenes (the Python tests)
    # test_routing: port resolution and Manhattan waypoints
    pairs = [
        ("h_right", (0, 0), (300, 0)), ("h_left", (200, 0), (0, 0)), ("v_down", (0, 0), (0, 200)),
        ("v_up", (0, 200), (0, 0)), ("diag_dx", (0, 0), (300, 100)), ("diag_dy", (0, 0), (100, 300)),
        ("diag_tie", (0, 0), (200, 200)), ("h_pair", (0, 0), (200, 100)), ("v_pair", (0, 0), (100, 200)),
        ("aligned_h", (0, 0), (300, 0)), ("aligned_v", (0, 0), (0, 300)), ("close_h", (0, 0), (102, 0)),
        ("touching", (0, 0), (100, 0)), ("overlap", (0, 0), (60, 20)), ("nested", (0, 0), (10, 10)),
    ]
    for name, a, b in pairs:
        elements = [S(0, a[0], a[1], 100, 50), S(1, b[0], b[1], 100, 50)]
        edges = [E(0, 1)]
        ops = std_ops(0, style=style_dict("orthogonal", 8.0, 15.0))
        for rt in ("direct", "curve", "spline"):
            edges.append(E(0, 1, routing=rt))
            ops += std_ops(len(edges) - 1)
        add(f"pair_{name}", elements, edges, ops)

    elements = [S(0, 0, 0, 100, 50), S(1, 300, 0, 100, 50), S(2, 200, 100, 100, 50)]
    for sp in (None, "north", "east", "south", "west"):
        for tp in (None, "north", "east", "south", "west"):
            pass
    ports = [None, "north", "east", "south", "west"]
    edges = []
    ops = []
    for sp in ports:
        for tp in ports:
            o = {}
            if sp:
                o["source_port"] = sp
            if tp:
                o["target_port"] = tp
            edges.append(E(0, 2, **o))
    for k in range(len(edges)):
        ops += std_ops(k, curve=True)
    add("explicit_ports_25", elements, edges, ops)

    # perpendicular ports
    elements = [S(0, 0, 0, 100, 50), S(1, 200, 100, 100, 50)]
    edges = [E(0, 1, source_port="east", target_port="north"), E(0, 1, source_port="south", target_port="west")]
    add("perpendicular", elements, edges, std_ops(0) + std_ops(1))

    # groups: g1 containing s1, routing to s2
    elements = [S(0, 0, -15, 140, 125, kind="group"), S(1, 20, 40, 100, 50, parent=0), S(2, 400, 0, 100, 50)]
    elements[0]["bounds"] = [F(0), F(-15), F(140), F(125)]
    edges = [E(0, 2, label="OPC"), E(1, 2), E(2, 0), E(1, 0), E(0, 1)]
    ops = []
    for k in range(len(edges)):
        ops += std_ops(k, style=style_dict("orthogonal", 6.0, 12.0))
    ops += [{"op": "scene_rects"}, {"op": "obstacles_for", "edge": 0, "clearance": F(0)},
            {"op": "obstacles_for", "edge": 1, "clearance": F(5)}]
    add("groups_basic", elements, edges, ops)

    # obstacle avoidance
    def obstacle_scene(name, s_pos, t_pos, obs_list, sp, tp, sw=100, sh=50, clearance=15.0):
        elements = [S(0, s_pos[0], s_pos[1], sw, sh), S(1, t_pos[0], t_pos[1], sw, sh)]
        for j, (x, y, w, h) in enumerate(obs_list):
            elements.append(S(2 + j, x, y, w, h))
        edges = [E(0, 1, source_port=sp, target_port=tp), E(0, 1, source_port=sp, target_port=tp, routing="curve")]
        items = [{"el": 2 + j} for j in range(len(obs_list))]
        ops = []
        for k in (0, 1):
            for r in ("orthogonal", "edge", "curve"):
                ops.append({"op": "route", "router": r, "edge": k, "scene": False})
                ops.append({"op": "route", "router": r, "edge": k, "scene": False, "obstacles": items, "clearance": F(clearance)})
                ops.append({"op": "route", "router": r, "edge": k, "scene": False, "obstacles": [], "clearance": F(clearance)})
                ops.append({"op": "route", "router": r, "edge": k, "scene": True})
                ops.append({"op": "route", "router": r, "edge": k, "scene": True, "style": style_dict("orthogonal", 10.0, clearance)})
                ops.append({"op": "route", "router": r, "edge": k, "scene": True, "style": style_dict("curve", 0.0, clearance)})
        add(name, elements, edges, ops)

    obstacle_scene("obstacle_h", (0, 100), (400, 100), [(200, 75, 100, 100)], "east", "west")
    obstacle_scene("obstacle_v", (100, 0), (100, 400), [(100, 150, 100, 100)], "south", "north")
    obstacle_scene("obstacle_multi", (0, 100), (500, 100), [(150, 85, 80, 80), (300, 85, 80, 80)], "east", "west", 80, 50, 10.0)
    obstacle_scene("obstacle_wall", (0, 100), (400, 100), [(190, -300, 20, 900)], "east", "west")
    obstacle_scene("obstacle_box_in", (0, 100), (400, 100), [(150, 50, 200, 200), (180, 80, 140, 140)], "east", "west")
    obstacle_scene("obstacle_on_endpoint", (0, 100), (400, 100), [(90, 90, 40, 70)], "east", "west")
    obstacle_scene("obstacle_tight", (0, 100), (130, 100), [(105, 90, 20, 70)], "east", "west", 100, 50, 10.0)

    # curve router: port tangents (16 port pairs), handle scaling
    ports4 = ["east", "west", "north", "south"]
    elements = [S(0, 50, 50, 100, 60), S(1, 400, 350, 100, 60)]
    edges = [E(0, 1, source_port=sp, target_port=tp, routing="curve") for sp in ports4 for tp in ports4]
    ops = []
    for k in range(len(edges)):
        ops += [{"op": "route", "router": "curve", "edge": k, "scene": False},
                {"op": "route", "router": "edge", "edge": k, "scene": True}]
    add("curve_port_pairs", elements, edges, ops)

    elements = [S(0, 0, 0, 100, 50), S(1, 300, 0, 100, 50), S(2, 110, 200, 100, 50), S(3, 200, 200, 100, 50),
                S(4, 200, 100, 100, 50), S(5, 0, 0, 100, 50), S(6, 200, 0, 100, 50), S(7, 0, 0, 100, 50),
                S(8, 102, 0, 100, 50)]
    edges = [E(0, 1, source_port="east", target_port="west", routing="curve"),
             E(0, 2, source_port="east", target_port="west", routing="curve"),
             E(0, 3, source_port="east", target_port="south", routing="curve"),
             E(0, 3, source_port="north", target_port="north", routing="curve"),
             E(0, 4, source_port="east", target_port="east", routing="curve"),
             E(6, 5, source_port="east", target_port="west", routing="curve"),
             E(7, 8, source_port="east", target_port="west", routing="curve")]
    ops = []
    for k in range(len(edges)):
        ops += [{"op": "route", "router": "curve", "edge": k, "scene": False}]
    add("curve_handles", elements, edges, ops)

    # reverse flow, automatic and explicit
    elements = [S(0, 0, 100, 100, 50), S(1, 300, 100, 100, 50), S(2, 400, 100, 100, 50), S(3, 100, 100, 100, 50),
                S(4, 400, 20, 100, 50), S(5, 100, 20, 100, 50), S(6, 100, 0, 100, 50), S(7, 100, 300, 100, 50),
                S(8, 100, 100, 100, 50)]
    obs_n = {"rect": [F(200), F(80), F(100), F(15)]}
    obs_e = {"rect": [F(205), F(150), F(40), F(100)]}
    edges = [E(0, 1), E(2, 3), E(4, 5), E(6, 7), E(7, 8)]
    ops = [{"op": "resolve_ports", "router": "curve", "edge": k} for k in range(5)]
    ops += [{"op": "resolve_ports", "router": "curve", "edge": 1, "obstacles": [obs_n]},
            {"op": "resolve_ports", "router": "curve", "edge": 4, "obstacles": [obs_e]},
            {"op": "resolve_ports", "router": "edge", "edge": 1, "obstacles": [obs_n], "style": style_dict("curve")},
            {"op": "resolve_ports", "router": "edge", "edge": 1, "obstacles": [obs_n], "style": style_dict("orthogonal")}]
    add("curve_reverse_auto", elements, edges, ops)

    elements = [S(0, 400, 100, 100, 50), S(1, 100, 100, 100, 50), S(2, 100, 100, 100, 50)]
    edges = [E(0, 1, source_port="east", target_port="west", routing="curve"),
             E(2, 2, source_port="east", target_port="west", routing="curve"),
             E(0, 1, source_port="east", target_port="east", routing="curve"),
             E(0, 1, source_port="west", target_port="west", routing="curve"),
             E(0, 1, source_port="west", target_port="east", routing="curve"),
             E(1, 0, source_port="east", target_port="west", routing="curve")]
    both = [{"el": 0}, {"el": 1}]
    roof = {"rect": [F(200), F(40), F(100), F(30)]}
    ops = []
    for k in range(len(edges)):
        ops += [{"op": "route", "router": "curve", "edge": k, "scene": False, "obstacles": both},
                {"op": "route", "router": "curve", "edge": k, "scene": False, "obstacles": both + [roof]},
                {"op": "route", "router": "curve", "edge": k, "scene": True},
                {"op": "route", "router": "edge", "edge": k, "scene": True, "style": style_dict("curve", 0.0, 20.0)},
                {"op": "route", "router": "curve", "edge": k, "scene": False}]
    add("curve_reverse_explicit", elements, edges, ops)

    # deflection: compact, wide, corner clearance, secondary obstacle bypass
    def deflect(name, mids, extra=()):
        elements = [S(0, 100, 100, 100, 50), S(1, 500, 100, 100, 50)]
        items = [{"el": 0}, {"el": 1}]
        for j, (x, y, w, h) in enumerate(mids):
            elements.append(S(2 + j, x, y, w, h))
            items.append({"el": 2 + j})
        for r in extra:
            items.append({"rect": [F(v) for v in r]})
        edges = [E(0, 1, routing="curve"), E(1, 0, routing="curve"), E(0, 1, routing="curve", clearance=F(30)),
                 E(0, 1, routing="curve", source_port="north", target_port="north"), E(0, 1, routing="orthogonal", corner_radius=F(12))]
        ops = []
        for k in range(len(edges)):
            ops += [{"op": "route", "router": "curve", "edge": k, "scene": False, "obstacles": items},
                    {"op": "route", "router": "curve", "edge": k, "scene": False, "obstacles": items, "clearance": F(8)},
                    {"op": "route", "router": "edge", "edge": k, "scene": False, "obstacles": items},
                    {"op": "route", "router": "edge", "edge": k, "scene": True}]
        add(name, elements, edges, ops)

    deflect("deflect_compact", [(300, 100, 20, 50)])
    deflect("deflect_wide", [(250, 100, 100, 50)])
    deflect("deflect_corner", [(240, 95, 120, 60)])
    deflect("deflect_secondary", [(250, 100, 100, 50)], extra=[(250, 40, 100, 45)])
    deflect("deflect_secondary2", [(250, 100, 100, 50)], extra=[(250, 40, 100, 45), (250, 155, 100, 40)])
    deflect("deflect_stack", [(250, 100, 100, 50), (250, 50, 100, 45), (250, 160, 100, 45), (250, -20, 100, 60), (250, 220, 100, 60)])

    # vertical deflection
    elements = [S(0, 100, 0, 100, 50), S(1, 100, 500, 100, 50), S(2, 100, 250, 100, 20), S(3, 90, 300, 20, 60),
                S(4, 100, 150, 100, 50)]
    edges = [E(0, 1, routing="curve"), E(1, 0, routing="curve"), E(0, 1, routing="curve", source_port="south", target_port="north")]
    ops = []
    for k in range(3):
        ops += [{"op": "route", "router": "curve", "edge": k, "scene": True},
                {"op": "route", "router": "curve", "edge": k, "scene": False, "obstacles": [{"el": i} for i in range(5)]},
                {"op": "route", "router": "edge", "edge": k, "scene": True, "style": style_dict("curve", 0.0, 40.0)}]
    add("deflect_vertical", elements, edges, ops)

    # scene ancestors and endpoint exclusion
    elements = [S(0, 0, 0, 300, 200, kind="group"), S(1, 20, 20, 100, 50, parent=0), S(2, 150, 100, 100, 50, parent=0),
                S(3, 400, 0, 200, 200, kind="group"), S(4, 450, 50, 100, 50, parent=3),
                S(5, 700, 50, 100, 50), S(6, 40, 250, 100, 50, obstacle=False), S(7, 25, 25, 20, 20, parent=0)]
    edges = [E(1, 2), E(1, 4), E(2, 5), E(0, 3), E(4, 5), E(1, 7), E(0, 1), E(1, 0), E(5, 1, routing="curve"),
             E(1, 5, routing="curve"), E(6, 5)]
    ops = [{"op": "scene_rects"}]
    for k in range(len(edges)):
        ops += std_ops(k, style=style_dict("orthogonal", 10.0, 15.0))
        ops.append({"op": "obstacles_for", "edge": k, "clearance": F(0)})
        ops.append({"op": "obstacles_for", "edge": k, "clearance": F(7.5)})
    add("scene_ancestors", elements, edges, ops, canvas=[F(0), F(0), F(900), F(400)])

    # fillet clamping near an obstacle (corner radius)
    elements = [S(0, 0, 0, 100, 50), S(1, 300, 200, 100, 50), S(2, 180, 90, 40, 60), S(3, 90, 60, 20, 20)]
    edges = [E(0, 1, corner_radius=F(r)) for r in (0, 1, 2, 8, 14, 30, 60)]
    edges += [E(0, 1, corner_radius=F(r), source_port="south", target_port="west") for r in (8, 20)]
    ops = []
    for k in range(len(edges)):
        ops += [{"op": "route", "router": "orthogonal", "edge": k, "scene": True,
                 "style": style_dict("orthogonal", F(r), 15.0)} for r in (4, 10, 24)]
        ops += [{"op": "route", "router": "edge", "edge": k, "scene": True}]
    add("fillet_clamp", elements, edges, ops)

    # route_all, argument shapes
    elements = [S(0, 0, 0, 100, 50), S(1, 250, 100, 100, 50), S(2, 120, 20, 40, 150), S(3, 0, 0, 400, 250, kind="group")]
    elements[3]["bounds"] = [F(-20), F(-20), F(450), F(300)]
    elements[0]["parent"] = 3
    elements[1]["parent"] = 3
    edges = [E(0, 1), E(0, 1, routing="curve"), E(0, 1, routing="direct"), E(1, 0, corner_radius=F(9)),
             E(0, 1, manual_waypoints=[[F(1), F(2)], [F(3), F(4)]], corner_radius=F(5)), E(0, 0),
             E(0, 1, via=[[F(50), F(200)], [F(300), F(220)]], routing="spline"), E(0, 1, via=[[F(50), F(200)]]),
             E(0, 1, trunk=F(30)), E(0, 1, trunk=F(-30)), E(1, 0, trunk=F(25), source_port="north")]
    ops = [{"op": "route_all", "edges": list(range(len(edges))), "elements": [0, 1, 2], "groups": [3]},
           {"op": "route_all", "edges": [0, 1], "elements": [0, 1], "groups": []}]
    for k in range(len(edges)):
        ops += std_ops(k, style=style_dict("orthogonal", 6.0, 10.0))
    add("route_all_and_args", elements, edges, ops)

    # argument handling: orders, positional clearance, bool, duplicates
    elements = [S(0, 0, 0, 100, 50), S(1, 300, 100, 100, 50), S(2, 150, 20, 50, 130)]
    edges = [E(0, 1), E(0, 1, routing="curve")]
    st = style_dict("orthogonal", 5.0, 9.0)
    ops = []
    for r in ("orthogonal", "curve", "edge"):
        for k in (0, 1):
            ops += [{"op": "route", "router": r, "edge": k, "scene": True, "style": st, "pos": ["scene", "style"]},
                    {"op": "route", "router": r, "edge": k, "scene": True, "style": st, "pos": ["style", "scene"]},
                    {"op": "route", "router": r, "edge": k, "scene": True, "clearance": F(25), "pos": ["scene", "clearance"]},
                    {"op": "route", "router": r, "edge": k, "scene": True, "clearance": F(25)},
                    {"op": "route", "router": r, "edge": k, "scene": False, "obstacles": [{"el": 2}], "pos": ["obstacles"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "obstacles": [{"el": 2}], "clearance": F(12), "pos": ["obstacles", "clearance"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "style": st, "obstacles": [{"el": 2}], "pos": ["style", "obstacles"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "clearance": F(5), "bool_clearance": True, "pos": ["clearance"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "clearance": F(5), "pos": ["clearance", "clearance"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "obstacles": [{"el": 2}], "pos": ["obstacles", "obstacles"]},
                    {"op": "route", "router": r, "edge": k, "scene": True, "obstacles": [{"el": 2}], "pos": ["scene", "scene"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "style": st, "pos": ["style", "style"]},
                    {"op": "route", "router": r, "edge": k, "scene": False, "clearance": F(3), "obstacles": [{"el": 2}], "pos": ["obstacles", "clearance"]}]
    add("route_args", elements, edges, ops)

    # standalone helpers
    ops = []
    rect = [F(10), F(10), F(40), F(30)]
    segs = [((0, 0), (100, 0)), ((0, 20), (100, 20)), ((0, 10), (100, 10)), ((0, 40), (100, 40)), ((30, 0), (30, 60)),
            ((10, 0), (10, 60)), ((50, 0), (50, 60)), ((0, 0), (60, 40)), ((0, 0), (20, 20)), ((0, 40), (60, 0)),
            ((60, 10), (0, 10)), ((60, 50), (30, 20)), ((0, 0), (5, 5)), ((100, 100), (50, 50)), ((20, 20), (20, 20)),
            ((0, 50), (60, 0)), ((20, -10), (30, 70)), ((50, 10), (60, 20)), ((0, 30), (10, 40)), ((0, 0), (10, 10)),
            ((10, 0), (60, 40)), ((0, 10), (50, 50))]
    for a, b in segs:
        for s, e in ((a, b), (b, a)):
            ops.append({"op": "seg_rect", "p1": [F(s[0]), F(s[1])], "p2": [F(e[0]), F(e[1])], "rect": rect})
    for port in ports4:
        for off in (0.0, -0.0, 5.0, -5.0, 100.0, -100.0, 1.5, 0.1):
            ops.append({"op": "port_point", "bounds": [F(10), F(20), F(60), F(40)], "port": port, "offset": F(off)})
            ops.append({"op": "port_point", "bounds": [F(0.1), F(0.7), F(5), F(3)], "port": port, "offset": F(off)})
    for tx, ty in ((100, 0), (-100, 0), (0, 100), (0, -100), (50, 50), (-50, 50), (30, 25), (30.5, 25.5), (10, 20)):
        ops.append({"op": "port_facing", "bounds": [F(0), F(0), F(60), F(40)], "toward": [F(tx + 30), F(ty + 20)]})
        ops.append({"op": "port_facing", "bounds": [F(0), F(0), F(0), F(0)], "toward": [F(tx), F(ty)]})
    for pts in ([], [(1, 2)], [(0, 0), (10, 0)], [(0, 0), (10, 10), (20, 0)], [(0, 0), (30, 5), (60, 40), (90, 0), (100, 33.3)],
                [(0.1, 0.2), (0.3, 0.7), (1.1, 0.9)]):
        ops.append({"op": "smooth_chain", "points": [[F(x), F(y)] for x, y in pts]})
    add("helpers", [S(0, 0, 0, 10, 10)], [], ops)

    # via and trunk paths with port overrides and offsets
    elements = [S(0, 0, 0, 100, 60), S(1, 400, 200, 100, 60), S(2, 400, 0, 100, 60)]
    edges = [E(0, 1, via=[[F(200), F(30)], [F(200), F(230)]]), E(0, 1, via=[[F(200), F(30)]], routing="spline"),
             E(0, 1, via=[[F(200), F(30)], [F(300), F(250)]], routing="spline", source_port="south"),
             E(0, 1, via=[[F(150.5), F(77.25)]], corner_radius=F(6)),
             E(0, 2, trunk=F(40)), E(0, 1, trunk=F(40)), E(1, 0, trunk=F(-40)), E(0, 1, trunk=F(0)), E(0, 1, trunk=F(15.5), source_port="south"),
             E(2, 1, trunk=F(-20), routing="curve", corner_radius=F(5)), E(0, 0, routing="curve"), E(1, 1, clearance=F(40)), E(2, 2, routing="direct")]
    ops = []
    for k in range(len(edges)):
        ops += [{"op": "route", "router": "edge", "edge": k, "scene": True},
                {"op": "route", "router": "edge", "edge": k, "scene": False},
                {"op": "route", "router": "edge", "edge": k, "scene": True, "offsets": {"0": [F(10), F(-8)], str(k): [F(-12.5), F(9)]}},
                {"op": "route", "router": "edge", "edge": k, "scene": True, "style": style_dict("spline", 4.0, 20.0)},
                {"op": "route", "router": "edge", "edge": k, "scene": True, "style": style_dict("curve", 4.0, 20.0)}]
    add("via_trunk_loops", elements, edges, ops)

    # ------------------------------------------------------------------ random scenes
    ROUTINGS = [None, None, None, "orthogonal", "direct", "curve", "curve", "spline"]

    def rnd_scene(seed, kind):
        rng = random.Random(seed)
        frac = rng.random() < 0.35
        cols, rows = rng.choice([3, 4, 5]), rng.choice([2, 3, 4, 5])
        if kind == "dense":
            cols, rows = rng.choice([6, 7, 8]), rng.choice([5, 6, 7])
        cell = rng.choice([120, 150, 200])

        def v(x):
            return round(x, rng.choice([1, 2, 3])) if frac else F(int(x))

        cells = [(c, r) for c in range(cols) for r in range(rows)]
        rng.shuffle(cells)
        fill = {"random": 0.5, "dense": 0.85, "sparse": 0.3, "groups": 0.55}[kind]
        n = max(3, int(len(cells) * fill))
        chosen = sorted(cells[:n])
        elements = []
        grid = {}
        for (c, r) in chosen:
            w = v(rng.uniform(40, cell - 40 if kind != "dense" else cell - 55))
            h = v(rng.uniform(30, cell * 0.6))
            x = v(c * cell + rng.uniform(5, 30))
            y = v(r * cell + rng.uniform(5, 30))
            idx = len(elements)
            elements.append(el(idx, F(x), F(y), F(w), F(h)))
            grid[(c, r)] = idx
        if kind == "groups":
            for g in range(rng.choice([1, 2, 3])):
                c0, r0 = rng.randrange(cols), rng.randrange(rows)
                c1, r1 = min(cols - 1, c0 + rng.choice([0, 1, 2])), min(rows - 1, r0 + rng.choice([0, 1]))
                members = [grid[(c, r)] for c in range(c0, c1 + 1) for r in range(r0, r1 + 1)
                           if (c, r) in grid and elements[grid[(c, r)]]["parent"] is None]
                if not members:
                    continue
                bs = [[F(q) for q in elements[m]["bounds"]] for m in members]
                x0 = min(b[0] for b in bs) - 25.0
                y0 = min(b[1] for b in bs) - 35.0
                x1 = max(b[0] + b[2] for b in bs) + 25.0
                y1 = max(b[1] + b[3] for b in bs) + 25.0
                gi = len(elements)
                elements.append(el(gi, x0, y0, x1 - x0, y1 - y0, kind="group"))
                for m in members:
                    elements[m]["parent"] = gi
        # some non-obstacle helpers
        if rng.random() < 0.2:
            elements[rng.randrange(len(elements))]["obstacle"] = False
        ne = rng.randint(5, 14)
        edges = []
        for _ in range(ne):
            s, t = rng.randrange(len(elements)), rng.randrange(len(elements))
            if s == t and rng.random() < 0.8:
                t = (s + 1) % len(elements)
            o = {}
            rt = rng.choice(ROUTINGS)
            if rt:
                o["routing"] = rt
            if rng.random() < 0.25:
                o["source_port"] = rng.choice(ports4)
            if rng.random() < 0.25:
                o["target_port"] = rng.choice(ports4)
            if rng.random() < 0.4:
                o["corner_radius"] = F(rng.choice([0, 4, 8, 14.5]))
            if rng.random() < 0.3:
                o["clearance"] = F(rng.choice([0, 6, 15, 30.5]))
            if rng.random() < 0.04:
                o["via"] = [[F(v(rng.uniform(0, cols * cell))), F(v(rng.uniform(0, rows * cell)))] for _ in range(rng.choice([1, 2]))]
            if rng.random() < 0.04:
                o["trunk"] = F(rng.choice([30, -30, 12.5, 0]))
            if rng.random() < 0.03:
                o["manual_waypoints"] = [[F(1.5), F(2.5)], [F(30), F(40)]]
            edges.append(E(s, t, **o))
        diag_routing = rng.choice(["orthogonal", "orthogonal", "curve", "direct"])
        diag_cr = F(rng.choice([0, 0, 8, 12]))
        diag_cl = F(rng.choice([15, 15, 10, 24]))
        ops = []
        offsets = {}
        for k, ed in enumerate(edges):
            if rng.random() < 0.4:
                offsets[str(k)] = [F(rng.choice([0, 12, -12, 25.5])), F(rng.choice([0, 9, -9, -30]))]
        for k, ed in enumerate(edges):
            o = ed["opts"]
            style = style_dict(o.get("routing", diag_routing), o.get("corner_radius", diag_cr), o.get("clearance", diag_cl))
            ops.append({"op": "route", "router": "edge", "edge": k, "scene": True, "style": style})
            ops.append({"op": "resolve_ports", "router": "edge", "edge": k, "obstacles": "scene", "style": style})
            if offsets:
                ops.append({"op": "route", "router": "edge", "edge": k, "scene": True, "style": style, "offsets": offsets})
            if rng.random() < 0.5:
                ops.append({"op": "route", "router": "edge", "edge": k, "scene": True})
            if rng.random() < 0.5:
                ops.append({"op": "route", "router": "orthogonal", "edge": k, "scene": True,
                            "style": style_dict("orthogonal", F(rng.choice([0, 8, 16])), F(rng.choice([6, 15, 22])))})
            if rng.random() < 0.5:
                ops.append({"op": "route", "router": "curve", "edge": k, "scene": True,
                            "style": style_dict("curve", 0.0, F(rng.choice([6, 15, 22])))})
            if rng.random() < 0.35:
                others = [i for i in range(len(elements)) if i not in (ed["s"], ed["t"])]
                items = [{"el": i} for i in others]
                clr = F(rng.choice([6, 12, 15, 25]))
                for r in ("orthogonal", "curve"):
                    ops.append({"op": "route", "router": r, "edge": k, "scene": False, "obstacles": items, "clearance": clr})
                ops.append({"op": "route", "router": "edge", "edge": k, "scene": False})
            if rng.random() < 0.1:
                ops.append({"op": "obstacles_for", "edge": k, "clearance": F(rng.choice([0, 10]))})
        ops.append({"op": "route_all", "edges": list(range(len(edges))),
                    "elements": [i for i, e in enumerate(elements) if e["kind"] != "group"],
                    "groups": [i for i, e in enumerate(elements) if e["kind"] == "group"]})
        canvas = [F(0), F(0), F(cols * cell), F(rows * cell)]
        return f"{kind}_{seed}", elements, edges, ops, canvas

    seed = 1000
    for kind, count in (("random", 55), ("sparse", 25), ("dense", 30), ("groups", 35)):
        for _ in range(count):
            seed += 1
            add(*rnd_scene(seed, kind))

    # wall / maze scenes: long walls forcing detours, enclosed targets, corridors
    def maze(seed):
        rng = random.Random(seed)
        elements = [S(0, 0, 200, 80, 50), S(1, 700, 200, 80, 50)]
        for j in range(rng.randint(3, 7)):
            if rng.random() < 0.5:
                elements.append(S(2 + j, rng.choice([150, 250, 350, 450, 550]), rng.randint(-100, 300), rng.choice([20, 30]), rng.randint(150, 450)))
            else:
                elements.append(S(2 + j, rng.randint(100, 500), rng.choice([100, 200, 330]), rng.randint(100, 300), rng.choice([20, 30])))
        if seed % 3 == 0:  # enclose the target
            elements += [S(len(elements), 650, 150, 20, 150), S(len(elements) + 1, 650, 150, 180, 20), S(len(elements) + 2, 650, 280, 180, 20),
                         S(len(elements) + 3, 810, 150, 20, 150)]
        edges = [E(0, 1), E(1, 0), E(0, 1, source_port="north", target_port="south"), E(0, 1, routing="curve"),
                 E(0, 1, corner_radius=F(10)), E(0, 1, clearance=F(0)), E(0, 1, clearance=F(40), source_port="south", target_port="north"),
                 E(1, 0, routing="curve", source_port="north", target_port="north")]
        ops = []
        for k in range(len(edges)):
            st = style_dict(edges[k]["opts"].get("routing", "orthogonal"), F(edges[k]["opts"].get("corner_radius", 0.0)) if "corner_radius" in edges[k]["opts"] else 0.0,
                            F(edges[k]["opts"].get("clearance", 15.0)) if "clearance" in edges[k]["opts"] else 15.0)
            ops += [{"op": "route", "router": "edge", "edge": k, "scene": True, "style": st},
                    {"op": "route", "router": "orthogonal", "edge": k, "scene": True},
                    {"op": "route", "router": "curve", "edge": k, "scene": True}]
        return f"maze_{seed}", elements, edges, ops, [F(0), F(0), F(900), F(600)]

    for s in range(2000, 2012):
        add(*maze(s))

    # ------------------------------------------------------------------ the examples (373 scenes)
    ex_root = ctx.out / "examples"
    n_examples = 0
    for model_path in sorted(ex_root.glob("*/*/model.json")):
        m = json.loads(model_path.read_text(encoding="utf-8"))
        ids = {e["id"]: i for i, e in enumerate(m["elements"])}
        elements = []
        for i, e in enumerate(m["elements"]):
            d = el(i, F(e["x"]), F(e["y"]), F(e["width"]), F(e["height"]),
                   kind="group" if e["type"] == "Group" else "shape",
                   parent=ids.get(e["parent"]) if e["parent"] else None)
            if e["type"] == "Junction":
                d["obstacle"] = False
            elements.append(d)
        edges = []
        for e in m["edges"][:24]:
            if e["source"] in ids and e["target"] in ids:
                edges.append(E(ids[e["source"]], ids[e["target"]]))
        if not edges:
            continue
        ops = []
        for k in range(len(edges)):
            ops.append({"op": "route", "router": "edge", "edge": k, "scene": True})
            ops.append({"op": "route", "router": "edge", "edge": k, "scene": True, "style": style_dict("curve", 0.0, 15.0)})
        rel = model_path.parent.relative_to(ex_root).as_posix()
        add(f"example/{rel}", elements, edges, ops, canvas=[F(0), F(0), F(m["canvas"]["width"]), F(m["canvas"]["height"])])
        n_examples += 1

    # ------------------------------------------------------------------ run and write
    out_scenes = []
    n_ops = 0
    for sc in scenes:
        sc = enc(sc)
        run_ops(sc)
        n_ops += len(sc["ops"])
        out_scenes.append(sc)

    text = json.dumps({"python": sys.version.split()[0], "scenes": out_scenes}, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    ctx.write_text("units/router.json", text + "\n")
    return {"scenes": len(out_scenes), "ops": n_ops, "examples": n_examples}
