"""Constraint scenes: small setups of shapes and groups solved with ConstraintSolver.

A scene is plain JSON, so the TS tests rebuild the same setup from it:

    {"name", "strict", "elements": [{"id", "type", "label", "width", "height",
     "padding", "header_height", "ops": [...], "children": [ids]}],
     "arrange": [...], "solver": [ids in add order]}

Every float in the output is a ``repr`` string, so results compare bit for bit.
``Diagram.solve`` calls ``ConstraintSolver.solve()`` on the diagram's solver
(layout/pipeline.py); the scenes call that layer directly.
"""
from __future__ import annotations

import random
import sys

_SCENES: list[dict] = []


def scene(name, elements, solver=None, strict=True, arrange=None, solve=True):
    _SCENES.append({
        "name": name, "strict": strict, "solve": solve, "elements": elements,
        "arrange": arrange or [], "solver": solver if solver is not None else [e["id"] for e in elements],
    })


def S(id, w=120.0, h=60.0, *ops, label=None):
    return {"id": id, "type": "shape", "label": label or id.upper(), "width": w, "height": h, "ops": list(ops), "children": []}


def G(id, children=(), *ops, padding=None, header_height=None):
    e = {"id": id, "type": "group", "label": id.upper(), "ops": list(ops), "children": list(children)}
    if padding is not None:
        e["padding"] = padding
    if header_height is not None:
        e["header_height"] = header_height
    return e


def op(name, **kw):
    return {"op": name, **kw}


def at(x, y, anchor=None):
    return op("at", x=x, y=y, **({"anchor": anchor} if anchor is not None else {}))


def rel(kind, target, **kw):
    return op(kind, target=target, **kw)


def enc(v):
    from diagrams_as_code.geometry import Point, Rect
    if v is None or isinstance(v, (bool, int, str)):
        return v
    if isinstance(v, float):
        return repr(v)
    if isinstance(v, Rect):
        return [repr(v.x), repr(v.y), repr(v.width), repr(v.height)]
    if isinstance(v, Point):
        return [repr(v.x), repr(v.y)]
    if isinstance(v, (list, tuple)):
        return [enc(x) for x in v]
    if hasattr(v, "id") and hasattr(v, "bounds"):
        return {"ref": v.id}
    if hasattr(v, "value"):  # enums
        return v.value
    raise TypeError(type(v))


def constraint_dump(c):
    return [[k, enc(c[k])] for k in c]


def build_scene(sc):
    """Create the elements and apply the ops; return (by_id, order, solver)."""
    from diagrams_as_code.arrange import align, distribute
    from diagrams_as_code.constraints import ConstraintSolver
    from diagrams_as_code.elements import Constraint, Shape, SpanConstraint
    from diagrams_as_code.geometry import Rect
    from diagrams_as_code.groups import Group

    class StretchV(Shape):
        def set_length(self, n):
            self.bounds = Rect(self.bounds.x, self.bounds.y, self.bounds.width, n)

    class StretchH(Shape):
        def set_length(self, n):
            self.bounds = Rect(self.bounds.x, self.bounds.y, n, self.bounds.height)

    by_id: dict = {}
    order: list = []
    for e in sc["elements"]:
        if e["type"] == "group":
            kw = {k: e[k] for k in ("padding", "header_height") if k in e}
            el = Group(e["id"], e["label"], **kw)
        else:
            cls = {"shape": Shape, "stretch_v": StretchV, "stretch_h": StretchH}[e["type"]]
            el = cls(e["id"], e["label"], e["width"], e["height"])
        by_id[e.get("key", e["id"])] = el
        order.append(el)
    for e, el in zip(sc["elements"], order):
        for o in e["ops"]:
            kw = {k: v for k, v in o.items() if k not in ("op", "target", "other")}
            name = o["op"]
            if name in ("right_of", "left_of", "below", "above", "align_with"):
                getattr(el, name)(by_id[o["target"]], **kw)
            elif name == "inside":
                el.inside(by_id[o["target"]], **kw)
            elif name == "span":
                el.constraints.append(SpanConstraint(
                    target=by_id[o["target"]], other=by_id[o["other"]] if o.get("other") else None, **kw))
            elif name == "raw":
                d = dict(o["dict"])
                if "target" in d:
                    d["target"] = by_id[d["target"]]
                el.constraints.append(Constraint.from_dict(d))
            elif name == "translate":
                el.translate(o["dx"], o["dy"])
            elif name == "clear":
                el.clear_constraints()
            else:
                getattr(el, name)(**kw)
    for e, el in zip(sc["elements"], order):
        if e["children"]:
            el.add(*[by_id[c] for c in e["children"]])
    for a in sc["arrange"]:
        items = [by_id[i] for i in a["ids"]]
        if a["fn"] == "align":
            align(items, **{k: v for k, v in a.items() if k in ("edge",)})
        else:
            distribute(items, **{k: v for k, v in a.items() if k in ("direction", "gap", "align")})
    solver = ConstraintSolver()
    return by_id, order, solver


