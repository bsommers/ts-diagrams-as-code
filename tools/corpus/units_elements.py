"""Records for elements.py, groups.py and arrange.py: construction, defaults, metadata order,
anchors, constraint objects, placement methods, grouping and errors.

Constructor cases are ``{"cls", "pos": [...], "kw": [[key, value], ...]}``. ``kw`` is an
ordered pair list: keys other than the class's known parameters are metadata extras and their
order matters. Floats in results are ``repr`` strings; Python ints stay JSON ints.
"""
from __future__ import annotations

import sys

from units_constraints import enc, run_scene, S, G, at, rel, op, scene, _SCENES, constraint_dump


def _attempt(fn):
    try:
        return {"ok": fn()}
    except Exception as e:  # noqa: BLE001
        return {"error": type(e).__name__, "message": str(e)}


def _meta(v):
    # metadata values in the corpus are str, bool, None, ints and non-integer floats
    return enc(v)


def snapshot(el):
    from diagrams_as_code.elements import Junction, Shape
    from diagrams_as_code.groups import Group
    d = {
        "cls": type(el).__name__, "id": el.id, "label": el.label, "width": repr(el.width), "height": repr(el.height),
        "bounds": enc(el.bounds), "z": repr(el.z), "obstacle": el.obstacle, "annotation": el.annotation,
        "floating": el.floating, "self_placed": getattr(el, "self_placed", False), "explicit_id": el.explicit_id,
        "parent": None if el.parent is None else el.parent.id,
        "metadata": [[k, _meta(v)] for k, v in el.metadata.items()],
        "constraints": [constraint_dump(c) for c in el.constraints],
        "style": None if el.style is None else {k: v for k, v in vars(el.style).items() if v is not None},
    }
    if isinstance(el, Shape):
        d.update(kind=el.kind, icon=el.icon, label_position=el.label_position, fit_label=el.fit_label,
                 children=[c.id for c in el.children])
    if isinstance(el, Junction):
        d.update(dot=el.dot, radius=repr(el.radius))
    if isinstance(el, Group):
        d.update(padding=repr(el.padding), header_height=repr(el.header_height), is_auto_sized=el.is_auto_sized,
                 layout_mode=el.layout_mode, child_style=None if el.child_style is None else {k: v for k, v in vars(el.child_style).items() if v is not None},
                 children=[c.id for c in el.children])
    return d


