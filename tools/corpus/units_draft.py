"""Unit records for draft.py: catmull_rom, hatch_segments, ecg_beat, and scenes (Draft calls on a Diagram) with their SVG."""
from __future__ import annotations

import math
import random

from _plot_common import FN1, call, replay


def export(ctx) -> dict:
    from diagrams_as_code import draft as K
    from diagrams_as_code.diagram import Diagram

    rnd = random.Random(20261224)
    R = lambda v: repr(float(v))  # noqa: E731
    pt = lambda p: [R(p[0]), R(p[1])]  # noqa: E731
    out: dict = {}

    def rpts():
        return [(rnd.uniform(-100, 300), rnd.uniform(-100, 300)) for _ in range(rnd.randint(0, 8))]

    out["catmull_rom"] = []
    base = [[], [(1.0, 2.0)], [(0.0, 0.0), (10.0, 5.0)], [(0, 0), (10, 0), (10, 10), (0, 10)], [(-0.0, 1.5), (2.25, -3.0), (5.0, 5.0)]]
    for pts in base + [rpts() for _ in range(14)]:
        for closed in (False, True):
            for tension in (1.0, 0.5, 0.0, -1.0):
                out["catmull_rom"].append({"points": [list(p) for p in pts], "closed": closed, "tension": tension,
                                           "out": K.catmull_rom(pts, closed, tension)})

    out["hatch_segments"] = []
    sq = [(0, 0), (100, 0), (100, 60), (0, 60)]
    tri = [(10, 10), (150, 20), (60, 120)]
    star = [(50, 0), (61, 35), (98, 35), (68, 57), (79, 91), (50, 70), (21, 91), (32, 57), (2, 35), (39, 35)]
    for poly in [sq, tri, star, [(0, 0), (1, 1)], []]:
        for angle in (45.0, 0.0, 90.0, -30.0, 135.0, 17.5):
            for gap in (6.0, 3.0, 7.5, 0.0):
                segs = K.hatch_segments(poly, angle, gap)
                out["hatch_segments"].append({"polygon": [list(p) for p in poly], "angle": angle, "gap": gap,
                                              "out": [[pt(a), pt(b)] for a, b in segs]})

    out["ecg_beat"] = [{"phase": ph, "out": R(K.ecg_beat(ph))} for ph in [i / 64 for i in range(64)] + [0.0, 0.3, 0.31, 0.999]]
    out["consts"] = {"ink": K.INK, "thin": R(K.THIN), "thick": R(K.THICK), "runout": K.RUNOUT}

    S = lambda m, *a, **kw: {"m": m, "a": list(a), "kw": kw}  # noqa: E731
    BOX = [[100, 100], [300, 100], [300, 180], [100, 180]]
    HOLE = [[150, 120], [200, 120], [200, 160], [150, 160]]
    HOLE2 = [[230, 130], [270, 130], [250, 165]]

    scenes = {
        "bracket": [S("outline", BOX), S("hatch", BOX, angle=45, gap=7), S("dimension", [100, 190], [300, 190], "$200$", offset=24),
                    S("centerline", [200, 80], [200, 200])],
        "outline_opts": [S("outline", BOX, fill="#eeeeee", width=3, dash="4,2"), S("outline", HOLE)],
        "hatch_holes": [S("hatch", BOX, holes=[HOLE, HOLE2], angle=30, gap=5, width=1.0, stroke="#aa0000"),
                        S("hatch", BOX, holes=[HOLE], angle=0, gap=9), S("hatch", BOX, holes=[HOLE2], angle=90, gap=4),
                        S("hatch", [[0, 0], [100, 0]], holes=[HOLE]), S("hatch", [[0, 0], [100, 0]])],
        "dimensions": [S("dimension", [100, 190], [300, 190], "$200$"), S("dimension", [100, 190], [300, 190], "$200$", side=-1, offset=40),
                       S("dimension", [50, 50], [50, 150], "100 mm", offset=30, text_size=14), S("dimension", [50, 50], [50, 150], "100", side=-1),
                       S("dimension", [10, 10], [30, 10], "very long label"), S("dimension", [10, 10], [34, 10], "ab", arrow=5, ext_gap=1, ext_over=2),
                       S("dimension", [0, 0], [80, 60], "5", offset=15), S("dimension", [10, 10], [10, 10], "0"),
                       S("dimension", [10, 10], [200, 10], "$\\sqrt{x}$")],
        "radius": [S("radius_dim", [200, 150], 40, 45), S("radius_dim", [200, 150], 40, 135, text="R12"),
                   S("radius_dim", [200, 150], 40, 200, diameter=True), S("radius_dim", [200, 150], 40, 30, diameter=True, text="$\\emptyset 80$", overshoot=40),
                   S("radius_dim", [200, 150], 40, 90), S("radius_dim", [200, 150], 40, 270, diameter=True)],
        "section": [S("section_arrows", [100, 100], [300, 100], "A"), S("section_arrows", [50, 50], [50, 200], "B-B", direction=-1, length=30),
                    S("section_arrows", [10, 10], [110, 90], "C")],
        "gdt": [S("gdt_frame", [100, 100], ["\u2197", "0.05", "A"]), S("gdt_frame", [100, 140], ["\u2316", "\u00d80.1", "A", "B"], widths=[20, 50, 25]),
                S("gdt_frame", [100, 180], ["x", "y"], height=30, cell_w=50), S("gdt_frame", [100, 220], ["\u2197"], widths=[20, 30, 40]),
                S("gdt_frame", [100, 260], [])],
        "smooth": [S("smooth_closed", [[100, 100], [200, 80], [260, 150], [180, 220], [90, 180]], fill="#ffddcc", stroke="#aa5533", width=2,
                     tension=0.8, z=3, dash="3,3", fill_opacity=0.5),
                   S("smooth_closed", [[0, 0], [10, 5], [20, 0]]), S("smooth_closed", [[0, 0]]), S("smooth_closed", [[0, 0], [10, 10]]),
                   S("smooth_open", [[100, 100], [150, 60], [200, 120], [260, 80]], stroke="#00aa00", width=1, tension=0.5, dash="2,2", z=1),
                   S("smooth_open", [[0, 0], [10, 10]]), S("smooth_open", [[0, 0]]), S("smooth_open", [[0, 0], [10, 10], [20, 0]])],
        "lines": [S("centerline", [10, 100], [210, 100]), S("centerline", [10, 100], [210, 100], overshoot=8, long=20, short=4, gap=2),
                  S("centerline", [10, 10], [10, 10]), S("centerline", [0, 0], [50, 50], long=5, short=1, gap=1),
                  S("hidden_line", [[0, 0], [50, 10], [100, 0]]), S("hidden_line", [[0, 0], [40, 40]], width=2.0)],
        "leader": [S("leader", [100, 100], [160, 60], "Aorta"), S("leader", [100, 100], [40, 60], "Vena cava", anchor="right_center"),
                   S("leader", [100, 100], [100, 30], "top", anchor="bottom_center", dot=False),
                   S("leader", [220.5, 100.25], [260, 100], "$x^2$", anchor="left_center")],
        "wave": [S("wave", [50, 200], 300, 60, {"fn": "ecg"}), S("wave", [50, 300], 200, 30, {"fn": "ecg"}, beats=1, samples=20, stroke="#cc0000", line=2.5),
                 S("wave", [50, 400], 100, 20, {"fn": "sin"}, beats=0, samples=1), S("wave", [50, 500], 100, 20, {"fn": "sq"}, beats=2, samples=7)],
    }
    out["scenes"] = {}
    for name, ops in scenes.items():
        for ctor in ({}, {"ink": "#990000", "size": 14}):
            diag = Diagram(name, theme="paper")
            k = K.Draft(diag, **ctor)
            ops2 = [dict(op, a=[_wave(a) for a in op["a"]]) for op in ops]
            rets = replay(k, ops2)
            out["scenes"].setdefault(name, []).append({"ctor": ctor, "ops": ops, "returns": rets, "svg": diag.render_svg()})

    ctx.write_json("units/draft.json", out)
    return {"cases": len(out["scenes"])}


def _wave(a):
    # "ecg" is draft.ecg_beat; every other name comes from the shared test functions
    if isinstance(a, dict) and a.get("fn") == "ecg":
        from diagrams_as_code import draft as K
        return K.ecg_beat
    from _plot_common import decode
    return decode(a)
