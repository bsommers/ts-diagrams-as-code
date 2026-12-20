"""Unit records for geometry.py: every public function and method, with edge cases and errors."""
from __future__ import annotations

import math
import random
import sys


def export(ctx) -> dict:
    from diagrams_as_code.geometry import (
        Anchor, CubicBezier, PathKind, Point, QuadraticBezier, Rect, RoutedPath, Size, UnitBasis,
        flatten, mm, pt, segment_enters, to_px,
    )

    rnd = random.Random(20261221)

    # ---- encoding: floats become repr strings so -0.0, 1e-05 etc. compare exactly ----
    def enc(v):
        if isinstance(v, bool) or v is None or isinstance(v, (int, str)):
            return v
        if isinstance(v, float):
            return repr(v)
        if isinstance(v, Point):
            return {"Point": [repr(v.x), repr(v.y)]}
        if isinstance(v, Size):
            return {"Size": [repr(v.width), repr(v.height)]}
        if isinstance(v, Rect):
            return {"Rect": [repr(v.x), repr(v.y), repr(v.width), repr(v.height)]}
        if isinstance(v, CubicBezier):
            return {"Cubic": [enc(v.p0), enc(v.c1), enc(v.c2), enc(v.p3)]}
        if isinstance(v, QuadraticBezier):
            return {"Quad": [enc(v.p0), enc(v.p1), enc(v.p2)]}
        if isinstance(v, RoutedPath):
            return {"Path": [v.kind.value, enc(list(v.points)), repr(v.corner_radius)]}
        if isinstance(v, (list, tuple)):
            return [enc(x) for x in v]
        raise TypeError(type(v))

    def call(fn):
        try:
            return {"out": enc(fn())}
        except Exception as e:  # noqa: BLE001
            return {"error": type(e).__name__, "message": str(e)}

    def P(x, y):
        return Point(float(x), float(y))

    def pj(p):  # JSON input for a point (plain floats)
        return [p.x, p.y]

    def rj(r):
        return [r.x, r.y, r.width, r.height]

    def rnd_pt(scale=300.0):
        return P(rnd.uniform(-scale, scale), rnd.uniform(-scale, scale))

    def rnd_rect():
        return Rect(rnd.uniform(-200, 200), rnd.uniform(-200, 200), rnd.uniform(0, 300), rnd.uniform(0, 300))

    out: dict = {"python": sys.version.split()[0]}

    # ---- Point ----
    pts_edge = [P(0, 0), P(-0.0, 0.0), P(1, 2), P(-3.5, 4.25), P(1e-7, -1e-7), P(1e6, -1e6), P(0.1, 0.2)]
    pts = pts_edge + [rnd_pt() for _ in range(25)]
    scalars = [0.0, 1.0, -1.0, 2.5, 0.1, 1e-3, -7.25, 1e6]
    cases = []
    for i, a in enumerate(pts):
        b = pts[(i * 7 + 3) % len(pts)]
        s = scalars[i % len(scalars)]
        cases.append({
            "a": pj(a), "b": pj(b), "s": s,
            "add": call(lambda: a + b), "sub": call(lambda: a - b),
            "mul": call(lambda: a * s), "rmul": call(lambda: s * a),
            "div": call(lambda: a / s), "distance_to": call(lambda: a.distance_to(b)),
        })
    out["point"] = cases

    # ---- Rect ----
    rects = [Rect(10.0, 20.0, 100.0, 50.0), Rect(0.0, 0.0, 0.0, 0.0), Rect(-5.0, -5.0, 0.0, 10.0),
             Rect(-100.0, -50.0, 30.5, 0.25), Rect(0.1, 0.2, 0.3, 0.4), Rect(1e6, -1e6, 1e-3, 1e3)]
    rects += [rnd_rect() for _ in range(25)]
    paddings = [0.0, 10.0, -3.5, [5.0, 15.0], [1.0, 2.0, 3.0, 4.0], [0.5, 0.25], [-1.0, -2.0, 0.1, 0.7]]
    bad_paddings = [[1.0, 2.0, 3.0], [], [1.0], [1.0, 2.0, 3.0, 4.0, 5.0], "invalid", {"top": 10.0}, None]
    cases = []
    for i, r in enumerate(rects):
        o = rects[(i * 5 + 2) % len(rects)]
        pad = paddings[i % len(paddings)]
        c = {
            "r": rj(r), "o": rj(o), "padding": pad,
            "props": [repr(r.left), repr(r.right), repr(r.top), repr(r.bottom)],
            "center": enc(r.center), "top_left": enc(r.top_left), "top_right": enc(r.top_right),
            "bottom_left": enc(r.bottom_left), "bottom_right": enc(r.bottom_right),
            "anchors": {a.value: enc(r.get_anchor(a)) for a in Anchor},
            "union": enc(r.union(o)), "union_rev": enc(o.union(r)),
            "intersects": r.intersects(o), "intersects_rev": o.intersects(r),
            "expand": call(lambda: r.expand(pad if not isinstance(pad, list) else tuple(pad))),
        }
        cases.append(c)
    out["rect"] = cases
    out["rect_expand_errors"] = [
        {"padding": p, "result": call(lambda: Rect(0.0, 0.0, 10.0, 10.0).expand(tuple(p) if isinstance(p, list) else p))}
        for p in bad_paddings
    ]
    # negative-zero and touching rectangles
    out["rect_touch"] = [
        {"r": rj(a), "o": rj(b), "intersects": a.intersects(b), "union": enc(a.union(b))}
        for a, b in [
            (Rect(0.0, 0.0, 10.0, 10.0), Rect(10.0, 0.0, 10.0, 10.0)),
            (Rect(0.0, 0.0, 10.0, 10.0), Rect(0.0, 10.0, 10.0, 10.0)),
            (Rect(0.0, 0.0, 10.0, 10.0), Rect(5.0, 5.0, 0.0, 0.0)),
            (Rect(-0.0, -0.0, 0.0, 0.0), Rect(0.0, 0.0, 0.0, 0.0)),
            (Rect(0.0, 0.0, 0.0, 0.0), Rect(-0.0, -0.0, -0.0, -0.0)),
        ]
    ]
    out["anchor_errors"] = [call(lambda: Rect(0.0, 0.0, 10.0, 10.0).get_anchor("invalid_anchor")),
                            call(lambda: Rect(0.0, 0.0, 10.0, 10.0).get_anchor(""))]
    out["anchor_values"] = {a.name: a.value for a in Anchor}
    out["path_kind_values"] = {k.name: k.value for k in PathKind}

    # ---- UnitBasis (floats and strings only: an int 0/1 would not scale in Python) ----
    sizes = [Size(1000.0, 500.0), Size(800.0, 600.0), Size(0.0, 0.0), Size(33.3, 77.7)]
    uvals = [0.0, 0.25, 0.5, 1.0, 1.5, -0.5, 150.0, 200.0, 0.1, "10%", "20%", "0%", "100%", "150%", "-5%",
             "12.5%", " 50 %", "5e1%", "1_0%", "inf%", "nan%", "0.5", "150", "1.0", " 7 ", "abc", "", "%",
             "abc%", "1__0", "1e", ".5", "5.", "+3", "-.5e1%", "Infinity", "-inf"]
    cases = []
    for si, sz in enumerate(sizes):
        ub = UnitBasis(sz)
        for i in range(len(uvals)):
            u = uvals[i]
            v = uvals[(i * 3 + si) % len(uvals)]
            cases.append({"size": [sz.width, sz.height], "u": u, "v": v,
                          "result": call(lambda: ub.to_absolute(u, v))})
    out["unit_basis"] = cases
    out["unit_basis_ctor"] = {
        "positional": enc(UnitBasis(Size(1.0, 2.0)).canvas_size),
        "keyword": enc(UnitBasis(canvas_size=Size(3.0, 4.0)).reference_size),
        "both_prefers_keyword": enc(UnitBasis(Size(1.0, 2.0), canvas_size=Size(3.0, 4.0)).reference_size),
        "none": call(lambda: UnitBasis()),
    }

    # ---- Cubic Bezier ----
    def rnd_cubic(scale=200.0):
        return CubicBezier(rnd_pt(scale), rnd_pt(scale), rnd_pt(scale), rnd_pt(scale))

    cubics = [
        CubicBezier(P(0, 0), P(10, 20), P(20, 20), P(30, 0)),
        CubicBezier(P(10, 50), P(100, 200), P(50, -100), P(200, 50)),
        CubicBezier(P(10, 20), P(10, 20), P(10, 20), P(10, 20)),            # point
        CubicBezier(P(0, 0), P(10, 10), P(20, 20), P(30, 30)),              # linear
        CubicBezier(P(0, 0), P(10, 0), P(20, 0), P(30, 0)),                 # straight horizontal
        CubicBezier(P(0, 0), P(5, 0), P(10, 0), P(100, 100)),               # asymmetric
        CubicBezier(P(0, 0), P(0, 0), P(100, 0), P(100, 0)),                # doubled controls
        CubicBezier(P(0, 0), P(100, 100), P(-100, 100), P(0, 0)),           # loop, p0 == p3
        CubicBezier(P(-50, -50), P(-40, -90), P(-10, -90), P(0, -50)),      # negative coords
        CubicBezier(P(0, 0), P(1e-5, 0), P(2e-5, 0), P(3e-5, 0)),           # tiny
        CubicBezier(P(30, 70), P(35, 45), P(45, 35), P(70, 30)),
        CubicBezier(P(30, 70), P(55, 55), P(55, 55), P(70, 30)),
        CubicBezier(P(0, 50), P(30, 50), P(70, 50), P(100, 50)),
    ]
    cubics += [rnd_cubic() for _ in range(25)]
    ts = [0.0, 1.0, 0.5, 0.3, 0.25, 0.75, 0.1, -0.5, 1.5, 1.0 / 3.0]
    ns = [-3, 0, 1, 2, 3, 5, 16, 33]
    nsamp = [-3, 0, 1, 2, 8, 16, 32, 64]
    depths = [0, -5, 1, 2, 4, 8, 100]
    test_rects = [Rect(40.0, 40.0, 20.0, 20.0), Rect(100.0, 100.0, 50.0, 50.0), Rect(50.0, 50.0, 40.0, 40.0),
                  Rect(-10.0, -10.0, 1000.0, 1000.0), Rect(0.0, 0.0, 0.0, 0.0), Rect(10.0, 10.0, 5.0, 5.0)]
    cases = []
    for i, cb in enumerate(cubics):
        c = {
            "c": [pj(cb.p0), pj(cb.c1), pj(cb.c2), pj(cb.p3)],
            "point_at": [{"t": t, "out": enc(cb.point_at(t))} for t in ts],
            "tangent_at": [{"t": t, "out": enc(cb.tangent_at(t))} for t in ts],
            "sample": [{"n": n, "out": enc(cb.sample(n))} for n in ns],
            "bbox": enc(cb.bbox()),
            "arc_length": [{"n": n, "out": enc(cb.arc_length(n))} for n in nsamp],
            "arc_length_default": enc(cb.arc_length()),
            "arc_length_midpoint": [{"n": n, "out": enc(cb.arc_length_midpoint(n))} for n in nsamp],
            "arc_length_midpoint_default": enc(cb.arc_length_midpoint()),
            "subdivide": [{"t": t, "out": call(lambda: cb.subdivide(t))} for t in ts],
            "split": [{"t": t, "out": call(lambda: cb.split(t))} for t in (0.5, 0.3, 1.5)],
            "subdivide_default": enc(cb.subdivide()),
            "intersects_rect": [
                {"rect": rj(r), "depth": d, "out": cb.intersects_rect(r, d)}
                for r in test_rects[i % 3: i % 3 + 3] for d in depths
            ],
            "intersects_rect_default": [cb.intersects_rect(r) for r in test_rects],
        }
        cases.append(c)
    out["cubic"] = cases

    # ---- Quadratic Bezier ----
    quads = [
        QuadraticBezier(P(0, 0), P(10, 20), P(30, 0)),
        QuadraticBezier(P(50, 100), P(200, -50), P(100, 150)),
        QuadraticBezier(P(0, 0), P(10, 0), P(20, 0)),
        QuadraticBezier(P(0, 0), P(0, 20), P(20, 20)),
        QuadraticBezier(P(5, 5), P(5, 5), P(5, 5)),
        QuadraticBezier(P(0, 0), P(1e-10, 5), P(0, 10)),
        QuadraticBezier(P(-30, -30), P(-10, -80), P(20, -30)),
    ]
    quads += [QuadraticBezier(rnd_pt(), rnd_pt(), rnd_pt()) for _ in range(20)]
    out["quad"] = [{
        "q": [pj(q.p0), pj(q.p1), pj(q.p2)],
        "point_at": [{"t": t, "out": enc(q.point_at(t))} for t in ts],
        "tangent_at": [{"t": t, "out": enc(q.tangent_at(t))} for t in ts],
        "sample": [{"n": n, "out": enc(q.sample(n))} for n in ns],
        "bbox": enc(q.bbox()),
        "arc_length": [{"n": n, "out": enc(q.arc_length(n))} for n in nsamp],
        "arc_length_default": enc(q.arc_length()),
    } for q in quads]

    # ---- RoutedPath ----
    def manhattan(n):
        x, y = rnd.uniform(-100, 100), rnd.uniform(-100, 100)
        res = [P(x, y)]
        for k in range(n - 1):
            if k % 2 == 0:
                x += rnd.choice([-1, 1]) * rnd.uniform(0.5, 120)
            else:
                y += rnd.choice([-1, 1]) * rnd.uniform(0.5, 120)
            res.append(P(x, y))
        return res

    polylines = [
        [], [P(5, 6)], [P(0, 0), P(100, 0)], [P(0, 0), P(100, 0), P(100, 100)],
        [P(10, 20), P(50, 20), P(50, 80)],
        [P(0, 0), P(10, 0), P(10, 100)],
        [P(0, 0), P(100, 0), P(100, 100), P(0, 100), P(0, 200)],
        [P(0, 0), P(0, 0), P(100, 0)],                               # zero-length first segment
        [P(0, 0), P(100, 0), P(100, 0), P(100, 100)],                # zero-length middle
        [P(0, 0), P(50, 0), P(100, 0)],                              # collinear
        [P(0, 0), P(100, 0), P(150, 50)],                            # diagonal turn (dot != 0)
        [P(0, 0), P(3, 0), P(3, 3), P(6, 3)],                        # short segments
        [P(0, 0), P(5, 0), P(5, 100), P(200, 100)],                  # lead-in clamps
        [P(-50, -50), P(-50, 50), P(50, 50), P(50, -50)],
        [P(0, 0), P(0, 0)],
        [P(0.1, 0.2), P(0.1, 33.333333), P(77.7, 33.333333)],
        [P(1e-5, 0), P(1e16, 0), P(1e16, 1e-7)],                     # repr exponent forms
        [P(-0.0, 0.0), P(100, -0.0), P(100, 100)],
    ]
    polylines += [manhattan(n) for n in (3, 4, 5, 6, 8, 10) for _ in range(3)]
    polylines += [[rnd_pt() for _ in range(n)] for n in (2, 3, 5, 7)]
    beziers = [
        [], [P(0, 0)], [P(0, 0), P(1, 1), P(2, 2)],
        [P(0, 100), P(30, 0), P(70, 0), P(100, 100)],
        [P(0, 0), P(10, 0), P(20, 10), P(30, 10), P(40, 10), P(50, 20), P(60, 20)],
        [P(0, 0), P(1, 1), P(2, 2), P(3, 3), P(4, 4)],               # malformed (5 points)
        [P(0, 0), P(100, 0), P(100, 100), P(0, 100), P(-100, 100), P(-100, 0), P(0, 0)],
        [P(0, 0), P(10, 10), P(20, 20), P(30, 30), P(40, 40), P(50, 50), P(60, 60), P(70, 70), P(80, 80), P(90, 90)],
        [P(0, 0), P(0, 0), P(0, 0), P(0, 0)],
    ]
    beziers += [[rnd_pt() for _ in range(n)] for n in (4, 4, 7, 7, 10, 13)]
    radii = [0.0, 2.0, 5.0, 10.0, 40.0, 1.0, -3.0]
    cases = []
    idx = 0
    for kind, groups in ((PathKind.POLYLINE, polylines), (PathKind.BEZIER_CHAIN, beziers)):
        for g in groups:
            for cr in (radii[idx % len(radii)], 0.0, 10.0):
                idx += 1
                path = RoutedPath(kind=kind, points=tuple(g), corner_radius=cr)
                cases.append({
                    "kind": kind.value, "points": [pj(p) for p in g], "corner_radius": cr,
                    "len": len(path),
                    "first": call(lambda: path[0]), "last": call(lambda: path[-1]),
                    "out_of_range": call(lambda: path[len(g)]),
                    "segments": enc(path.segments()),
                    "bbox": call(lambda: path.bbox()),
                    "translate": enc(path.translate(5.5, -10.25)),
                    "label_anchor": call(lambda: path.label_anchor()),
                    "svg_d": call(lambda: path.svg_d()),
                    "flatten": {str(s): call(lambda: flatten(path, s)) for s in (16, 1, 4, 0, -2)},
                    "flatten_default": call(lambda: flatten(path)),
                    "iter": enc(list(path)),
                })
    out["routed_path"] = cases
    a = RoutedPath(PathKind.POLYLINE, (P(0, 0), P(1, 1)))
    out["routed_path_eq"] = [
        {"name": "same", "result": a == RoutedPath(PathKind.POLYLINE, (P(0, 0), P(1, 1)))},
        {"name": "other kind", "result": a == RoutedPath(PathKind.BEZIER_CHAIN, (P(0, 0), P(1, 1)))},
        {"name": "other radius", "result": a == RoutedPath(PathKind.POLYLINE, (P(0, 0), P(1, 1)), 3.0)},
        {"name": "list", "result": a == [P(0, 0), P(1, 1)]},
        {"name": "tuple", "result": a == (P(0, 0), P(1, 1))},
        {"name": "short list", "result": a == [P(0, 0)]},
        {"name": "string", "result": a == "x"},
    ]

    # ---- segment_enters ----
    cases = []
    seg_rects = [Rect(0.0, 0.0, 100.0, 100.0), Rect(50.0, 50.0, 40.0, 40.0), Rect(-20.0, -20.0, 10.0, 10.0),
                 Rect(0.0, 0.0, 2.0, 2.0), Rect(0.0, 0.0, 1.5, 100.0), Rect(5.0, 5.0, 0.0, 0.0)]
    fixed = [
        (P(-10, 50), P(110, 50)), (P(50, -10), P(50, 110)), (P(1, 50), P(99, 50)), (P(0, 0), P(0, 0)),
        (P(50, 50), P(50, 50)), (P(-10, -10), P(120, 120)), (P(0, 0), P(100, 0)), (P(1.0, 0), P(1.0, 100)),
        (P(-5, 20), P(-5, 80)), (P(30, 30), P(60, 60)), (P(200, 200), P(300, 300)),
    ]
    segs = fixed + [(rnd_pt(150), rnd_pt(150)) for _ in range(40)]
    for i, (sa, sb) in enumerate(segs):
        for r in seg_rects[i % 3: i % 3 + 3]:
            for inset in (1.0, 0.0, 5.0, -2.0, 0.5):
                cases.append({"a": pj(sa), "b": pj(sb), "r": rj(r), "inset": inset,
                              "out": segment_enters(sa, sb, r, inset)})
            cases.append({"a": pj(sa), "b": pj(sb), "r": rj(r), "inset": None, "out": segment_enters(sa, sb, r)})
    out["segment_enters"] = cases

    # ---- units ----
    vals = [
        {"t": "float", "v": 12.0}, {"t": "float", "v": 0.0}, {"t": "float", "v": -3.5}, {"t": "float", "v": 1e-7},
        {"t": "str", "v": "10mm"}, {"t": "str", "v": "12pt"}, {"t": "str", "v": "1in"},
        {"t": "str", "v": "2.54cm"}, {"t": "str", "v": "6pc"}, {"t": "str", "v": "5px"},
        {"t": "str", "v": " 7 PX "}, {"t": "str", "v": "1_0mm"}, {"t": "str", "v": "1e2pt"},
        {"t": "str", "v": "12 pt"}, {"t": "str", "v": "-3.5MM"}, {"t": "str", "v": "42"}, {"t": "str", "v": " 42 "},
        {"t": "str", "v": ".5in"}, {"t": "str", "v": "5.cm"}, {"t": "str", "v": "inf"}, {"t": "str", "v": "-infpx"},
        {"t": "str", "v": "nan"}, {"t": "str", "v": "abc"}, {"t": "str", "v": ""}, {"t": "str", "v": "mm"},
        {"t": "str", "v": "12xx"}, {"t": "str", "v": "1e"}, {"t": "str", "v": "1 0mm"}, {"t": "str", "v": "it's"},
        {"t": "str", "v": "10 mm mm"}, {"t": "str", "v": "0x10"}, {"t": "str", "v": "1__0pt"},
        {"t": "bool", "v": True}, {"t": "bool", "v": False}, {"t": "none", "v": None}, {"t": "list", "v": [1.0]},
    ]
    for _ in range(40):
        x = round(rnd.uniform(-500, 500), rnd.randint(0, 4))
        vals.append({"t": "str", "v": f"{x}{rnd.choice(['px', 'pt', 'pc', 'mm', 'cm', 'in', 'PT', ' mm'])}"})

    def pyval(e):
        return e["v"]

    out["to_px"] = [{"in": e, "result": call(lambda: to_px(pyval(e)))} for e in vals]
    mvals = [0.0, 1.0, -1.0, 10.0, 12.0, 0.1, 25.4, 72.0, 1e-3, 123.456] + [rnd.uniform(-200, 200) for _ in range(40)]
    out["mm_pt"] = [{"v": v, "mm": repr(mm(v)), "pt": repr(pt(v))} for v in mvals]
    ctx.write_json("units/geometry.json", out)
    return {k: len(v) for k, v in out.items() if isinstance(v, list)}
