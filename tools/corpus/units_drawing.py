"""Unit records for drawing.py: path builders, parse_path, arcs, arrowheads, items."""
from __future__ import annotations

import math
import random


def export(ctx) -> dict:
    from diagrams_as_code import drawing as D
    from diagrams_as_code.geometry import Point, Rect
    from diagrams_as_code.text import TextStyle, layout

    rnd = random.Random(20261222)

    def R(x):
        return repr(float(x))

    def cmds(cs):
        return [[c[0]] + [R(v) for v in c[1:]] for c in cs]

    def rect_enc(r):
        return [R(r.x), R(r.y), R(r.width), R(r.height)]

    def call(fn, enc=lambda v: v):
        try:
            return {"out": enc(fn())}
        except Exception as e:  # noqa: BLE001
            msg = e.args[0] if isinstance(e, KeyError) else str(e)
            return {"error": type(e).__name__, "message": msg}

    def fl(v):  # random float of mixed magnitude, with some exact integers and zeros
        k = rnd.random()
        if k < 0.1:
            return 0.0
        if k < 0.2:
            return float(rnd.randint(-50, 50))
        if k < 0.25:
            return -0.0
        return rnd.uniform(-300, 300)

    out: dict = {}

    # ---- polyline / rect / ellipse / translate / transform / svg_d ----
    pts_cases = [[], [(0.0, 0.0)], [(0.0, 0.0), (10.0, 0.0)], [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0)],
                 [(-0.0, 1.5), (2.25, -3.0)]]
    for _ in range(10):
        pts_cases.append([(fl(0), fl(0)) for _ in range(rnd.randint(1, 7))])
    out["polyline"] = []
    for pts in pts_cases:
        for closed in (False, True):
            r = D.polyline(pts, closed)
            out["polyline"].append({"points": [list(p) for p in pts], "closed": closed, "out": cmds(r),
                                    "d": D.svg_d(r)})
    # Point objects give the same result as tuples
    out["polyline_points"] = [{"points": [[1.5, 2.5], [3.0, -4.0]],
                               "out": cmds(D.polyline([Point(1.5, 2.5), Point(3.0, -4.0)], True))}]

    out["rect"] = []
    for _ in range(14):
        a = [fl(0), fl(0), abs(fl(0)), abs(fl(0))]
        out["rect"].append({"args": a, "out": cmds(D.rect(*a)), "d": D.svg_d(D.rect(*a))})
    out["rect"].append({"args": [0.0, 0.0, 0.0, 0.0], "out": cmds(D.rect(0.0, 0.0, 0.0, 0.0)),
                        "d": D.svg_d(D.rect(0.0, 0.0, 0.0, 0.0))})

    out["ellipse"] = []
    for _ in range(14):
        a = [fl(0), fl(0), abs(fl(0)), abs(fl(0))]
        out["ellipse"].append({"args": a, "ry": True, "out": cmds(D.ellipse(*a))})
        out["ellipse"].append({"args": a[:3], "ry": False, "out": cmds(D.ellipse(*a[:3]))})
    out["ellipse"].append({"args": [50.0, 40.0, 30.0, 10.0], "ry": True, "out": cmds(D.ellipse(50, 40, 30, 10)),
                           "d": D.svg_d(D.ellipse(50, 40, 30, 10))})

    base_paths = [D.rect(0.0, 0.0, 10.0, 5.0), D.ellipse(5.0, 5.0, 4.0, 2.0), D.polyline([(1, 2), (3, 4)]), ()]
    out["translate"] = []
    out["transform"] = []
    for bp in base_paths:
        for _ in range(4):
            dx, dy = fl(0), fl(0)
            out["translate"].append({"in": cmds(bp), "args": [dx, dy], "out": cmds(D.translate(bp, dx, dy))})
            sx, sy = fl(0), fl(0)
            out["transform"].append({"in": cmds(bp), "args": [sx, sy, dx, dy],
                                     "out": cmds(D.transform(bp, sx, sy, dx, dy))})

    out["svg_d"] = [{"in": cmds(c), "out": D.svg_d(c)} for c in
                    [(), (("Z",),), (("M", 1.0, 2.0),), (("M", 1e-7, 1e16), ("L", 1e22, -1e-5), ("Z",)),
                     (("M", 0.1, 0.2), ("C", 1.0, 2.0, 3.0, 4.0, 5.0, 6.0))]]

    # ---- commands_bbox ----
    out["commands_bbox"] = []
    bbox_in = [(), (("Z",),), (("M", 1.0, 2.0),), (("L", 3.0, 4.0),),
               (("M", 0.0, 0.0), ("C", 0.0, 50.0, 100.0, 50.0, 100.0, 0.0)),
               (("M", 0.0, 0.0), ("L", 10.0, 0.0), ("Z",), ("L", 0.0, 5.0))]
    bbox_in += [tuple(D.ellipse(*[abs(fl(0)) + 1 for _ in range(3)])) for _ in range(6)]
    for _ in range(14):
        c = [("M", fl(0), fl(0))]
        for _ in range(rnd.randint(1, 5)):
            t = rnd.choice("LCCZ")
            if t == "L":
                c.append(("L", fl(0), fl(0)))
            elif t == "C":
                c.append(("C", *[fl(0) for _ in range(6)]))
            else:
                c.append(("Z",))
        bbox_in.append(tuple(c))
    for c in bbox_in:
        out["commands_bbox"].append({"in": cmds(c), "out": rect_enc(D.commands_bbox(c)),
                                     "item": rect_enc(D.PathItem(c).bbox())})

    # ---- hatch_segments ----
    out["hatch"] = []
    polys = [[(0.0, 0.0), (100.0, 0.0), (100.0, 60.0), (0.0, 60.0)],
             [(0.0, 0.0), (80.0, 10.0), (40.0, 90.0)],
             [(0.0, 0.0), (50.0, 0.0), (50.0, 50.0), (25.0, 20.0), (0.0, 50.0)],
             [(0.0, 0.0), (10.0, 10.0)], []]
    polys += [[(fl(0), fl(0)) for _ in range(rnd.randint(3, 8))] for _ in range(6)]
    for poly in polys:
        for angle, gap in [(45.0, 6.0), (0.0, 6.0), (90.0, 5.0), (30.0, 7.5), (-45.0, 4.0), (45.0, 0.0), (135.0, 3.0)]:
            out["hatch"].append({"poly": [list(p) for p in poly], "angle": angle, "gap": gap,
                                 "out": [[[R(a) for a in s[0]], [R(a) for a in s[1]]]
                                         for s in D.hatch_segments(poly, angle, gap)]})
    out["hatch"].append({"poly": [list(p) for p in polys[0]], "angle": None, "gap": None,
                         "out": [[[R(a) for a in s[0]], [R(a) for a in s[1]]] for s in D.hatch_segments(polys[0])]})

    # ---- parse_path ----
    out["parse_path"] = []
    fixed = ["M 10 10 h 20 v 20 l -5 5 H 0 V 10 z", "M0,0 10,0 10-5", "M 0 0 Q 50 100 100 0",
             "M 0 0 C 0 10 10 10 10 0 S 20 -10 20 0", "M 0 0 A 50 50 0 1 0 100 0", "M 0 0 A 50 50 0 1 1 100 0",
             "M 100 50 A 50 50 0 0 1 50 100", "M 0 0 A 1 1 0 0 1 100 0", "M 0 0 a 20 10 30 0 1 40 5",
             "M 0 0 A 0 10 0 0 1 40 5", "M 5 5 A 10 10 0 0 1 5 5", "M 0 0 Q 10 20 30 0 T 60 0 t 30 0",
             "M 0 0 S 10 10 20 0", "M 0 0 T 10 10", "m 5 5 l 5 5 5 5 m 1 1 2 2", "M 1e2 -.5 L +3.e1 4E-1",
             "", "  ", "M 0 0 Z", "M 0 0 L 1 1 Z L 5 5", "10 10 L 5 5", "M 0 0 L 5", "M 0 0 X 5 5",
             "M 0 0 L a b", "M 0 0 L 5 5 #", "M 0 0 L 5 5, 6 6", "M 0 0 c 1 2 3 4 5 6 7 8 9 10 11 12",
             "L 5 5", "M 0 0 A 10 10 0 2 1 20 0", "M 0 0 A 10 10 45 0 0 20 20", "M 0 0 L 1 1 \u00e9 2",
             "M 0 0 L 12345678901234567890123 x"]
    gens = []
    for _ in range(60):
        s = []
        if rnd.random() < 0.9:
            s.append(rnd.choice(["M", "m"]) + f" {fl(0):.3f} {fl(0):.3f}")
        for _ in range(rnd.randint(1, 6)):
            t = rnd.choice("LlHhVvCcSsQqTtAaZz")
            n = D._ARGS[t.upper()]
            if t.upper() == "A":
                a = [f"{abs(fl(0)) / 5:.2f}", f"{abs(fl(0)) / 5:.2f}", f"{fl(0):.1f}", str(rnd.randint(0, 1)),
                     str(rnd.randint(0, 1)), f"{fl(0):.2f}", f"{fl(0):.2f}"]
            else:
                a = [f"{fl(0):.2f}" for _ in range(n)]
            s.append(t + rnd.choice([" ", ","]).join(a))
        gens.append(rnd.choice([" ", ""]).join(s) if False else " ".join(s))
    for d in fixed + gens:
        out["parse_path"].append({"d": d, **call(lambda d=d: D.parse_path(d), cmds)})

    # ---- arc_to_cubics ----
    out["arc"] = []
    for _ in range(60):
        p0 = (fl(0), fl(0))
        p1 = (fl(0), fl(0)) if rnd.random() > 0.05 else p0
        rx, ry = fl(0) / 3, fl(0) / 3
        rot = rnd.choice([0.0, 30.0, 45.0, 90.0, -20.0, fl(0)])
        large, sweep = rnd.random() < 0.5, rnd.random() < 0.5
        out["arc"].append({"p0": list(p0), "rx": rx, "ry": ry, "rot": rot, "large": large, "sweep": sweep,
                           "p1": list(p1), **call(lambda: D.arc_to_cubics(p0, rx, ry, rot, large, sweep, p1), cmds)})

    # ---- arrowheads ----
    out["arrow_length"] = []
    for sw in [0.0, 0.5, 1.0, 1.5, 2.0, 3.0, 7.25, -1.0]:
        for size in [1.0, 2.0, 0.5]:
            out["arrow_length"].append({"sw": sw, "size": size, "out": R(D.arrow_length(sw, size))})
    out["arrow_trim"] = [{"style": s, "length": ln, "out": R(D.arrow_trim(s, ln))}
                         for s in list(D.ARROW_STYLES) + ["fancy", ""] for ln in (10.0, 9.0, 0.0, 13.7)]
    out["arrow_styles"] = list(D.ARROW_STYLES)
    out["arrowhead"] = []
    dirs = [(1.0, 0.0), (0.0, -2.0), (0.0, 0.0), (-3.0, 4.0), (0.3, 0.7), (-0.0, 1.0)]
    for style in list(D.ARROW_STYLES) + ["fancy", ""]:
        for tip, dr in [((100.0, 50.0), (1.0, 0.0)), ((0.0, 0.0), (0.0, -2.0))] + \
                [((fl(0), fl(0)), rnd.choice(dirs)) for _ in range(4)]:
            ln, sw = rnd.choice([(12.0, 1.0), (9.0, 1.5), (18.0, 3.0), (7.3, 0.5)])
            r = call(lambda: D.arrowhead(Point(*tip), Point(*dr), style, ln, "#112233", sw),
                     lambda items: [{"cmds": cmds(i.commands), "fill": i.fill, "stroke": i.stroke,
                                     "sw": R(i.stroke_width), "join": i.linejoin, "cap": i.linecap,
                                     "svg": i.to_svg(), "bbox": rect_enc(i.bbox())} for i in items])
            out["arrowhead"].append({"style": style, "tip": list(tip), "dir": list(dr), "length": ln, "sw": sw, **r})

    # ---- PathItem ----
    out["path_item"] = []
    c1 = D.polyline([(0, 0), (4, 0)])
    c2 = D.polyline([(0, 0), (4, 0), (4, 4)], True)
    c3 = D.ellipse(10.0, 10.0, 5.0, 3.0)
    variants = [
        dict(), dict(fill="#ccc"), dict(stroke="#000", stroke_width=1.5, dash="2,2"),
        dict(fill="#abc", stroke="#123", stroke_width=2.0, linejoin="round", linecap="square"),
        dict(fill="#abc", fill_opacity=0.5), dict(fill="#abc", fill_opacity=1.0), dict(fill="#abc", fill_opacity=0.0),
        dict(fill="", fill_opacity=0.3), dict(stroke="#000", stroke_width=0.0), dict(stroke="#000", stroke_width=-1.0),
        dict(stroke="#000", stroke_width=2), dict(stroke="#000", stroke_width=1), dict(opacity=0.25),
        dict(opacity=1.0), dict(opacity=0.0), dict(stroke="", stroke_width=3.0),
        dict(stroke="#000", stroke_width=1e-05), dict(stroke="#000", stroke_width=0.1, opacity=0.1 + 0.2),
        dict(fill="#fff", stroke="#000", stroke_width=2.5, dash="4 2", opacity=0.9, fill_opacity=0.6,
             linejoin="miter", linecap="round"),
    ]
    for cs in (c1, c2, c3):
        for v in variants:
            item = D.PathItem(cs, **v)
            for ind in ("", "  "):
                out["path_item"].append({"cmds": cmds(cs), "kw": v, "sw_int": isinstance(v.get("stroke_width"), int),
                                         "indent": ind, "svg": item.to_svg(ind), "bbox": rect_enc(item.bbox())})

    # ---- TextItem ----
    out["text_item"] = []
    texts = [("Hello", {}), ("two\nlines", {}), ("**bold** and *it*", {}), ("Wrap this longer label text", {"max_width": 60.0}),
             ("$x^2$ math", {}), ("", {})]
    for text, kw in texts:
        for size in (11.0, 13.0):
            style = TextStyle(size=size, weight=500)
            blk = layout(text, style, max_width=kw.get("max_width"))
            for anchor in ("start", "middle", "end", "bogus"):
                for valign in ("top", "middle", "bottom", "bogus"):
                    x, y = fl(0), fl(0)
                    if rnd.random() < 0.5:
                        item = D.TextItem(blk, x, y, anchor=anchor, valign=valign, fill="#102030")
                        extra = {"fill": "#102030"}
                    else:
                        item = D.TextItem(blk, x, y, anchor, valign, "#102030", "Georgia, serif", True)
                        extra = {"fill": "#102030", "font_family": "Georgia, serif", "precise": True}
                    if (anchor == "bogus" or valign == "bogus") and rnd.random() < 0.7:
                        continue
                    out["text_item"].append({
                        "text": text, "size": size, "weight": 500, "max_width": kw.get("max_width"),
                        "anchor": anchor, "valign": valign, "x": x, "y": y, "extra": extra,
                        "bbox": call(item.bbox, rect_enc),
                        "svg": call(lambda: item.to_svg("  ")) if anchor != "bogus" and valign != "bogus" else None,
                    })
    default_item = D.TextItem(layout("Default", TextStyle(size=12.0)), 5.0, 6.0)
    out["text_item_default"] = {"anchor": default_item.anchor, "valign": default_item.valign, "fill": default_item.fill,
                                "font_family": default_item.font_family, "precise": default_item.precise,
                                "svg": default_item.to_svg(), "bbox": rect_enc(default_item.bbox())}

    # ---- items_svg / items_bbox ----
    blk = layout("Label", TextStyle(size=12.0))
    items = [D.PathItem(D.rect(0.0, 0.0, 10.0, 10.0), fill="#eee", stroke="#111", stroke_width=1.0),
             D.TextItem(blk, 50.0, 20.0, anchor="start", valign="top"),
             D.PathItem(D.ellipse(-20.0, 30.0, 5.0))]
    out["items"] = {
        "svg": D.items_svg(items, "   "),
        "bbox": rect_enc(D.items_bbox(items)),
        "bbox_one": rect_enc(D.items_bbox(items[:1])),
        "bbox_empty": D.items_bbox([]),
        "svg_empty": D.items_svg([]),
    }
    out["kappa"] = R(D.KAPPA)
    ctx.write_json("units/drawing.json", out)
    return {"cases": sum(len(v) if isinstance(v, list) else 1 for v in out.values())}