def run_scene(sc):
    rec = {"name": sc["name"]}
    try:
        by_id, order, solver = build_scene(sc)
        for i in sc["solver"]:
            solver.add(by_id[i])
    except Exception as e:  # noqa: BLE001
        rec["build_error"] = {"error": type(e).__name__, "message": str(e)}
        return rec
    if sc["solve"]:
        try:
            solver.solve(strict=sc["strict"])
            rec["solve"] = "ok"
        except Exception as e:  # noqa: BLE001
            rec["solve"] = {"error": type(e).__name__, "message": str(e)}
        try:
            rec["all"] = [x.id for x in solver.all_elements()]
        except Exception as e:  # noqa: BLE001
            rec["all"] = {"error": type(e).__name__, "message": str(e)}
    rec["elements"] = [{
        "id": el.id, "bounds": enc(el.bounds), "width": repr(el.width), "height": repr(el.height),
        "parent": el.parent.id if el.parent is not None else None,
        "children": [c.id for c in getattr(el, "children", [])],
        "constraints": [constraint_dump(c) for c in el.constraints],
    } for el in order]
    return rec


def _random_scene(rnd, k):
    n = rnd.randint(3, 11)
    elements = []
    ids = []
    ngroups = rnd.randint(0, 3)
    group_idx = set(rnd.sample(range(n), min(ngroups, n)))
    for i in range(n):
        eid = f"e{i}"
        ops = []
        refs = [x for x in ids]
        if i == 0 or (rnd.random() < 0.25 and not refs):
            ops.append(at(rnd.uniform(-300, 300), rnd.uniform(-300, 300),
                          rnd.choice([None, "center", "TOP_RIGHT", "bottom_center", "left_center"])))
        elif refs:
            for _ in range(rnd.choice([1, 1, 1, 2])):
                kind = rnd.choice(["right_of", "left_of", "below", "above", "align_with", "right_of", "below", "inside"])
                t = rnd.choice(refs)
                if kind == "inside":
                    shape_refs = [r for r in refs if int(r[1:]) not in group_idx]
                    t = rnd.choice(shape_refs) if shape_refs else None
                    if t is None:
                        kind = "right_of"
                        t = rnd.choice(refs)
                kw = {}
                if kind in ("right_of", "left_of"):
                    if rnd.random() < 0.8:
                        kw["margin"] = rnd.choice([rnd.uniform(0, 80), float(rnd.randint(0, 60))])
                    if rnd.random() < 0.7:
                        kw["align"] = rnd.choice(["center", "top", "bottom"])
                elif kind in ("below", "above"):
                    if rnd.random() < 0.8:
                        kw["margin"] = rnd.choice([rnd.uniform(0, 80), float(rnd.randint(0, 60))])
                    if rnd.random() < 0.7:
                        kw["align"] = rnd.choice(["center", "left", "right"])
                elif kind == "align_with":
                    if rnd.random() < 0.8:
                        kw["align"] = rnd.choice(["center", "left", "right", "top", "bottom"])
                    if rnd.random() < 0.6:
                        kw["axis"] = rnd.choice(["horizontal", "vertical", "both", "x", "y"])
                elif kind == "inside":
                    if i in group_idx:
                        kind = "right_of"
                    else:
                        if rnd.random() < 0.7:
                            kw["anchor"] = rnd.choice(["center", "top_left", "BOTTOM_RIGHT", "left_center"])
                        if rnd.random() < 0.6:
                            kw["dx"] = rnd.uniform(-20, 20)
                            kw["dy"] = rnd.uniform(-20, 20)
                if kind == "inside" and (rnd.random() < 0.0):
                    continue
                ops.append(op(kind, target=t, **kw))
                if rnd.random() < 0.15 and ops:
                    break
            if rnd.random() < 0.1:
                ops.append(at(rnd.uniform(0, 200), rnd.uniform(0, 200)))
        if i in group_idx:
            e = G(eid, [], *ops, padding=rnd.choice([None, rnd.uniform(0, 40)]),
                  header_height=rnd.choice([None, rnd.uniform(0, 50)]))
        else:
            e = S(eid, rnd.choice([100.0, 120.0, rnd.uniform(20, 200)]), rnd.choice([50.0, 60.0, rnd.uniform(10, 120)]), *ops)
        elements.append(e)
        ids.append(eid)
    # parent assignment: each non-group element may join an earlier group (no cycles possible: parent index < ... any)
    gids = [e["id"] for e in elements if e["type"] == "group"]
    taken = set()
    for g in elements:
        if g["type"] != "group":
            continue
        pool = [e["id"] for e in elements if e["id"] != g["id"] and e["id"] not in taken]
        # only add elements that are not ancestors of g (avoid cycles) -> groups after g in order only
        gi = int(g["id"][1:])
        pool = [p for p in pool if p not in gids or int(p[1:]) > gi]
        for p in rnd.sample(pool, min(len(pool), rnd.randint(0, 4))):
            g["children"].append(p)
            taken.add(p)
    roots = [e["id"] for e in elements if e["id"] not in taken]
    solver = list(roots)
    mode = rnd.random()
    if mode < 0.2:
        solver = [e["id"] for e in elements]  # everything, children included
    rnd.shuffle(solver)
    if mode > 0.85 and len(elements) > 2:
        solver = solver[: max(1, len(solver) - 1)]  # leave one out: may be unresolved
    return {"name": f"random_{k:02d}", "strict": rnd.random() < 0.8, "solve": True, "elements": elements,
            "arrange": [], "solver": solver}


