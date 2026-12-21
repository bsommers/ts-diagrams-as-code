"""Layout scenes: the layered engine, scope graphs, group flows, lanes, badges, the sidecar
and full ``run_layout`` results.

A scene is plain JSON, so the TS tests rebuild the same diagram from it:

    {"name", "diagram": {Diagram kwargs}, "nodes": [node], "edges": [edge],
     "entries": {layout-file positions} | None, "then": [step]}

    node = {"ref", "type": "shape"|"group"|"caption", "label", "id"? (explicit id), "w", "h",
            "kind"?, "label_position"?, "children"? (group), "padding"?, "header_height"?,
            "group_ops"? (after the children: flow), "ops": [op]}
    edge = {"src": end, "dst": end, ...Edge options}, end = ref | {"ref", "anchor": [side, f]} | {"point": [x, y]}

Every float in the output is a ``repr`` string of ``float(x)``, so results compare bit for bit
(an int-valued canvas size from ``math.ceil`` is written as a float).
"""
from __future__ import annotations

import json
import os
import random
import sys
import tempfile
import warnings

_SCENES: list[dict] = []


def F(x):
    return repr(float(x))


def N(ref, w=None, h=None, *ops, label=None, type="shape", **kw):
    d = {"ref": ref, "type": type, "label": label if label is not None else ref.upper(), "ops": list(ops)}
    if w is not None:
        d["w"] = w
    if h is not None:
        d["h"] = h
    d.update(kw)
    return d


def GRP(ref, children, *ops, label=None, **kw):
    return N(ref, None, None, *ops, label=label, type="group", children=list(children), **kw)


def op(name, **kw):
    return {"op": name, **kw}


def at(x, y, anchor=None):
    return op("at", x=x, y=y, **({"anchor": anchor} if anchor is not None else {}))


def rel(kind, target, **kw):
    return op(kind, target=target, **kw)


def E(src, dst, **kw):
    return {"src": src, "dst": dst, **kw}


def scene(name, nodes, edges=(), **diagram):
    entries = diagram.pop("entries", None)
    then = diagram.pop("then", [])
    _SCENES.append({"name": name, "diagram": diagram, "nodes": nodes, "edges": list(edges),
                    "entries": entries, "then": then})


# ----------------------------------------------------------------------------- building (Python)

