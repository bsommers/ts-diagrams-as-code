"""Unit records for primitives.py: Text, Caption, Bracket, Path, Polygon, Polyline, SolidShape, Band.

Each case is a JSON spec (class, positional args, camelCase options) that Python and TypeScript both
build, so the records hold the constructed state and the drawing items rendered to SVG strings.
"""
from __future__ import annotations

import re
import sys


def _snake(s: str) -> str:
    return re.sub(r"([A-Z])", lambda m: "_" + m.group(1).lower(), s)


def export(ctx) -> dict:
    from diagrams_as_code.elements import Shape, SpanConstraint
    from diagrams_as_code.geometry import Point
    from diagrams_as_code.primitives import Band, Bracket, Caption, Path, Polygon, Polyline, SolidShape, Text
    from diagrams_as_code.solids import Cut, Projection, Solid, corner_planes, isometric, oblique
    from diagrams_as_code.style import Style
    from diagrams_as_code.theme import get_theme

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

    def tup(x):
        return tuple(tup(i) for i in x) if isinstance(x, list) else x

    def solid_of(spec):
        (kind, args), = spec.items()
        if kind == "box":
            return Solid.box(*args)
        if kind == "prism":
            return Solid.prism([tuple(p) for p in args[0]], args[1])
        if kind == "stepped":
            return Solid.stepped([tuple(p) for p in args[0]], args[1])
        if kind == "hull":
            return Solid.hull([tuple(p) for p in args[0]])
        if kind == "pyramid":
            return Solid.pyramid([tuple(p) for p in args[0]], tuple(args[1]))
        if kind == "clip":
            return solid_of(args[0]).clip(tuple(args[1]), tuple(args[2]))
        if kind == "cutaway_corner":
            return solid_of(args[0]).cutaway(corner_planes(tuple(args[1]), tuple(args[2])))
        raise KeyError(kind)

    def proj_of(spec):
        return oblique(*spec[1:]) if spec[0] == "oblique" else isometric()

    def point_of(p):
        return Point(*p["Point"]) if isinstance(p, dict) else tuple(p)

    def style_of(spec):
        return Style(**{_snake(k): v for k, v in spec.items()})

    def opts_of(opts):
        out = {}
        for k, v in opts.items():
            k = _snake(k)
            if k == "projection":
                v = proj_of(v)
            elif k == "cut":
                v = (tuple(v[0]), tuple(v[1]))
            elif k in ("style", "child_style") and isinstance(v, dict):
                v = style_of(v)
            out[k] = v
        return out

    def build(spec):
        cls, a, o = spec["cls"], spec.get("args", []), opts_of(spec.get("opts", {}))
        if cls in ("Text", "Caption", "Bracket", "Band"):
            return {"Text": Text, "Caption": Caption, "Bracket": Bracket, "Band": Band}[cls](*a, **o)
        if cls == "Path":
            d = a[1]
            if isinstance(d, list):
                d = tuple(tuple(c) for c in d)
            return Path(a[0], d, *a[2:], **o)
        if cls in ("Polygon", "Polyline"):
            pts = [point_of(p) for p in a[1]]
            return {"Polygon": Polygon, "Polyline": Polyline}[cls](a[0], pts, *a[2:], **o)
        if cls == "SolidShape":
            return SolidShape(a[0], solid_of(a[1]), *a[2:], **o)
        raise KeyError(cls)

    def state(p):
        d = {
            "id": p.id, "label": p.label, "kind": getattr(p, "kind", None), "width": p.width, "height": p.height,
            "bounds": [p.bounds.x, p.bounds.y, p.bounds.width, p.bounds.height],
            "metadata": [[k, v] for k, v in p.metadata.items()],
            "z": p.z, "obstacle": p.obstacle, "annotation": p.annotation, "floating": p.floating,
            "self_placed": getattr(p, "self_placed", False), "fit_label": getattr(p, "fit_label", None), "icon": getattr(p, "icon", None),
            "constraints": [[c.type, c.side, repr(c.gap), getattr(c.target, "id", None), getattr(c.other, "id", None)]
                            if isinstance(c, SpanConstraint) else [c.type] for c in p.constraints],
        }
        for k in ("size", "bold", "italic", "small_caps", "font", "align", "color", "max_width", "line_height",
                  "padding", "gap", "side", "shape", "depth", "font_size", "length", "scale", "hidden",
                  "face_opacity", "cut_size", "cut_fill", "cap_fill", "cap_hatch", "cap_gap", "note_width",
                  "note_side", "min_width", "min_height", "notes", "header_height"):
            if hasattr(p, k):
                v = getattr(p, k)
                d[k] = list(v) if isinstance(v, list) else v
        if hasattr(p, "commands"):
            d["commands"] = [list(c) for c in p.commands]
        if hasattr(p, "caps"):
            d["caps"] = sorted(p.caps)
        if hasattr(p, "block"):
            d["block"] = [p.block.width, p.block.height]
        if hasattr(p, "projection"):
            d["projection"] = p.projection.name
        return d

    def encode_state(d):
        out = {}
        for k, v in d.items():
            if k in ("bounds",):
                out[k] = [repr(x) for x in v]
            elif k in ("width", "height", "z", "size", "line_height", "padding", "gap", "depth", "font_size", "length",
                       "scale", "face_opacity", "cap_gap", "note_width", "min_width", "min_height",
                       "header_height") and isinstance(v, float):
                out[k] = repr(v)
            elif k in ("max_width", "cut_size", "cap_hatch") and isinstance(v, float):
                out[k] = repr(v)
            elif k == "metadata":
                out[k] = [[a, enc(b)] for a, b in v]
            elif k == "commands":
                out[k] = [[c[0]] + [repr(x) for x in c[1:]] for c in v]
            elif k == "block":
                out[k] = [repr(float(x)) for x in v]
            else:
                out[k] = v
        return out

    paper = get_theme("paper")
    dark = get_theme("iiot_dark_gold")
    styles = [
        {}, {"fill": "#DCE6F2", "stroke": "#112233", "strokeWidth": 2.5, "dash": "5,3", "textColor": "#445566"},
        {"fill": "none", "stroke": "none"}, {"fillOpacity": 0.55, "fill": "#F2F2F2", "strokeWidth": 1.3, "stroke": "#111111"},
        {"fill": "transparent", "opacity": 0.5},
    ]

    def draws(p, theme_styles):
        res = []
        for ts in theme_styles:
            theme = paper if ts[0] == "paper" else dark
            res.append({"theme": ts[0], "style": ts[1], "items": call(lambda: [i.to_svg() for i in p.draw(style_of(ts[1]), theme)])})
        return res

    all_styles = [(t, s) for t in ("paper", "iiot_dark_gold") for s in styles]

    cases = []

    def case(name, spec, at=None, draw_styles=None, extra=None):
        try:
            p = build(spec)
        except Exception as e:  # noqa: BLE001
            cases.append({"name": name, "spec": spec, "error": type(e).__name__, "message": str(e)})
            return
        if at is not None:
            p.at(*at)
        rec = {"name": name, "spec": spec, "at": at, "state": encode_state(state(p))}
        rec["draw"] = draws(p, draw_styles if draw_styles is not None else all_styles[:2] + all_styles[5:7])
        if extra:
            rec["extra"] = extra(p)
        cases.append(rec)

    # ---- Text ----
    for i, (text, opts) in enumerate([
        ("Hello **world**", {"size": 14}), ("plain", {}), ("", {}), ("a\\nb", {"align": "center"}),
        ("one two three four five six seven eight", {"maxWidth": 80}),
        ("label", {"padding": 4}), ("right", {"align": "right", "padding": 2.5}),
        ("mid", {"align": "center", "color": "#AA0000"}), ("remark", {"font": "serif", "italic": True}),
        ("bold small", {"bold": True, "smallCaps": True, "size": 11}), ("$x_i$", {}), ("$\\alpha + \\beta^2$", {"size": 16}),
        ("units", {"size": "10pt", "maxWidth": "3cm", "padding": "2mm"}), ("tall", {"lineHeight": 1.6, "maxWidth": 40}),
        ("extra", {"cpu": "2 vCPU", "tier": "gold", "z": 3, "obstacle": False}), ("kind", {"kind": "label"}),
        ("styled", {"style": {"fill": "#EEE", "textColor": "#123456"}}),
        ("sized", {"width": 99, "height": 33}), ("meta", {"metadata": {"a": 1, "b": "x"}, "c": 2.5}),
        ("**bold** *italic* mix\\nsecond line", {"align": "right", "maxWidth": 120}),
    ]):
        case(f"text_{i}", {"cls": "Text", "args": [f"t{i}", text], "opts": opts}, at=(40, 50),
             draw_styles=all_styles)
    for k, v in (("align", "justify"), ("font", "comic"), ("align", ""), ("font", "Sans")):
        case(f"text_bad_{k}_{v}", {"cls": "Text", "args": ["x", "y"], "opts": {k: v}})

    # ---- Caption ----
    for i, (text, opts) in enumerate([
        ("**Figure 1:** A and B", {}), ("Figure 2", {"smallCaps": True}), ("Figure 3", {"gap": 10, "size": 12}),
        ("sans caption", {"font": "sans", "align": "left"}), ("Figure 4", {"gap": "5mm", "align": "right"}),
        ("", {}),
    ]):
        case(f"caption_{i}", {"cls": "Caption", "args": [f"c{i}", text], "opts": opts}, at=(300, 20), draw_styles=all_styles)
    case("caption_unpositioned", {"cls": "Caption", "args": ["c", "free"]})

    # ---- Bracket ----
    for shape in ("curly", "square", "round"):
        for side in ("left", "right", "top", "bottom"):
            for label in ("", "N=3"):
                case(f"bracket_{shape}_{side}_{'l' if label else 'n'}",
                     {"cls": "Bracket", "args": [f"b_{shape}_{side}", label],
                      "opts": {"shape": shape, "side": side, "length": 90, "depth": 12}},
                     at=(60, 70), draw_styles=all_styles[:2] + all_styles[5:7])
    case("bracket_default", {"cls": "Bracket", "args": ["b"]}, at=(10, 10))
    case("bracket_units", {"cls": "Bracket", "args": ["b", "lbl"], "opts": {"length": "3cm", "depth": "4mm", "fontSize": "9pt"}}, at=(10, 10))
    case("bracket_long_label", {"cls": "Bracket", "args": ["b", "a very long bracket label that is wider than the bracket"],
                                "opts": {"length": 30, "side": "top"}}, at=(10, 10))
    case("bracket_meta", {"cls": "Bracket", "args": ["b", "m"], "opts": {"note": "x", "kind": "brace", "z": 2}}, at=(5, 5))
    for k, v in (("side", "middle"), ("shape", "triangle"), ("side", ""), ("shape", "CURLY")):
        case(f"bracket_bad_{k}_{v}", {"cls": "Bracket", "args": ["x"], "opts": {k: v}})

    def bracket_extra(p):
        a = Shape("a", "A", 80, 40).at(100, 100)
        c = Shape("c", "C", 80, 40).at(100, 200)
        p.spanning(a, c, gap=12)
        p.spanning(a)
        p.set_length(123)
        return {"constraints": state(p)["constraints"],
                "state": encode_state(state(p))}
    case("bracket_spanning", {"cls": "Bracket", "args": ["b", "span"], "opts": {"side": "left"}}, at=(10, 10), extra=bracket_extra)

    # ---- Path, Polygon, Polyline ----
    for i, (d, label, opts) in enumerate([
        ("M 10 10 L 110 10 L 110 60 Z", "", {}),
        ("M0 0 L50 0 L50 50 L0 50 Z", "box", {"fontSize": 14}),
        ("M 20 20 C 60 0 100 40 140 20 S 200 60 220 20", "curve", {}),
        ("M 10 80 Q 50 10 90 80 T 170 80", "", {}),
        ("M 10 10 H 100 V 50 h -50 v 20 Z", "hv", {}),
        ("M 30 30 A 20 20 0 1 1 70 30 A 20 20 0 1 1 30 30 Z", "arc", {}),
        ([["M", 5.0, 5.0], ["L", 25.0, 5.0], ["L", 25.0, 45.0], ["Z"]], "cmds", {}),
        ("m 10 10 l 20 0 l 0 20 z", "rel", {"z": 2}),
        ("M -10 -10 L 10 10", "neg", {"kind": "line", "tag": "x"}),
    ]):
        case(f"path_{i}", {"cls": "Path", "args": [f"p{i}", d, label], "opts": opts}, at=None if i % 2 else (30, 40),
             draw_styles=all_styles)
    case("path_empty_cmds", {"cls": "Path", "args": ["p", [], ""]})
    case("path_bad_data", {"cls": "Path", "args": ["p", "M 0 0 X 5 5", ""]})
    pts = [[0, 0], [90, 0], [45, 70]]
    for i, (p, label, opts) in enumerate([
        (pts, "", {}), (pts, "tri", {"fontSize": 10}), ([[0, 0], [10, 0], [10, 10], [0, 10]], "", {"kind": "square"}),
        ([{"Point": [5.5, 5.5]}, {"Point": [50.25, 5.5]}, {"Point": [30, 40.125]}], "pts", {}),
        ([[1e-3, 2], [3, 4], [5, 1.5]], "", {"z": 1}),
    ]):
        case(f"polygon_{i}", {"cls": "Polygon", "args": [f"g{i}", p, label], "opts": opts}, at=(20, 30), draw_styles=all_styles)
        case(f"polyline_{i}", {"cls": "Polyline", "args": [f"l{i}", p, label], "opts": opts}, at=None if i % 2 else (20, 30),
             draw_styles=all_styles)
    case("polygon_two", {"cls": "Polygon", "args": ["g", [[0, 0], [1, 1]]]})
    case("polyline_one", {"cls": "Polyline", "args": ["l", [[0, 0]]]})
    case("polyline_two", {"cls": "Polyline", "args": ["l", [[0, 0], [30, 30]], "x"]}, at=(5, 5), draw_styles=all_styles)

    # ---- SolidShape ----
    U120 = [[0, 0], [120, 0], [120, 80], [90, 80], [90, 25], [30, 25], [30, 80], [0, 80]]
    glass = {"fill": "#DCE6F2", "fillOpacity": 0.55}
    grey = {"fill": "#F2F2F2"}
    solid_specs = [
        ("box_oblique", {"box": [120, 80, 90]}, "cuboid, oblique", {}, grey),
        ("box_iso_glass", {"box": [100, 60, 100]}, "cuboid, isometric", {"projection": ["isometric"]}, glass),
        ("octahedron_cut", {"hull": [[[60, 0, 0], [-60, 0, 0], [0, 70, 0], [0, -70, 0], [0, 0, 60], [0, 0, -60]]]},
         "polyhedron with a cutting plane", {"projection": ["oblique", 30, 0.6], "cut": [[0, 15, 0], [0, 1, 0]], "cutSize": 95}, glass),
        ("prism_tri", {"prism": [[[0, 0], [90, 0], [45, 70]], 110]}, "prism", {"projection": ["oblique", 40, 0.5]}, {}),
        ("stepped_l_iso", {"stepped": [[[90, 30], [35, 100]], 70]}, "stepped L block, isometric", {"projection": ["isometric"]}, grey),
        ("u_channel", {"prism": [U120, 90]}, "U channel (concave prism), oblique", {"projection": ["oblique", 35, 0.55]}, grey),
        ("stair_glass", {"stepped": [[[40, 90], [40, 60], [40, 30]], 80]}, "stair, translucent", {"projection": ["isometric"]}, glass),
        ("hull_region_cut", {"hull": [[[-100, 20, -60], [100, 40, -60], [120, 10, 70], [-80, -10, 80],
                                       [-60, -120, -10], [60, -110, 20], [10, 130, 10]]]}, "",
         {"projection": ["oblique", 35, 0.55], "scale": 0.66, "cut": [[0, 5, 0], [0.25, 1, 0.1]], "cutSize": 125,
          "cutFill": "#3A4560"}, glass),
        ("u_cut_nonconvex", {"prism": [U120, 90]}, "U cut", {"projection": ["oblique", 35, 0.55], "cut": [[0, 55, 0], [0.0, 1.0, -0.4]], "cutSize": 80}, grey),
        ("box_clip_caps", {"clip": [{"box": [120, 80, 100]}, [70, 40, 50], [1.0, 1.0, 0.5]]}, "clip: one plane",
         {"projection": ["isometric"], "capFill": "#D6D6D6", "capHatch": 45.0, "capGap": 5.0}, grey),
        ("box_corner", {"cutaway_corner": [{"box": [120, 80, 100]}, [60, 40, 50], [1, 1, 1]]}, "cutaway: a corner",
         {"projection": ["isometric"], "capFill": "#D6D6D6", "capHatch": 45.0, "capGap": 5.0}, grey),
        ("wedge", {"cutaway_corner": [{"stepped": [[[90, 30], [35, 100]], 70]}, [105, 60, 35], [1, 1, 0]]}, "wedge",
         {"projection": ["isometric"], "capFill": "#D6D6D6", "capGap": 4}, grey),
        ("u_clip_two_caps", {"clip": [{"prism": [U120, 90]}, [0, 55, 0], [0.0, 1.0, -0.4]]}, "clip of a U: two caps",
         {"projection": ["oblique", 35, 0.55], "capFill": "#D6D6D6"}, grey),
        ("block_corner", {"cutaway_corner": [{"stepped": [[[50, 40], [70, 110], [50, 40]], 90]}, [85.0, 55.0, 45.0], [1.0, 1.0, 1.0]]},
         "A   corner cut away, isometric", {"projection": ["isometric"], "scale": 1.5, "capFill": "#D6D6D6", "capHatch": 45.0, "capGap": 5.0},
         {"fill": "#F4F4F4", "stroke": "#111111", "strokeWidth": 1.3}),
        ("block_half", {"clip": [{"stepped": [[[50, 40], [70, 110], [50, 40]], 90]}, [0, 0, 45], [0, 0, -1]]},
         "B   half section, oblique", {"projection": ["oblique", 35, 0.55], "scale": 1.5, "capFill": "#D6D6D6"},
         {"fill": "#F4F4F4", "stroke": "#111111", "strokeWidth": 1.3}),
        ("box_nohatch", {"clip": [{"box": [60, 40, 50]}, [30, 20, 25], [1, 0, 0]]}, "no hatch", {"capHatch": None, "capFill": "#CCC"}, grey),
        ("box_hidden_none", {"box": [50, 50, 50]}, "", {"hidden": "none"}, {}),
        ("box_hidden_solid", {"box": [50, 50, 50]}, "", {"hidden": "solid", "projection": ["isometric"]}, {}),
        ("box_opacity", {"box": [50, 40, 30]}, "op", {"faceOpacity": 0.4}, grey),
        ("box_explicit_caps", {"box": [50, 40, 30]}, "caps", {"caps": [1, 5], "capFill": "#AAA", "capGap": 3, "projection": ["oblique", 30, 0.5]}, grey),
        ("box_meta", {"box": [20, 20, 20]}, "m", {"note": "x", "fontSize": 9, "z": 2}, {}),
        ("pyramid", {"pyramid": [[[0, 0], [10, 0], [10, 10], [0, 10]], [5, 8, 5]]}, "pyr", {"scale": 8}, glass),
    ]
    for name, solid, label, opts, st in solid_specs:
        spec = {"cls": "SolidShape", "args": [f"s_{name}", solid, label], "opts": opts}
        ds = [(t, st) for t in ("paper", "iiot_dark_gold")] + [("paper", {})]

        def extra(p, solid=solid):
            pts = [(0.0, 0.0, 0.0), (10.0, 20.0, 30.0), (-5.5, 3.25, 7.0)]
            return {"locate": [enc(p.locate(q)) for q in pts],
                    "extent": enc([p._extent().x, p._extent().y, p._extent().width, p._extent().height])}
        case(f"solid_{name}", spec, at=(60, 60), draw_styles=ds, extra=extra)
    case("solid_bad_hidden", {"cls": "SolidShape", "args": ["s", {"box": [1, 1, 1]}], "opts": {"hidden": "dotted"}})

    # ---- Band ----
    def band_extra(p):
        kids = [Shape("k1", "K1", 80, 40).at(100, 100), Shape("k2", "K2", 60, 30).at(220, 160)]
        p.add(*kids)
        b1 = p.calculate_bounds()
        res = {"bounds": [repr(b1.x), repr(b1.y), repr(b1.width), repr(b1.height)],
               "size": [repr(p.width), repr(p.height)],
               "note_blocks": [[repr(k.width), repr(k.height)] for k in p.note_blocks()],
               "note_items": call(lambda: [i.to_svg() for i in p.note_items(paper)]),
               "note_column": repr(p._note_column)}
        return res
    for i, (label, opts) in enumerate([
        ("Layer 1", {}), ("Layer 2", {"notes": "a side note"}), ("Layer 3", {"notes": ["first", "second note that is long enough to wrap around"], "noteWidth": 90}),
        ("Layer 4", {"notes": ["left"], "noteSide": "left", "noteWidth": 100}), ("Layer 5", {"minWidth": 500, "minHeight": 300}),
        ("Layer 6", {"padding": 10, "headerHeight": 20, "style": {"fill": "#EEE", "stroke": "#333", "dash": ""}}),
        ("Layer 7", {"notes": ["x"], "minHeight": 400, "childStyle": {"fill": "#ABC"}, "metadata": {"tier": 2}}),
        ("Layer 8", {"notes": [], "noteWidth": "3cm"}),
    ]):
        case(f"band_{i}", {"cls": "Band", "args": [f"band{i}", label], "opts": opts}, extra=band_extra, draw_styles=[])
    case("band_bad_side", {"cls": "Band", "args": ["b", "x"], "opts": {"noteSide": "top"}})

    def note_extra(p):
        r = p.note("one") is p
        p.note("two")
        return {"notes": list(p.notes), "chained": r}
    case("band_note", {"cls": "Band", "args": ["b", "x"]}, extra=note_extra, draw_styles=[])

    out = {"python": sys.version.split()[0], "cases": cases}
    ctx.write_json("units/primitives.json", out)
    return {"cases": len(cases)}