def _handpicked():
    _SCENES.clear()
    # --- tests/test_constraints.py ---
    scene("absolute", [S("s1", 100.0, 50.0, at(200, 150))])
    scene("absolute_center", [S("s1", 100.0, 50.0, at(200, 150, "center"))])
    scene("absolute_string_anchor", [S("s1", 100.0, 50.0, at(100, 100, "top_right"))])
    scene("absolute_upper_anchor", [S("s1", 100.0, 50.0, at(33.3, 71.7, "BOTTOM_CENTER"))])
    scene("shape_to_shape", [
        S("s1", 100.0, 60.0, at(50, 50)),
        S("s2", 120.0, 60.0, rel("right_of", "s1", margin=30, align="center")),
        S("s3", 100.0, 60.0, rel("below", "s1", margin=40, align="left")),
    ])
    base = S("base", 100.0, 80.0, at(100, 100))
    dirs = [base]
    for kind, aligns in (("right_of", ("top", "bottom", "center")), ("left_of", ("top", "bottom", "center")),
                         ("below", ("left", "right", "center")), ("above", ("left", "right", "center"))):
        for a in aligns:
            dirs.append(S(f"{kind}_{a}", 40.0, 20.0, rel(kind, "base", margin=10, align=a)))
    scene("relative_directions", dirs)
    scene("chain_reverse_add", [
        S("s1", 100.0, 50.0, at(0, 0)),
        S("s2", 100.0, 50.0, rel("right_of", "s1", margin=10)),
        S("s3", 100.0, 50.0, rel("right_of", "s2", margin=10)),
        S("s4", 100.0, 50.0, rel("right_of", "s3", margin=10)),
    ], solver=["s4", "s3", "s2", "s1"])
    scene("cycle", [S("s1", 100.0, 50.0, rel("right_of", "s2", margin=10)),
                    S("s2", 100.0, 50.0, rel("right_of", "s1", margin=10))])
    scene("cycle_not_strict", [S("s1", 100.0, 50.0, rel("right_of", "s2", margin=10)),
                               S("s2", 100.0, 50.0, rel("right_of", "s1", margin=10))], strict=False)
    scene("missing_target", [S("s1", 100.0, 50.0), S("s2", 100.0, 50.0, rel("right_of", "s1"))], solver=["s2"])
    scene("invalid_direction", [S("s1", 100.0, 50.0, at(0, 0)),
                                S("s2", 100.0, 50.0, op("raw", dict={"type": "relative_dir", "target": "s1", "direction": "diagonal", "margin": 10, "align": "center"}))])
    scene("invalid_align", [S("s1", 100.0, 50.0, at(0, 0)),
                            S("s2", 100.0, 50.0, op("raw", dict={"type": "relative_dir", "target": "s1", "direction": "right", "margin": 10, "align": "diagonal"}))])
    scene("invalid_align_below", [S("s1", 100.0, 50.0, at(0, 0)), S("s2", 100.0, 50.0, rel("below", "s1", align="top"))])
    scene("invalid_align_above", [S("s1", 100.0, 50.0, at(0, 0)), S("s2", 100.0, 50.0, rel("above", "s1", align="middle"))])
    scene("invalid_align_left", [S("s1", 100.0, 50.0, at(0, 0)), S("s2", 100.0, 50.0, rel("left_of", "s1", align="left"))])
    scene("add_sequence", [
        S("s1", 100.0, 50.0, at(0, 0)), S("s2", 100.0, 50.0, rel("right_of", "s1")),
        S("s3", 100.0, 50.0, rel("below", "s1")), S("s4", 100.0, 50.0, rel("right_of", "s3")),
    ])
    scene("duplicate_solver_id", [S("s1", 100.0, 50.0), {**S("s1", 100.0, 50.0), "key": "s1b"}], solver=["s1", "s1b"])
    scene("align_with", [
        S("base", 100.0, 80.0, at(100, 100)),
        S("c_x", 40.0, 30.0, at(0, 200), rel("align_with", "base", align="center", axis="horizontal")),
        S("l_x", 40.0, 30.0, at(0, 250), rel("align_with", "base", align="left")),
        S("r_x", 40.0, 30.0, at(0, 300), rel("align_with", "base", align="right")),
        S("t_y", 40.0, 30.0, at(300, 0), rel("align_with", "base", align="top")),
        S("b_y", 40.0, 30.0, at(300, 0), rel("align_with", "base", align="bottom")),
        S("c_y", 40.0, 30.0, at(300, 0), rel("align_with", "base", align="center", axis="vertical")),
        S("c_both", 40.0, 30.0, at(300, 0), rel("align_with", "base", align="center", axis="both")),
        S("c_x2", 40.0, 30.0, at(0, 0), rel("align_with", "base", align="center", axis="x")),
        S("c_y2", 40.0, 30.0, at(0, 0), rel("align_with", "base", align="center", axis="y")),
    ])
    scene("align_with_bad", [S("b", 10.0, 10.0, at(0, 0)), S("a", 10.0, 10.0, rel("align_with", "b", align="nowhere"))])
    # --- tests/test_groups.py ---
    scene("group_auto_bounds", [
        G("g1", ["s1", "s2"], padding=20.0),
        S("s1", 100.0, 50.0, at(100, 100)),
        S("s2", 100.0, 50.0, rel("below", "s1", margin=30, align="left")),
    ])
    scene("group_to_group", [
        G("g1", ["s1"], padding=20.0), S("s1", 120.0, 60.0, at(50, 50)),
        G("g2", ["s2"], rel("right_of", "g1", margin=100.0), padding=20.0), S("s2", 120.0, 60.0),
    ], solver=["g1", "s1", "g2", "s2"])
    five = [G("g1", ["s1"], padding=20.0, header_height=30.0), S("s1", 100.0, 50.0, at(100, 100))]
    for gid, sid, kind, m, a in (("g2", "s2", "below", 40.0, "left"), ("g3", "s3", "right_of", 60.0, "top"),
                                 ("g4", "s4", "left_of", 50.0, "bottom"), ("g5", "s5", "above", 30.0, "right")):
        five += [G(gid, [sid], rel(kind, "g1", margin=m, align=a), padding=20.0, header_height=30.0), S(sid, 100.0, 50.0)]
    scene("group_directions", five)
    scene("group_child_translation", [
        G("g1", ["s1"], padding=25.0, header_height=35.0), S("s1", 100.0, 50.0, at(100, 100)),
        G("g2", ["s2", "s3"], rel("right_of", "g1", margin=80.0, align="top"), padding=30.0, header_height=40.0),
        S("s2", 120.0, 60.0), S("s3", 120.0, 60.0, rel("below", "s2", margin=20.0, align="left")),
    ])
    scene("nested_groups", [
        G("outer", ["inner"], at(200, 200, "top_left"), padding=40.0, header_height=50.0),
        G("inner", ["s1"], padding=20.0, header_height=30.0), S("s1", 100.0, 50.0),
    ])
    scene("auto_resolves_children", [G("g1", ["s1"], padding=20.0), S("s1", 100.0, 50.0)], solver=["g1"])
    scene("group_shape_group", [
        S("s_lead", 100.0, 50.0, at(50, 50)),
        G("g", ["s_child"], rel("right_of", "s_lead", margin=40.0, align="top"), padding=20.0, header_height=30.0),
        S("s_child", 80.0, 40.0),
        S("s_trail", 90.0, 45.0, rel("right_of", "g", margin=30.0, align="center")),
    ], solver=["s_lead", "g", "s_child", "s_trail"])
    scene("group_invalid_direction", [
        G("g1", [], at(0, 0), padding=20.0),
        G("g2", [], op("raw", dict={"type": "relative_dir", "target": "g1", "direction": "diagonal", "margin": 10.0, "align": "top"}), padding=20.0)])
    scene("group_invalid_align", [
        G("g1", [], at(0, 0), padding=20.0),
        G("g2", [], op("raw", dict={"type": "relative_dir", "target": "g1", "direction": "right", "margin": 10.0, "align": "invalid_align"}), padding=20.0)])
    scene("group_cycle", [G("g1", [], rel("right_of", "g2"), padding=20.0), G("g2", [], rel("right_of", "g1"), padding=20.0)])
    scene("group_duplicate_child_id", [G("g1", ["k1"]), G("g2", ["k2"]),
                                       {**S("clash_id", 120.0, 60.0), "key": "k1"}, {**S("clash_id", 120.0, 60.0), "key": "k2"}],
          solver=["g1", "g2"])
    scene("three_level_nesting", [
        G("root", ["mid"], at(100, 100), padding=30.0, header_height=40.0),
        G("mid", ["leaf"], padding=20.0, header_height=30.0), G("leaf", ["item"], padding=10.0, header_height=20.0),
        S("item", 60.0, 30.0)], solver=["root"])
    scene("empty_group", [G("g", [], padding=20.0, header_height=30.0)])
    scene("empty_group_absolute", [G("g", [], at(10, 20, "center"))])
    scene("group_absolute_with_children", [G("g", ["a", "b"], at(40, 60, "bottom_right")), S("a", 50.0, 20.0, at(5, 5)), S("b", 30.0, 30.0, at(90, 70))])
    scene("group_relative_and_absolute", [S("t", 60.0, 30.0, at(0, 0)), G("g", ["a"], at(300, 300), rel("right_of", "t")), S("a", 40.0, 40.0)])
    scene("group_header_zero", [G("g", ["a"], at(0, 0), padding=0.0, header_height=0.0), S("a", 33.3, 44.4)])
    # --- inside, span, arrange, misc ---
    scene("inside_center", [S("box", 200.0, 100.0, at(10, 10)), S("dot", 20.0, 20.0, op("inside", target="box"))])
    scene("inside_corner", [S("box", 200.0, 100.0, at(10, 10)),
                            S("dot", 20.0, 20.0, op("inside", target="box", anchor="top_left", dx=10, dy=10)),
                            S("dot2", 20.0, 20.0, op("inside", target="box", anchor="BOTTOM_RIGHT", dx=-5.5, dy=-2.25))])
    scene("inside_bad_anchor", [S("box", 20.0, 10.0, at(0, 0)), S("dot", 2.0, 2.0, op("inside", target="box", anchor="nope"))])
    scene("inside_nested_chain", [S("a", 300.0, 200.0, at(0, 0)), S("b", 100.0, 80.0, op("inside", target="a", anchor="top_left", dx=20, dy=20)),
                                  S("c", 10.0, 10.0, op("inside", target="b"))])
    scene("span_right", [S("a", 50.0, 40.0, at(0, 0)), S("b", 50.0, 40.0, at(100, 100)),
                         {**S("bar", 4.0, 10.0, op("span", target="a", other="b", side="right", gap=8.0)), "type": "stretch_v"}])
    scene("span_bottom", [S("a", 50.0, 40.0, at(0, 0)), S("b", 80.0, 40.0, at(100, 100)),
                          {**S("bar", 10.0, 4.0, op("span", target="a", other="b", side="bottom", gap=3.5)), "type": "stretch_h"}])
    scene("span_left_top_plain", [S("a", 50.0, 40.0, at(200, 200)),
                                  S("l", 10.0, 10.0, op("span", target="a", side="left")),
                                  S("t", 10.0, 10.0, op("span", target="a", side="top", gap=1.0))])
    scene("span_unresolved_other", [S("a", 50.0, 40.0, at(0, 0)), S("b", 5.0, 5.0), S("bar", 10.0, 10.0, op("span", target="a", other="b"))], solver=["a", "bar", "b"])
    scene("arrange_align_edges", [S(f"e{i}", 40.0 + 10 * i, 30.0 + 5 * i) for i in range(4)] + [S("ref", 10.0, 10.0, at(100, 50))],
          arrange=[{"fn": "align", "ids": ["ref", "e0", "e1"], "edge": "bottom"}, {"fn": "align", "ids": ["ref", "e2", "e3"], "edge": "middle"}])
    scene("arrange_distribute", [S("a", 50.0, 20.0, at(0, 0))] + [S(f"d{i}", 30.0 + i, 20.0) for i in range(4)],
          arrange=[{"fn": "distribute", "ids": ["a", "d0", "d1", "d2", "d3"], "direction": "below", "gap": 12.5, "align": "left"}])
    scene("arrange_distribute_default", [S("a", 50.0, 20.0, at(0, 0)), S("b", 50.0, 40.0), S("c", 20.0, 20.0)],
          arrange=[{"fn": "distribute", "ids": ["a", "b", "c"]}])
    scene("arrange_bad_edge", [S("a"), S("b")], arrange=[{"fn": "align", "ids": ["a", "b"], "edge": "diagonal"}])
    scene("arrange_bad_direction", [S("a"), S("b")], arrange=[{"fn": "distribute", "ids": ["a", "b"], "direction": "up"}])
    scene("move_to_clears", [S("a", 30.0, 30.0, at(5, 5), op("right_of", target="a"))] if False else [
        S("t", 30.0, 30.0, at(0, 0)), S("a", 30.0, 30.0, rel("right_of", "t", margin=5), op("move_to", x=100, y=100, anchor="center"))])
    scene("translate_then_solve", [S("a", 30.0, 30.0, op("translate", dx=1.5, dy=-2.5)), S("b", 30.0, 30.0, rel("below", "a"))])
    scene("unit_string_sizes", [{**S("u", "4cm", "1in", at("10mm", "12pt")), "label": "U"}, S("v", 20.0, 20.0, rel("below", "u", margin=7))])
    scene("anchor_all_names", [S(f"a{i}", 70.0, 30.0, at(100.5, 200.25, n)) for i, n in enumerate(
        ["top_left", "top_center", "top_right", "left_center", "center", "right_center", "bottom_left", "bottom_center", "bottom_right"])])
    scene("unknown_constraint_type", [S("a", 10.0, 10.0, op("raw", dict={"type": "weird", "foo": 1}))])
    scene("zero_size_chain", [S("a", 0.0, 0.0, at(1, 1)), S("b", 0.0, 0.0, rel("right_of", "a", margin=0.1)), S("c", 0.0, 0.0, rel("below", "b", margin=0.2))])
    scene("negative_margin", [S("a", 50.0, 50.0, at(0, 0)), S("b", 50.0, 50.0, rel("right_of", "a", margin=-10)), S("c", 50.0, 50.0, rel("above", "a", margin=-70))])
    scene("two_constraints_same_element", [S("a", 50.0, 50.0, at(0, 0)), S("b", 50.0, 20.0, at(300, 300)),
                                           S("c", 20.0, 20.0, rel("right_of", "a", margin=10), rel("below", "b", margin=10, align="right"))])
    scene("absolute_and_relative_shape", [S("a", 50.0, 50.0, at(0, 0)), S("c", 20.0, 20.0, at(500, 500), rel("right_of", "a", margin=10))])
    scene("self_target", [S("a", 10.0, 10.0, rel("right_of", "a"))])
    return list(_SCENES)


def export(ctx) -> dict:
    scenes = _handpicked()
    rnd = random.Random(20261222)
    for k in range(40):
        scenes.append(_random_scene(rnd, k))
    out = {"python": sys.version.split()[0], "scenes": scenes, "results": [run_scene(s) for s in scenes]}
    ctx.write_json("units/constraints.json", out)
    return {"scenes": len(scenes)}