def build(sc):
    from diagrams_as_code import Diagram
    from diagrams_as_code.geometry import Point
    d = Diagram(**sc["diagram"])
    refs: dict = {}
    nodes_in_order: list = []

    def add(n):
        explicit = {"id": n["ref"]} if n.get("id") else {}
        if n["type"] == "group":
            kw = {k: n[k] for k in ("padding", "header_height") if k in n}
            ctx = d.group(n["label"], **kw, **explicit)
            with ctx as g:
                refs[n["ref"]] = g
                nodes_in_order.append((n, g))
                for ch in n["children"]:
                    add(ch)
                for o in n.get("group_ops", []):
                    kws = dict(o.get("kw", {}))
                    getattr(g, o["op"])(*o.get("args", []), **kws)
        elif n["type"] == "caption":
            el = d.caption(n["label"], **explicit)
            refs[n["ref"]] = el
            nodes_in_order.append((n, el))
        else:
            kw = {k: n[k] for k in ("kind", "label_position", "fit_label") if k in n}
            el = d.shape(n["label"], n.get("w", 130.0), n.get("h", 60.0), **kw, **explicit)
            refs[n["ref"]] = el
            nodes_in_order.append((n, el))

    for n in sc["nodes"]:
        add(n)
    for n, el in nodes_in_order:
        for o in n["ops"]:
            kw = {k: v for k, v in o.items() if k not in ("op", "target")}
            if o["op"] == "at":
                el.at(**kw)
            else:
                getattr(el, o["op"])(refs[o["target"]], **kw)

    def end(e):
        if isinstance(e, str):
            return refs[e]
        if "anchor" in e:
            return refs[e["ref"]].anchor(*e["anchor"])
        return (e["point"][0], e["point"][1])

    edges = []
    for spec in sc["edges"]:
        kw = {k: v for k, v in spec.items() if k not in ("src", "dst")}
        if "manual_waypoints" in kw:
            kw["manual_waypoints"] = [Point(*p) for p in kw["manual_waypoints"]]
        edges.append(d.connect(end(spec["src"]), end(spec["dst"]), **kw))
    if sc.get("entries") is not None:
        path = os.path.join(tempfile.mkdtemp(prefix="dac_layout_"), "l.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"version": 1, "positions": sc["entries"]}, fh)
        d.configure(layout_file=path)
    return d, refs, edges


def constraint_dump(c):
    t = c["type"]
    out = [t, c.get("_layout_source"), bool(c.get("_auto_layout"))]
    if t == "absolute":
        out += [F(c["x"]), F(c["y"]), c["anchor"].value if hasattr(c["anchor"], "value") else c["anchor"]]
    elif t == "relative_dir":
        out += [c["target"].id, c["direction"], F(c["margin"]), c["align"]]
    elif t == "align":
        out += [c["target"].id, c["align"], c["axis"]]
    return out


def record(d, edges):
    from diagrams_as_code.layout.graph import build_scope_graph, node_size, pinned_ids
    from diagrams_as_code.layout.sidecar import export_layout
    els = d.all_elements()
    rec = {
        "width": F(d.width), "height": F(d.height),
        "elements": [[e.id, F(e.bounds.x), F(e.bounds.y), F(e.bounds.width), F(e.bounds.height),
                      F(e.width), F(e.height)] for e in els],
        "constraints": [[e.id, [constraint_dump(c) for c in e.constraints]] for e in els],
        "routes": [], "badges": [],
    }
    for ed in edges:
        p = d.routes[ed]
        assert d.routes[id(ed)] is p
        rec["routes"].append([p.kind.value, F(p.corner_radius), [[F(q.x), F(q.y)] for q in p.points]])
        a = ed._label_anchor
        owner = ed._label_owner
        rec["badges"].append([None if a is None else [F(a.x), F(a.y)],
                              None if ed._label_wrap is None else F(ed._label_wrap),
                              None if owner is None else edges.index(owner)])
    st = [ed._resolved_style for ed in edges]
    rec["styles"] = [[s.routing.value, F(s.corner_radius), F(s.clearance)] for s in st]
    pinned = pinned_ids(els)
    rec["pinned"] = sorted(pinned)
    rec["sizes"] = [[e.id, *[F(v) for v in node_size(e)]] for e in els]
    rec["graphs"] = []
    for g in [None, *d.groups]:
        gr = build_scope_graph(d, g, pinned)
        rec["graphs"].append([None if g is None else g.id,
                              [[n.id, F(n.width), F(n.height), n.index] for n in gr.nodes],
                              [[e.source, e.target, e.weight] for e in gr.edges]])
    try:
        import pathlib
        p = pathlib.Path(tempfile.mkdtemp(prefix="dac_export_")) / "x.json"
        export_layout(d, p)
        rec["sidecar"] = p.read_text(encoding="utf-8")
    except ValueError as exc:
        rec["sidecar"] = {"error": "ValueError", "message": str(exc)}
    return rec


def run_scene(sc):
    from diagrams_as_code.layout import LayoutWarning
    out = {"name": sc["name"], "runs": []}
    try:
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            d, refs, edges = build(sc)
            steps = [None, *sc["then"]]
            for step in steps:
                if step is not None:
                    for k, v in step.get("set", {}).items():
                        setattr(d, k, v)
                    for r, w, h in step.get("resize", []):
                        refs[r].width, refs[r].height = float(w), float(h)
                d.solve()
                run = record(d, edges)
                run["warnings"] = [str(w.message) for w in caught if issubclass(w.category, LayoutWarning)]
                del caught[:]
                out["runs"].append(run)
    except Exception as exc:  # noqa: BLE001
        out["runs"].append({"error": type(exc).__name__, "message": str(exc)})
    return out


# ----------------------------------------------------------------------------- hand-picked scenes

LABELS = ["MQTT", "OPC UA", "telemetry stream", "Modbus TCP gateway link", "ok", "read/write", "a b c d e f"]


def _handpicked():
    S = N
    # manual
    scene("manual_chain", [S("a", 100.0, 50.0, at(100, 100)), S("b", 100.0, 50.0, rel("right_of", "a", margin=80)),
                           S("c", 100.0, 50.0, rel("below", "b", margin=60))],
          [E("a", "b"), E("b", "c")], width=600.0, height=400.0)
    scene("manual_fit_canvas", [S("a", 100.0, 50.0, at(10, 10)), S("b", 100.0, 50.0, at(300, 200))], [E("a", "b", label="link")])
    scene("manual_negative_coords", [S("a", 100.0, 50.0, at(-50, -30)), S("b", 100.0, 50.0, rel("right_of", "a", margin=40))], [E("a", "b")])
    scene("manual_labels_three", [S("a", 100.0, 50.0, at(40, 40)), S("b", 100.0, 50.0, at(400, 40)), S("c", 100.0, 50.0, at(400, 300))],
          [E("a", "b", label="MQTT"), E("a", "c", label="OPC UA"), E("b", "c", label="telemetry stream")])
    scene("manual_obstacle_detour", [S("a", 80.0, 50.0, at(40, 100)), S("wall", 60.0, 200.0, at(200, 20)), S("b", 80.0, 50.0, at(380, 100))],
          [E("a", "b", label="around")])
    scene("manual_shared_lane", [S("a", 80.0, 40.0, at(40, 40)), S("a2", 80.0, 40.0, at(40, 260)), S("wall", 40.0, 300.0, at(220, 20)),
                                 S("b", 80.0, 40.0, at(400, 40)), S("b2", 80.0, 40.0, at(400, 260))],
          [E("a", "b2"), E("a2", "b")])
    scene("manual_parallel_edges", [S("a", 100.0, 50.0, at(40, 40)), S("b", 100.0, 50.0, at(340, 40))],
          [E("a", "b", label="one"), E("a", "b", label="two", routing="curve"), E("b", "a", label="back")])
    scene("manual_fixed_ends", [S("a", 120.0, 80.0, at(40, 40)), S("b", 120.0, 80.0, at(400, 200))],
          [E("a", "b", source_port="east", target_port="north"), E("a", "b", source_port="south", target_port="west")])
    scene("manual_anchor_fractions", [S("a", 120.0, 80.0, at(40, 40)), S("b", 120.0, 80.0, at(400, 40))],
          [E({"ref": "a", "anchor": ["east", 0.25]}, {"ref": "b", "anchor": ["west", 0.75]})])
    scene("manual_point_ends", [S("a", 100.0, 50.0, at(40, 40))], [E("a", {"point": [300, 200]}, label="to point")])
    scene("manual_via_trunk", [S("a", 80.0, 50.0, at(40, 40)), S("b", 80.0, 50.0, at(400, 40)), S("c", 80.0, 50.0, at(400, 200))],
          [E("a", "b", via=[[200, 120]]), E("a", "c", trunk=60)])
    scene("manual_waypoints", [S("a", 80.0, 50.0, at(40, 40)), S("b", 80.0, 50.0, at(400, 200))],
          [E("a", "b", manual_waypoints=[[80, 65], [80, 225], [400, 225]])])
    scene("manual_self_loop", [S("a", 100.0, 50.0, at(100, 100))], [E("a", "a", label="retry")])
    scene("manual_spread_ports", [S("hub", 120.0, 90.0, at(300, 150)), S("l", 80.0, 40.0, at(40, 40)), S("l2", 80.0, 40.0, at(40, 220)),
                                  S("r", 80.0, 40.0, at(600, 40)), S("r2", 80.0, 40.0, at(600, 220))],
          [E("l", "hub"), E("hub", "l2"), E("hub", "r"), E("r2", "hub")])
    scene("manual_direct_routing", [S("a", 100.0, 50.0, at(40, 40)), S("b", 100.0, 50.0, at(300, 160))], [E("a", "b", routing="direct", label="d")],
          routing="orthogonal", corner_radius=8.0)
    scene("manual_diagram_routing_curve", [S("a", 100.0, 50.0, at(40, 40)), S("b", 100.0, 50.0, at(300, 160))],
          [E("a", "b", label="x"), E("b", "a", routing="orthogonal", corner_radius=0.0)], routing="curve", clearance=20.0)
    scene("manual_grid_snap", [S("a", 101.0, 53.0, at(13, 17)), S("b", 101.0, 53.0, at(263, 119))], [E("a", "b")], grid=20.0)
    scene("manual_pixel_snap", [S("a", 100.5, 50.25, at(10.4, 20.6)), S("b", 100.0, 50.0, at(300.7, 120.2))], [E("a", "b", label="px")], pixel_snap=True)
    scene("manual_fit_labels_off", [S("a", 30.0, 20.0, at(10, 10), label="A long label that cannot fit", fit_label=False)], [])
    scene("manual_fit_labels_grow", [S("a", 30.0, 20.0, at(10, 10), label="A long label that cannot fit")], [])
    scene("manual_label_below", [S("a", 48.0, 48.0, at(40, 40), kind="icon", label="Sensor array north"),
                                 S("b", 100.0, 50.0, label_position="bottom", label="Gateway")], [E("a", "b")])
    scene("manual_caption", [S("a", 100.0, 50.0, at(40, 40)), S("b", 100.0, 50.0, at(300, 160)), N("cap", None, None, type="caption", label="Figure 1: the system")],
          [E("a", "b")])
    scene("manual_fixed_canvas_grows", [S("a", 100.0, 50.0, at(900, 500))], [], width=400.0, height=300.0)
    scene("manual_group_basic", [GRP("g", [S("a", 100.0, 50.0), S("b", 100.0, 50.0, rel("right_of", "a", margin=30))], at(60, 60)),
                                 S("c", 100.0, 50.0, rel("right_of", "g", margin=60))], [E("a", "c", label="out")])
    scene("manual_group_wide_title", [GRP("g", [S("a", 40.0, 30.0)], at(10, 10), label="A very long group title that exceeds the box", padding=10.0, header_height=30.0)], [])
    scene("manual_resolve_twice", [S("a", 100.0, 50.0, at(10, 10)), S("b", 100.0, 50.0, rel("right_of", "a"))], [E("a", "b", label="x")],
          then=[{}, {"set": {"width": 700.0}}, {"resize": [["a", 150.0, 80.0]]}])
    scene("manual_resolve_shrink", [S("a", 100.0, 50.0, at(10, 10))], [], then=[{"set": {"height": 100.0}}, {"set": {"height": 900.0}}])
    # flows
    scene("flow_vertical_group", [GRP("g", [S("a", 100.0, 40.0), S("b", 80.0, 60.0), S("c", 120.0, 30.0)], at(50, 50),
                                      group_ops=[{"op": "flow", "args": ["vertical"], "kw": {"margin": 12.0, "align": "center"}}])], [E("a", "c")])
    scene("flow_horizontal_group", [GRP("g", [S("a", 100.0, 40.0), S("b", 80.0, 60.0), S("c", 120.0, 30.0)], at(50, 50),
                                        group_ops=[{"op": "horizontal_flow", "kw": {"margin": 15.0, "align": "bottom"}}])], [E("a", "c")])
    scene("flow_grid_group", [GRP("g", [S(f"s{i}", 90.0 + 5 * i, 40.0 + 3 * i) for i in range(7)], at(50, 50),
                                  group_ops=[{"op": "grid", "kw": {"columns": 3, "margin_x": 10.0, "margin_y": 25.0}}])],
          [E("s0", "s6"), E("s2", "s4")])
    scene("flow_grid_default", [GRP("g", [S(f"s{i}", 80.0, 40.0) for i in range(5)], at(50, 50), group_ops=[{"op": "flow", "args": ["grid"], "kw": {}}])], [])
    scene("flow_vertical_alias", [GRP("g", [S("a"), S("b")], at(50, 50), group_ops=[{"op": "flow", "args": ["vertical"], "kw": {}}])], [])
    scene("flow_horizontal_alias", [GRP("g", [S("a"), S("b")], at(50, 50), group_ops=[{"op": "flow", "args": ["horizontal"], "kw": {"align": "center"}}])], [])
    scene("flow_nested", [GRP("outer", [GRP("inner", [S("a", 60.0, 30.0), S("b", 60.0, 30.0)], group_ops=[{"op": "vertical_flow", "kw": {}}]),
                                        S("c", 90.0, 50.0)], at(40, 40),
                          group_ops=[{"op": "horizontal_flow", "kw": {"margin": 30.0}}])], [E("a", "c")])
    scene("flow_auto_layout_inside", [GRP("g", [S("a", 100.0, 40.0), S("b", 80.0, 60.0), S("c", 120.0, 30.0)],
                                          group_ops=[{"op": "vertical_flow", "kw": {}}]), S("x", 80.0, 40.0)], [E("x", "a")], layout="auto")
    # auto
    scene("auto_chain_lr", [S(c, 100.0, 50.0) for c in "abcd"], [E("a", "b"), E("b", "c"), E("c", "d")], layout="auto")
    scene("auto_chain_tb", [S(c, 100.0, 50.0) for c in "abcd"], [E("a", "b"), E("b", "c"), E("c", "d")], layout="auto", direction="TB")
    scene("auto_diamond", [S(c, 100.0, 50.0) for c in "abcd"], [E("a", "b", label="MQTT"), E("a", "c"), E("b", "d"), E("c", "d", label="OPC UA")], layout="auto")
    scene("auto_cycle", [S(c, 100.0, 50.0) for c in "abc"], [E("a", "b"), E("b", "c"), E("c", "a")], layout="auto")
    scene("auto_long_label_widens_gap", [S("a"), S("b")], [E("a", "b", label="a rather long edge label here")], layout="auto")
    scene("auto_gaps", [S(c) for c in "abc"], [E("a", "b"), E("a", "c")], layout="auto", rank_gap=30.0, node_gap=10.0)
    scene("auto_multi_rank", [S(c, 60.0, 40.0) for c in "abcde"], [E("a", "c"), E("c", "e"), E("b", "e"), E("a", "e"), E("d", "e")], layout="auto")
    scene("auto_isolated_nodes", [S(c, 60.0, 40.0) for c in "abcdef"], [E("a", "b")], layout="auto")
    scene("auto_groups", [GRP("cloud", [S("broker"), S("db")]), S("edge")], [E("broker", "db", label="write"), E("edge", "broker", label="MQTT")], layout="auto")
    scene("auto_nested_groups", [GRP("outer", [GRP("inner", [S("a"), S("b")]), S("c")]), S("d")],
          [E("a", "b"), E("b", "c"), E("c", "d"), E("a", "d")], layout="auto", direction="TB")
    scene("auto_pinned_node", [S("a"), S("b", None, None, at(500, 300)), S("c")], [E("a", "b"), E("b", "c")], layout="auto")
    scene("auto_pinned_overlap_warns", [S("a"), S("b", None, None, at(60, 80)), S("c")], [E("a", "c")], layout="auto")
    scene("auto_pinned_in_group", [GRP("g", [S("a", None, None, at(300, 300)), S("b")]), S("c")], [E("a", "c"), E("b", "c")], layout="auto")
    scene("auto_relative_to_outside", [S("out"), GRP("g", [S("in"), S("free")]), S("last")],
          [E("out", "last")], layout="auto")
    scene("auto_relative_outside_pins_group", [S("out", None, None, at(40, 40)), GRP("g", [S("in", None, None, rel("right_of", "out")), S("free")])],
          [E("out", "in")], layout="auto")
    scene("auto_label_below_sizes", [S("a", 48.0, 48.0, kind="icon", label="Wide sensor label"), S("b", 100.0, 50.0, label_position="bottom")],
          [E("a", "b")], layout="auto")
    scene("auto_caption", [S("a"), S("b"), N("cap", None, None, type="caption", label="Auto caption")], [E("a", "b")], layout="auto")
    scene("auto_point_end", [S("a")], [E("a", {"point": [400, 300]})], layout="auto")
    scene("auto_empty_group", [GRP("g", []), S("a")], [], layout="auto")
    scene("auto_fixed_canvas", [S(c) for c in "abc"], [E("a", "b"), E("b", "c")], layout="auto", width=300.0, height=200.0)
    scene("auto_with_grid", [S(c, 103.0, 51.0) for c in "abc"], [E("a", "b"), E("b", "c")], layout="auto", grid=25.0)
    scene("auto_then_resize", [S(c) for c in "abc"], [E("a", "b"), E("b", "c")], layout="auto", then=[{"resize": [["b", 200.0, 120.0]]}, {"set": {"width": 2000.0}}])
    scene("auto_parallel_edges", [S("a"), S("b")], [E("a", "b", label="one"), E("a", "b", label="two"), E("b", "a")], layout="auto")
    scene("auto_shared_label_trunk", [S("a"), S("b"), S("c")], [E("a", "b", label="shared"), E("a", "c", label="shared")], layout="auto")
    scene("auto_self_loop", [S("a"), S("b")], [E("a", "a", label="loop"), E("a", "b")], layout="auto")
    # sidecar
    ent = {"A": {"x": 300.0, "y": 200.0}}
    scene("sidecar_move_shape", [S("a", None, None, label="A"), S("b", None, None, label="B")], [E("a", "b")], layout="auto", entries=ent)
    scene("sidecar_stale_entry", [S("a", None, None, label="A")], [], layout="auto", entries={"Gone": {"x": 1, "y": 2}})
    scene("sidecar_group_path", [GRP("g", [S("a", None, None, label="Broker"), S("b", None, None, label="DB", id=True)], label="Cloud"), S("c", None, None, label="Edge")],
          [E("a", "b"), E("c", "a")], layout="auto", entries={"Cloud": {"x": 200.0, "y": 150.0}, "b": {"x": 900.0, "y": 500.0}})
    scene("sidecar_ambiguous_entry", [S("a", None, None, label="Server"), S("b", None, None, label="Server")], [], layout="auto", entries={"Server": {"x": 1.0, "y": 2.0}})
    scene("sidecar_duplicate_keys_export", [S("a", None, None, label="Server"), S("b", None, None, label="Server")], [E("a", "b")], layout="auto")
    scene("sidecar_unicode_keys", [S("a", None, None, label='Caf\u00e9 "q" \\ \u20ac'), S("b", None, None, label="\U0001F600 emoji")], [E("a", "b")], layout="auto")
    scene("sidecar_manual_entry", [S("a", None, None, label="A", ), S("b", None, None, label="B")], [E("a", "b")], entries={"B": {"x": 400.0, "y": 100.0}})
    scene("sidecar_entry_beats_user_at", [S("a", None, None, at(10, 10), label="A")], [], entries={"A": {"x": 250.5, "y": 125.25}})
    scene("sidecar_entry_for_float_coords", [S("a", None, None, label="A")], [], layout="auto", entries={"A": {"x": -20.0, "y": -10.0}})
    return list(_SCENES)


# ----------------------------------------------------------------------------- random scenes

def _random_scene(rnd: random.Random, k: int) -> dict:
    auto = rnd.random() < 0.7
    counter = [0]
    leaves: list[str] = []

    def leaf():
        counter[0] += 1
        ref = f"n{counter[0]}"
        leaves.append(ref)
        kw = {}
        if rnd.random() < 0.15:
            kw["kind"] = "icon"
            w = h = 48.0
        else:
            w = float(rnd.choice([60, 80, 100, 120, 140]))
            h = float(rnd.choice([30, 40, 50, 60, 80]))
        if rnd.random() < 0.1:
            kw["label_position"] = "bottom"
        label = rnd.choice(["Sensor", "PLC", "Gateway north", "Historian", "Broker", "DB", "Edge node 7", "HMI"])
        return N(ref, w, h, label=label, **kw)

    def group(depth):
        counter[0] += 1
        ref = f"g{counter[0]}"
        kids = []
        for _ in range(rnd.randint(1, 3)):
            kids.append(group(depth + 1) if depth < 2 and rnd.random() < 0.2 else leaf())
        ops = []
        gops = []
        if rnd.random() < 0.3:
            gops.append(rnd.choice([
                {"op": "vertical_flow", "kw": {"margin": float(rnd.choice([10, 20]))}},
                {"op": "horizontal_flow", "kw": {}},
                {"op": "grid", "kw": {"columns": rnd.randint(1, 3)}},
            ]))
        return GRP(ref, kids, *ops, label=rnd.choice(["Cloud", "Plant floor", "Zone A", "DMZ network"]), group_ops=gops)

    top = []
    for _ in range(rnd.randint(2, 7)):
        top.append(group(0) if rnd.random() < 0.25 else leaf())
    # pins and relative placement
    pinned = []
    for i, n in enumerate(top):
        if auto:
            if rnd.random() < 0.15:
                n["ops"].append(at(rnd.randint(0, 700), rnd.randint(0, 500)))
                pinned.append(n["ref"])
        else:
            if i == 0 or rnd.random() < 0.3:
                n["ops"].append(at(rnd.randint(0, 600), rnd.randint(0, 400)))
            else:
                prev = rnd.choice(top[:i])
                n["ops"].append(rel(rnd.choice(["right_of", "below", "left_of", "above"]), prev["ref"], margin=float(rnd.choice([10, 30, 60]))))
    # relative inside groups sometimes
    edges = []
    labels = ["", "", "", "MQTT", "OPC UA", "telemetry stream", "Modbus TCP gateway link", "read/write"]
    for _ in range(rnd.randint(1, min(10, max(1, len(leaves) * 2)))):
        a, b = rnd.sample(leaves, 2) if len(leaves) > 1 else (leaves[0], leaves[0])
        spec = {"label": rnd.choice(labels)}
        r = rnd.random()
        if r < 0.15:
            spec["routing"] = "curve"
        elif r < 0.2:
            spec["routing"] = "direct"
        if rnd.random() < 0.1:
            spec["source_port"] = rnd.choice(["north", "south", "east", "west"])
        if rnd.random() < 0.1:
            spec["corner_radius"] = float(rnd.choice([0, 6, 12]))
        edges.append(E(a, b, **spec))
    dia = {"layout": "auto" if auto else "manual", "direction": rnd.choice(["LR", "TB"])}
    if rnd.random() < 0.2:
        dia["rank_gap"] = float(rnd.choice([40, 120]))
    if rnd.random() < 0.2:
        dia["node_gap"] = float(rnd.choice([10, 60]))
    if rnd.random() < 0.25:
        dia["width"] = float(rnd.choice([300, 800, 1400]))
        dia["height"] = float(rnd.choice([200, 600]))
    if rnd.random() < 0.15:
        dia["corner_radius"] = 10.0
    if rnd.random() < 0.1:
        dia["pixel_snap"] = True
    if rnd.random() < 0.1:
        dia["grid"] = 20.0
    if rnd.random() < 0.15:
        top.append(N(f"cap{k}", None, None, type="caption", label="A caption"))
    return {"name": f"random_{k:03d}", "diagram": dia, "nodes": top, "edges": edges, "entries": None, "then": []}


# ----------------------------------------------------------------------------- layered engine

def _layered_cases(rnd: random.Random):
    cases = []
    for k in range(48):
        n = rnd.randint(1, 14) if k > 3 else [0, 1, 2, 3][k]
        nodes = [[f"n{i}", float(rnd.choice([40, 60, 80, 100, 130])), float(rnd.choice([30, 40, 50, 70])), i] for i in range(n)]
        if k % 5 == 4:
            rnd.shuffle(nodes)
        edges = []
        if n:
            for _ in range(rnd.randint(0, n * 2)):
                s, t = rnd.randrange(n), rnd.randrange(n)
                if rnd.random() < 0.05:
                    t = n + 3  # unknown endpoint
                edges.append([f"n{s}", f"n{t}", rnd.choice([1, 1, 2, 3])])
        cases.append({"nodes": nodes, "edges": edges,
                      "direction": rnd.choice(["LR", "TB"]), "rank_gap": float(rnd.choice([80, 30, 0, 123.5])),
                      "node_gap": float(rnd.choice([40, 0, 15.25])), "sweeps": rnd.choice([4, 4, 0, 1, 7])})
    cases.append({"nodes": [["a", 1.0, 1.0, 0]], "edges": [], "direction": "RL", "rank_gap": 80.0, "node_gap": 40.0, "sweeps": 4})
    cases.append({"nodes": [["a", 1.0, 1.0, 0]], "edges": [], "direction": "LR", "rank_gap": -1.0, "node_gap": 40.0, "sweeps": 4})
    cases.append({"nodes": [["a", 1.0, 1.0, 0]], "edges": [], "direction": "LR", "rank_gap": 1.0, "node_gap": -0.5, "sweeps": 4})
    return cases


def _run_layered(c):
    from diagrams_as_code.layout import layered as L
    from diagrams_as_code.layout.base import LayoutEdge, LayoutGraph, LayoutNode
    try:
        eng = L.LayeredLayout(c["direction"], c["rank_gap"], c["node_gap"], c["sweeps"])
    except Exception as exc:  # noqa: BLE001
        return {"error": type(exc).__name__, "message": str(exc)}
    g = LayoutGraph(tuple(LayoutNode(i, w, h, x) for i, w, h, x in c["nodes"]),
                    tuple(LayoutEdge(s, t, w) for s, t, w in c["edges"]))
    pos = eng.arrange(g)
    res = {"pos": [[k, F(p.x), F(p.y)] for k, p in pos.items()]}
    if c["nodes"]:
        index = {n.id: n.index for n in g.nodes}
        dag = L._acyclic_edges(g, index)
        rank = L._ranks(dag, index)
        layers = L._order(rank, dag, index, c["sweeps"])
        res["dag"] = [[s, t, w] for (s, t), w in dag.items()]
        res["rank"] = [[k, v] for k, v in rank.items()]
        res["layers"] = layers
        res["crossings"] = L.crossings(layers, [(s, t, w) for (s, t), w in dag.items() if rank[t] - rank[s] == 1])
    return res


# ----------------------------------------------------------------------------- lanes and badges (direct)

def _mk(sc):
    from diagrams_as_code.connections import Edge
    from diagrams_as_code.elements import Shape
    from diagrams_as_code.geometry import PathKind, Point, Rect, RoutedPath
    nodes = {}
    for ref, (x, y, w, h) in sc["boxes"].items():
        s = Shape(ref, ref, w, h)
        s.bounds = Rect(x, y, w, h)
        nodes[ref] = s
    edges, routes = [], {}
    for e in sc["edges"]:
        kw = {k: v for k, v in e.items() if k not in ("src", "dst", "points", "kind", "radius")}
        ed = Edge(nodes[e["src"]], nodes[e["dst"]], **kw)
        edges.append(ed)
        if e.get("points"):
            kind = PathKind.BEZIER_CHAIN if e.get("kind") == "bezier_chain" else PathKind.POLYLINE
            routes[ed] = RoutedPath(kind, tuple(Point(*p) for p in e["points"]), e.get("radius", 0.0))
    return nodes, edges, routes


def _lane_scene(rnd, k):
    nb = rnd.randint(2, 5)
    boxes, edges = {}, []
    for i in range(nb):
        boxes[f"s{i}"] = [40.0, 40.0 + 90 * i, 80.0, 50.0]
        boxes[f"t{i}"] = [520.0, 40.0 + 90 * i, 80.0, 50.0]
    wall = [270.0, 20.0, 40.0, 90.0 * nb]
    boxes["wall"] = wall
    trunk_x = rnd.choice([200.0, 400.0, 460.0])
    for _ in range(rnd.randint(2, 6)):
        i, j = rnd.randrange(nb), rnd.randrange(nb)
        sy, ty = boxes[f"s{i}"][1] + 25.0, boxes[f"t{j}"][1] + 25.0
        x = trunk_x + rnd.choice([0.0, 0.0, 2.0])
        pts = [[120.0, sy], [x, sy], [x, ty], [520.0, ty]]
        if rnd.random() < 0.2:
            pts = [[120.0, sy], [x, sy], [x, ty - 10], [x + 30, ty - 10], [x + 30, ty], [520.0, ty]]
        e = {"src": f"s{i}", "dst": f"t{j}", "points": pts}
        if rnd.random() < 0.2:
            e["source_port"] = "east"
        edges.append(e)
    if rnd.random() < 0.3 and len(edges) > 1:
        edges[-1]["src"], edges[-1]["dst"] = edges[0]["src"], edges[0]["dst"]
    return {"boxes": boxes, "edges": edges, "obstacles": ["wall"] if rnd.random() < 0.6 else []}


def _run_lanes(sc):
    from diagrams_as_code.layout.lanes import separate_lanes
    nodes, edges, routes = _mk(sc)
    separate_lanes(edges, routes, [nodes[r].bounds for r in sc["obstacles"]])
    return [[e.kind.value if False else routes[ed].kind.value, F(routes[ed].corner_radius), [[F(q.x), F(q.y)] for q in routes[ed].points]]
            if ed in routes else None for ed in edges]


def _badge_scene(rnd, k):
    boxes = {"a": [40.0, 40.0, 100.0, 50.0], "b": [440.0, 40.0, 100.0, 50.0], "c": [440.0, 240.0, 100.0, 50.0], "d": [40.0, 240.0, 100.0, 50.0],
             "blocker": [200.0, 30.0, 120.0, 70.0]}
    edges = []
    labels = ["MQTT", "OPC UA over TLS", "telemetry stream", "a b c d e f g", "ok", "x", "multi word label here", ""]
    pairs = [("a", "b"), ("a", "c"), ("d", "b"), ("d", "c"), ("a", "d"), ("b", "c")]
    for s, t in rnd.sample(pairs, rnd.randint(1, 5)):
        sb, tb = boxes[s], boxes[t]
        sx, sy = sb[0] + sb[2], sb[1] + 25.0
        tx, ty = tb[0], tb[1] + 25.0
        midx = rnd.choice([160.0, 330.0, 400.0])
        pts = [[sx, sy], [midx, sy], [midx, ty], [tx, ty]]
        e = {"src": s, "dst": t, "points": pts, "label": rnd.choice(labels)}
        if rnd.random() < 0.15:
            e["metadata"] = {"font_size": 14.0}
        edges.append(e)
    if rnd.random() < 0.4 and edges:
        dup = dict(edges[0])
        dup["points"] = [[p[0], p[1] + 0.0] for p in edges[0]["points"]]
        edges.append(dup)
    return {"boxes": boxes, "edges": edges, "obstacles": ["blocker"] if rnd.random() < 0.7 else []}


def _run_badges(sc):
    from diagrams_as_code.layout.badges import place_badges
    nodes, edges, routes = _mk(sc)
    place_badges(edges, routes, [nodes[r].bounds for r in sc["obstacles"]])
    out = []
    for ed in edges:
        a = ed._label_anchor
        owner = ed._label_owner
        out.append([None if a is None else [F(a.x), F(a.y)], None if ed._label_wrap is None else F(ed._label_wrap),
                    None if owner is None else edges.index(owner)])
    return out


# ----------------------------------------------------------------------------- sidecar parse

_PARSE = [
    '{"version": 1, "positions": {"B": {"x": 1, "y": 2.5}, "A": {"x": "3", "y": true}}}',
    '{"version": 1}',
    '{"version": 1, "positions": {}}',
    '{"version": 2, "positions": {}}',
    '{"positions": {}}',
    '{"version": "1", "positions": {}}',
    '[1, 2]',
    '{not json',
    '',
    '{"version": 1, "positions": []}',
    '{"version": 1, "positions": {"Edge": {"x": "a", "y": 1}}}',
    '{"version": 1, "positions": {"Edge": {"x": 1}}}',
    '{"version": 1, "positions": {"Edge": [1, 2]}}',
    '{"version": 1, "positions": {"Edge": null}}',
    '{"version": 1, "positions": {"Edge": {"x": 1e999, "y": 1}}}',
    '{"version": 1, "positions": {"Edge": {"x": null, "y": 1}}}',
    '{"version": 1, "positions": {"2": {"x": 1, "y": 1}, "10": {"x": 2, "y": 2}, "a": {"x": 3, "y": 3}}}',
    '{"version": 1, "positions": {"E": {"x": " 4.5 ", "y": "1e2"}}}',
]


def _run_parse(text):
    from diagrams_as_code.layout.sidecar import load_layout_file
    with tempfile.TemporaryDirectory() as td:
        p = os.path.join(td, "l.json")
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(text)
        try:
            res = load_layout_file(p)
        except Exception as exc:  # noqa: BLE001
            msg = str(exc).replace(p, "<file>")
            if "invalid JSON" in msg:
                msg = "<file>: invalid JSON"
            return {"error": type(exc).__name__, "message": msg}
        return {"entries": sorted([[k, F(x), F(y)] for k, (x, y) in res.items()])}


def export(ctx) -> dict:
    scenes = _handpicked()
    rnd = random.Random(20261223)
    for k in range(48):
        scenes.append(_random_scene(rnd, k))
    results = [run_scene(s) for s in scenes]
    rl = random.Random(777)
    layered = _layered_cases(rl)
    lane_scenes = [_lane_scene(rl, k) for k in range(16)]
    badge_scenes = [_badge_scene(rl, k) for k in range(16)]
    out = {
        "python": sys.version.split()[0],
        "scenes": scenes, "results": results,
        "layered": {"cases": layered, "results": [_run_layered(c) for c in layered]},
        "lanes": {"scenes": lane_scenes, "results": [_run_lanes(s) for s in lane_scenes]},
        "badges": {"scenes": badge_scenes, "results": [_run_badges(s) for s in badge_scenes]},
        "parse": {"texts": _PARSE, "results": [_run_parse(t) for t in _PARSE]},
    }
    ctx.write_json("units/layout.json", out)
    errs = sum(1 for r in results if "error" in r["runs"][0])
    return {"scenes": len(scenes), "scene_errors": errs}