def export(ctx) -> dict:
    from diagrams_as_code import arrange as A
    from diagrams_as_code.elements import (
        AbsoluteConstraint, AlignConstraint, AnchorRef, Constraint, Element, InsideConstraint, Junction,
        RelativeConstraint, Shape, SpanConstraint, constraint_targets, side_name, to_constraint)
    from diagrams_as_code.geometry import Anchor, Rect
    from diagrams_as_code.groups import Group
    from diagrams_as_code.style import Style

    out: dict = {"python": sys.version.split()[0]}

    # ---- construction -------------------------------------------------------------------
    classes = {"Element": Element, "Shape": Shape, "Junction": Junction, "Group": Group}

    def build(case):
        kw = {}
        for k, v in case["kw"]:
            if isinstance(v, dict) and "style" in v:
                v = Style(**v["style"])
            kw[k] = v
        return classes[case["cls"]](*case["pos"], **kw)

    cases = [
        ("Element", ["e", "E"], []),
        ("Element", ["el1", "Base Element"], [["width", 150], ["height", 80], ["metadata", {"tag": "demo"}]]),
        ("Element", ["e", "E", 10, 20], [["z", 3], ["obstacle", False]]),
        ("Element", ["e", "E"], [["obstacle", True], ["z", -1.5]]),
        ("Element", ["e", "E", "4cm", "1in"], []),
        ("Element", ["e", "E"], [["width", "12pt"], ["height", "10mm"]]),
        ("Element", ["e", "E"], [["width", "abc"]]),
        ("Element", ["e", "E"], [["width", True]]),
        ("Element", ["e", "E"], [["metadata", {"b": 1, "a": 2}], ["zeta", "last"], ["alpha", "first"], ["a", 99]]),
        ("Element", ["e", "E"], [["fill", "blue"], ["cpu", "2 vCPU"], ["ratio", 2.5], ["flag", True], ["none", None]]),
        ("Element", ["e", "E"], [["style", {"style": {"fill": "#fff", "stroke_width": 2.0}}]]),
        ("Element", ["e", "E"], [["style", {"style": {"opacity": 2.0}}]]),
        ("Shape", ["s1", "Default Shape"], []),
        ("Shape", ["db", "DB"], [["icon", "database"], ["engine", "PostgreSQL"]]),
        ("Shape", ["db", "DB", 100, 50, "cylinder", "db"], []),
        ("Shape", ["db", "DB"], [["kind", "cylinder"], ["label_position", "below"], ["fit_label", False]]),
        ("Shape", ["db", "DB"], [["fit_label", True], ["width", 77.5]]),
        ("Shape", ["x", "X"], [["tier", "web"], ["metadata", {"tier": "db", "zone": "a"}], ["replicas", 3], ["zone", "b"]]),
        ("Shape", ["x", "X"], [["fill", "red"], ["text_color", "#111"], ["font_size", 14]]),
        ("Shape", ["x", "X"], [["z", 7], ["obstacle", False], ["note", "n"]]),
        ("Junction", [], []),
        ("Junction", ["j", 10, 20.5], []),
        ("Junction", ["j", "1cm", "2mm"], [["dot", True], ["radius", 4]]),
        ("Junction", ["j"], [["dot", True], ["style", {"style": {"fill": "#abc"}}], ["label_text", "x"]]),
        ("Junction", ["j", 1, 2], [["metadata", {"k": "v"}], ["z", 2]]),
        ("Group", ["g1", "Edge Factory"], [["metadata", {"tier": "edge"}]]),
        ("Group", ["g", "G", 20, 30], []),
        ("Group", ["g", "G"], [["padding", 10], ["header_height", 0]]),
        ("Group", ["g", "G"], [["style", {"style": {"fill": "#eee"}}], ["child_style", {"style": {"stroke": "#000"}}]]),
        ("Group", ["g", "G"], [["bogus", 1]]),
        ("Group", ["g", "G"], [["width", 10]]),
    ]
    out["construct"] = [{"cls": c, "pos": p, "kw": kw, "result": _attempt(lambda c=c, p=p, kw=kw: snapshot(build({"cls": c, "pos": p, "kw": kw})))}
                        for c, p, kw in cases]

    # ---- anchors ------------------------------------------------------------------------
    rects = [[0.0, 0.0, 120.0, 60.0], [10.5, -20.25, 33.3, 77.7], [100.0, 100.0, 0.0, 0.0], [-50.1, 3.3, 200.2, 0.1]]
    sides = ["left", "right", "top", "bottom", "north", "south", "east", "west", "n", "s", "e", "w", "LEFT", "Top", "East",
             "N", "up", "", "center", "middle", " left"]
    fracs = [None, 0.0, 1.0, 0.25, 0.5, 0.1, 0.9999999, 1.0000001, -0.1, 1.5, 0.333333333333]
    anchors = []
    for r in rects[:2]:
        for sd in sides:
            for fr in (fracs[:5] if sd in ("left", "top", "up", "LEFT", "n", "x") else [None]):
                anchors.append((r, sd, fr))
    for r in rects:
        for fr in fracs:
            anchors.append((r, "right", fr))
            anchors.append((r, "bottom", fr))
    arec = []
    for r, sd, fr in anchors:
        def mk(r=r, sd=sd, fr=fr):
            el = Element("a", "A", r[2], r[3])
            el.bounds = Rect(*r)
            ref = el.anchor(sd) if fr is None else el.anchor(sd, fr)
            return {"side": ref.side, "fraction": repr(ref.fraction), "point": enc(ref.point)}
        arec.append({"bounds": r, "side": sd, "fraction": fr, "result": _attempt(mk)})
    out["anchors"] = arec
    out["side_name"] = [{"in": s, "result": _attempt(lambda s=s: side_name(s))} for s in sides]

    # ---- constraint objects -------------------------------------------------------------
    t = Shape("t1", "T")
    objs = {
        "absolute": lambda: AbsoluteConstraint(100.0, 50.0, anchor=Anchor.CENTER),
        "absolute_default": lambda: AbsoluteConstraint(),
        "absolute_source": lambda: AbsoluteConstraint(1.0, 2.0, _layout_source="auto", _auto_layout=True),
        "relative": lambda: RelativeConstraint(target=t, direction="right", margin=30.0, align="top"),
        "relative_default": lambda: RelativeConstraint(),
        "relative_auto": lambda: RelativeConstraint(target=t, _auto_layout=True),
        "align": lambda: AlignConstraint(target=t, align="center", axis="horizontal"),
        "inside": lambda: InsideConstraint(target=t, anchor="top_left", dx=1.5, dy=-2.0),
        "span": lambda: SpanConstraint(target=t, other=None, side="left", gap=3.0),
        "span_other": lambda: SpanConstraint(target=t, other=t),
        "base": lambda: Constraint(type="custom", foo=1, bar="x", none=None),
        "base_default": lambda: Constraint(),
    }
    crec = {}
    for name, fn in objs.items():
        c = fn()
        keys = list(c)
        crec[name] = {
            "keys": keys, "len": len(c), "dict": [[k, enc(c[k])] for k in keys], "type": c.type,
            "has": {k: (k in c) for k in ["type", "x", "target", "_source", "_layout_source", "_auto_layout", "other", "foo", "nope"]},
            "get": {k: enc(c.get(k, "DFLT")) for k in ["type", "x", "target", "_source", "other", "foo", "nope"]},
            "targets": _attempt(lambda c=c: [x.id for x in constraint_targets(c)]),
            "getitem_missing": _attempt(lambda c=c: c["nope"]),
            "copy_equal": c.copy() == c,
            "to_dict_keys": list(c.to_dict()),
        }
    out["constraint_objects"] = crec

    def roundtrip(d):
        d = dict(d)
        if "target" in d:
            d["target"] = t
        def run():
            c = to_constraint(d)
            return {"cls": type(c).__name__, "dict": [[k, enc(c[k])] for k in c]}
        return run

    dicts = [
        {"type": "absolute", "x": 10.0, "y": 20.0, "anchor": "top_left"},
        {"type": "absolute", "x": 1, "y": 2},
        {"type": "absolute", "x": 1.0},
        {"type": "absolute", "x": 1.0, "y": 2.0, "_source": "auto"},
        {"type": "absolute", "x": 1.0, "y": 2.0, "_layout_source": "L", "_source": "S", "_auto_layout": 1},
        {"type": "relative_dir", "target": 1, "direction": "below", "margin": 15.0, "align": "center"},
        {"type": "relative_dir", "target": 1, "direction": "below"},
        {"type": "relative_dir", "direction": "below"},
        {"type": "align", "target": 1, "align": "left", "axis": "horizontal"},
        {"type": "align", "target": 1},
        {"type": "inside", "target": 1},
        {"type": "inside", "target": 1, "anchor": "center", "dx": 2, "dy": 3.5},
        {"type": "span", "target": 1},
        {"type": "span", "target": 1, "other": 1, "side": "top", "gap": 2},
        {"type": "weird", "a": 1, "b": None, "_auto_layout": True},
        {"foo": 1},
        {"type": None, "foo": 1},
    ]
    out["to_constraint"] = [{"in": [[k, "TARGET" if k == "target" else v] for k, v in d.items()], "result": _attempt(roundtrip(d))} for d in dicts]
    out["to_constraint_errors"] = [_attempt(lambda: to_constraint(5)), _attempt(lambda: to_constraint("x")), _attempt(lambda: to_constraint(None))]

    def mutate():
        c = AbsoluteConstraint(100.0, 50.0, anchor=Anchor.CENTER)
        steps = []
        def snap(label):
            steps.append([label, [k for k in c], "_source" in c, enc(c.get("_source")), c._auto_layout])
        snap("init")
        c["_source"] = "auto"; snap("set_source")
        c["_layout_source"] = "x"; snap("set_layout_source")
        c._source = None; snap("none_source")
        c["_auto_layout"] = 5; snap("set_auto")
        del c["_auto_layout"]; snap("del_auto")
        c["x"] = 7.5; snap("set_x")
        del c["x"]; snap("del_x")
        c["extra"] = "e"; snap("set_extra")
        try:
            del c["nope"]
        except KeyError as e:
            steps.append(["del_missing", "KeyError", str(e)])
        return steps
    out["constraint_mutation"] = mutate()
    # equality against mappings (an Align constraint: Anchor enums never equal their plain strings in Python)
    c = AlignConstraint(target=t, align="left", axis="x", _layout_source="s")
    base = {"type": "align", "target": t, "align": "left", "axis": "x", "_layout_source": "s"}
    out["constraint_eq"] = [
        {"label": "with_source_alias", "result": c == {**base, "_source": "s"}},
        {"label": "source_alias_skipped", "result": c == base},
        {"label": "different", "result": c == {"type": "align", "target": t}},
        {"label": "missing_source", "result": c == {k: v for k, v in base.items() if k != "_layout_source"}},
        {"label": "non_mapping", "result": c == 5},
    ]

    # ---- placement methods ---------------------------------------------------------------
    def place(cls, ops):
        def run():
            t0 = Shape("t0", "T", 100.0, 50.0)
            t0.bounds = Rect(10.0, 20.0, 100.0, 50.0)
            el = cls("p", "P", 40.0, 20.0) if cls is Shape else Group("p", "P")
            for name, args, kw in ops:
                args = [t0 if a == "@t0" else a for a in args]
                getattr(el, name)(*args, **kw)
            return {"bounds": enc(el.bounds), "constraints": [constraint_dump(c) for c in el.constraints],
                    "children": [c.id for c in getattr(el, "children", [])]}
        return run

    place_cases = []
    P_ = place_cases.append
    for cls in (Shape, Group):
        cn = cls.__name__
        for nm in ("right_of", "left_of", "below", "above"):
            P_((cn, [[nm, ["@t0"], {}]]))
            P_((cn, [[nm, ["@t0"], {"margin": 7}]]))
            P_((cn, [[nm, ["@t0", 3.5], {}]]))
            P_((cn, [[nm, ["@t0", 3.5, "left"], {}]]))
            P_((cn, [[nm, ["@t0"], {"margin": 1, "align": "bottom"}]]))
            P_((cn, [[nm, ["@t0"], {"align": "right"}]]))
        P_((cn, [["align_with", ["@t0"], {}]]))
        P_((cn, [["align_with", ["@t0", "left"], {}]]))
        P_((cn, [["align_with", ["@t0"], {"align": "top", "axis": "vertical"}]]))
        P_((cn, [["align_with", ["@t0", "center", "both"], {}]]))
        for anchor in (None, "center", "TOP_RIGHT", "bottom_center", "Left_Center", "bogus", "right_center", "bottom_left", "top_center"):
            kw = {} if anchor is None else {"anchor": anchor}
            P_((cn, [["at", [33.3, 44.4], kw]]))
        P_((cn, [["at", [10, 20], {}], ["at", [30, 40], {"anchor": "center"}]]))
        P_((cn, [["right_of", ["@t0"], {}], ["move_to", [5, 6], {}]]))
        P_((cn, [["right_of", ["@t0"], {}], ["move_to", [5, 6], {"anchor": "bottom_right"}]]))
        P_((cn, [["translate", [1.5, -2.25], {}], ["translate", [0.1, 0.2], {}]]))
        P_((cn, [["right_of", ["@t0"], {}], ["clear_constraints", [], {}]]))
    P_(("Shape", [["at", ["12pt", "1cm"], {}]]))
    P_(("Shape", [["at", ["bad", 1], {}]]))
    out["placement"] = [{"cls": c, "ops": ops, "result": _attempt(place({"Shape": Shape, "Group": Group}[c], ops))} for c, ops in place_cases]

    # ---- shape inside / clone -------------------------------------------------------------
    def inside_case(kind):
        def run():
            a = Shape("a", "A", 200.0, 100.0)
            a.bounds = Rect(10.0, 10.0, 200.0, 100.0)
            b = Shape("b", "B", 20.0, 20.0)
            c = Shape("c", "C", 10.0, 10.0)
            g = Group("g", "G")
            if kind == "center":
                b.inside(a)
            elif kind == "corner":
                b.inside(a, "top_left", 10, 10)
            elif kind == "kw":
                b.inside(a, anchor="BOTTOM_RIGHT", dx="1cm", dy=-3)
            elif kind == "self":
                a.inside(a)
            elif kind == "cycle":
                b.inside(a); a.inside(b)
            elif kind == "cycle3":
                b.inside(a); c.inside(b); a.inside(c)
            elif kind == "group":
                b.inside(g)
            elif kind == "reparent":
                b.inside(a); b.inside(c)
            elif kind == "translate":
                b.inside(a); c.inside(b); a.translate(5.5, 6.5)
            return {"a": enc(a.bounds), "b": enc(b.bounds), "c": enc(c.bounds), "a_children": [x.id for x in a.children],
                    "c_children": [x.id for x in c.children], "b_parent": None if b.parent is None else b.parent.id,
                    "b_constraints": [constraint_dump(x) for x in b.constraints]}
        return run
    out["inside"] = [{"kind": k, "result": _attempt(inside_case(k))} for k in
                     ["center", "corner", "kw", "self", "cycle", "cycle3", "group", "reparent", "translate"]]

    def clone_case(args, kw):
        def run():
            tpl = Shape("tpl_drive", "VFD Inverter", width=140, height=70, kind="cylinder", icon="cpu",
                        metadata={"voltage": "480V", "bus": "Modbus"}, vendor="abb", z=4, obstacle=False)
            tpl.at(10, 10)
            kw2 = {k: ({"style": None} if False else v) for k, v in kw}
            if "style" in kw2:
                kw2["style"] = Style(**kw2["style"]["style"])
            cl = tpl.clone(*args, **kw2)
            return snapshot(cl)
        return run
    clone_cases = [
        ([], []), (["vfd_1"], [["label", "Pump VFD 1"]]), ([], [["metadata", {"voltage": "240V"}]]),
        (["c"], [["width", 10], ["height", "2cm"], ["kind", "box"], ["icon", None]]),
        ([], [["id", "via_kw"]]), (["a"], [["id", "ignored"]]), ([""], [["id", "fallback"]]),
        (["c"], [["fill", "red"], ["vendor", "zed"], ["extra", 1]]),
        (["c"], [["label_position", "above"], ["fit_label", False]]),
        (["c"], [["style", {"style": {"fill": "#123"}}], ["z", 9]]),
        (["c"], [["obstacle", True]]),
        (["c"], [["metadata", {"new": 1, "bus": "CAN"}], ["bus2", "x"]]),
    ]
    out["clone"] = [{"pos": a, "kw": kw, "result": _attempt(clone_case(a, kw))} for a, kw in clone_cases]

    # ---- groups ---------------------------------------------------------------------------
    def group_case(name):
        def run():
            g = Group("g1", "Factory", padding=20.0, header_height=30.0)
            s1, s2, s3 = Shape("s1", "A", 100.0, 50.0), Shape("s2", "B", 100.0, 50.0), Shape("s3", "C")
            r = {}
            if name == "add":
                ret = g.add(s1, s2); r["ret_self"] = ret is g
                g.add(s1); g.add([s3]); g.add((s2,))
                r["children"] = [c.id for c in g.children]
            elif name == "add_invalid":
                g.add("not an element")
            elif name == "add_invalid_seq":
                g.add([123])
            elif name == "add_none":
                g.add(None)
            elif name == "self":
                g.add(g)
            elif name == "cycle":
                a, b, c = Group("a", "A"), Group("b", "B"), Group("c", "C")
                a.add(b); b.add(c); c.add(a)
            elif name == "reparent":
                g2 = Group("g2", "G2"); g.add(s1); g2.add(s1)
                r["g"] = [c.id for c in g.children]; r["g2"] = [c.id for c in g2.children]; r["parent"] = s1.parent.id
            elif name == "bounds_single":
                s1.bounds = Rect(50.0, 40.0, 100.0, 50.0); g.add(s1); r["ret"] = enc(g.calculate_bounds())
            elif name == "bounds_multi":
                s1.bounds = Rect(50.3, 40.7, 100.0, 50.0); s2.bounds = Rect(-10.1, 200.2, 33.3, 11.1)
                g.add(s1, s2); r["ret"] = enc(g.calculate_bounds()); r["auto"] = enc(g.auto_bounds())
            elif name == "bounds_empty":
                r["ret"] = enc(g.calculate_bounds())
            elif name == "bounds_fixed":
                g.bounds = Rect(50.0, 50.0, 300.0, 200.0); g.is_auto_sized = False; g.add(s1)
                r["ret"] = enc(g.calculate_bounds())
            elif name == "translate":
                s1.bounds = Rect(1.0, 2.0, 100.0, 50.0); g.add(s1); g.translate(1.5, 2.5)
                r["g"] = enc(g.bounds); r["s1"] = enc(s1.bounds)
            elif name == "nested_translate":
                inner = Group("in", "In"); inner.add(s1); g.add(inner); g.translate(10.0, 20.0)
                r["inner"] = enc(inner.bounds); r["s1"] = enc(s1.bounds)
            r["snapshot"] = snapshot(g)
            return r
        return run
    names = ["add", "add_invalid", "add_invalid_seq", "add_none", "self", "cycle", "reparent", "bounds_single", "bounds_multi",
             "bounds_empty", "bounds_fixed", "translate", "nested_translate"]
    out["groups"] = [{"name": n, "result": _attempt(group_case(n))} for n in names]
    def flow_err():
        g = Group("g", "G"); g.flow("nonexistent_mode")
    out["group_flow_unknown"] = _attempt(lambda: __import__("diagrams_as_code.groups", fromlist=["x"]).get_group_layout_engine("nonexistent_mode"))

    # ---- arrange ---------------------------------------------------------------------------
    def arrange_case(fn, *a, **kw):
        def run():
            els = [Shape(f"e{i}", "E", 10.0 + i, 10.0) for i in range(4)]
            res = getattr(A, fn)(els, *a, **kw) if fn != "snap" else None
            return {"same": [x.id for x in res] if res is not None else None,
                    "constraints": [[constraint_dump(c) for c in e.constraints] for e in els]}
        return run
    arr = []
    for e in ["left", "right", "center", "top", "bottom", "middle", "diagonal", "", "LEFT"]:
        arr.append({"fn": "align", "args": [e], "result": _attempt(arrange_case("align", e))})
    arr.append({"fn": "align", "args": [], "result": _attempt(arrange_case("align"))})
    for d in ["right", "left", "below", "above", "up"]:
        for gap, al in ((40.0, "center"), (12.5, "top"), ("1cm", None), (0, "left")):
            arr.append({"fn": "distribute", "args": [d, gap, al], "result": _attempt(arrange_case("distribute", d, gap, al))})
    arr.append({"fn": "distribute", "args": [], "result": _attempt(arrange_case("distribute"))})
    out["arrange"] = arr
    out["snap"] = [{"value": v, "grid": g, "result": repr(A.snap(v, g))} for v, g in
                   [(7.0, 5.0), (12.5, 5.0), (2.5, 5.0), (7.5, 5.0), (-2.5, 5.0), (-7.4, 5.0), (0.0, 8.0), (13.3, 0.0), (13.3, -4.0),
                    (100.123, 0.1), (1e9 + 0.5, 3.0), (-0.2, 10.0), (0.49999999999999994, 1.0), (3.5, 1.0), (4.5, 1.0), (-3.5, 2.0)]]

    # ---- element scenes without a solve (bounds after placement calls) -----------------------
    _SCENES.clear()
    scene("at_only", [S("a", 100.0, 50.0, at(10.5, 20.5, "center")), S("b", 30.0, 30.0, at(1, 2, "BOTTOM_RIGHT"), op("move_to", x=7, y=8))], solve=False)
    scene("group_children_translate", [G("g", ["a", "b"]), S("a", 10.0, 10.0, at(5, 5)), S("b", 10.0, 10.0, at(50, 5)), ], solve=False)
    scene("inside_registers", [S("box", 100.0, 100.0), S("dot", 10.0, 10.0, op("inside", target="box", anchor="top_left", dx=4))], solve=False)
    out["scenes_no_solve"] = {"scenes": list(_SCENES), "results": [run_scene(s) for s in _SCENES]}
    _SCENES.clear()

    ctx.write_json("units/elements.json", out)
    return {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in out.items() if k != "python"}
