"""Unit records for plot.py: tick helpers, error messages, and scenes (Plot calls on a Diagram) with their SVG."""
from __future__ import annotations

import math
import random

from _plot_common import FN1, FN2, FNPT, call, enc, replay


def export(ctx) -> dict:
    from diagrams_as_code import plot as P
    from diagrams_as_code.diagram import Diagram

    out: dict = {}
    rnd = random.Random(20261223)

    R = lambda v: repr(float(v))  # noqa: E731

    # ---- nice_step / log_ticks / ticks ----
    out["nice_step"] = []
    for span, target in [(10, 6), (1, 6), (0.37, 6), (1234.5, 6), (0, 6), (-3, 6), (7, 3), (7, 10), (100, 1), (5, 0),
                         (1e-5, 6), (1e7, 6), (0.002, 4), (3.3, 6), (60, 6), (24, 5)]:
        out["nice_step"].append({"args": [span, target], "out": R(P.nice_step(span, target))})
    for _ in range(30):
        span = 10 ** rnd.uniform(-4, 6) * rnd.choice([1, 2.5, 3.7, 8])
        out["nice_step"].append({"args": [span, rnd.randint(1, 12)], "out": None})
        out["nice_step"][-1]["out"] = R(P.nice_step(*out["nice_step"][-1]["args"]))

    out["log_ticks"] = [{"args": a, "out": [R(v) for v in P.log_ticks(*a)]}
                        for a in [(1, 1000), (0.5, 50), (0.001, 10), (-1, 10), (1, -1), (0, 5), (3, 4), (1e-6, 1e6), (10, 10)]]

    out["ticks"] = []
    cases = [(0, 10, None, "linear"), (-5, 5, None, "linear"), (0, 1, 0.25, "linear"), (-1, 1, 0.1, "linear"),
             (0, 4, None, "linear"), (0.5, 3.7, None, "linear"), (1, 1000, None, "log"), (1, 1000, 5, "log"),
             (0, 100, 0, "linear"), (-0.3, 0.3, None, "linear"), (0, 2 * math.pi, math.pi / 2, "linear"),
             (-2 * math.pi, 2 * math.pi, math.pi, "linear"), (0, 1e-3, None, "linear")]
    for _ in range(25):
        lo = rnd.uniform(-50, 50)
        cases.append((lo, lo + 10 ** rnd.uniform(-2, 3), None, "linear"))
    for lo, hi, step, scale in cases:
        out["ticks"].append({"args": [lo, hi, step, scale], "out": [R(v) for v in P.ticks(lo, hi, step, scale)]})

    # ---- constructor errors ----
    d = Diagram("err")
    errs = []
    for kw in [dict(x=(1, 1), y=(0, 1)), dict(x=(0, 1), y=(2, 1)), dict(x=(0, 1), y=(0, 1), xscale="bad"),
               dict(x=(0, 1), y=(0, 1), yscale="sqrt"), dict(x=(0, 1), y=(0, 1), xscale="log"),
               dict(x=(-1, 1), y=(0.5, 1.5), yscale="log"), dict(x=(0.5, 2), y=(0, 1))]:
        errs.append({"kw": {k: list(v) if isinstance(v, tuple) else v for k, v in kw.items()}, **call(lambda kw=kw: (P.Plot(d, **kw), None)[1])})
    out["constructor"] = errs

    # ---- scene helpers ----
    def run(plot_kw, ops, title="plot", theme="paper", draft=False):
        diag = Diagram(title, theme=theme)
        p = P.Plot(diag, **{k: tuple(v) if isinstance(v, list) else v for k, v in plot_kw.items()})
        rets = replay(p, ops)
        return {"plot": plot_kw, "ops": ops, "returns": rets, "svg": diag.render_svg()}

    W = dict(x=[0, 4], y=[0, 3], origin=[80, 300], size=[400, 240])
    N = dict(x=[-6.283185307179586, 6.283185307179586], y=[-1.5, 1.5], origin=[60, 200], size=[500, 300])
    S = lambda m, *a, **kw: {"m": m, "a": list(a), "kw": kw}  # noqa: E731
    F = lambda n: {"fn": n}  # noqa: E731

    scenes = {}
    scenes["area_under_curve"] = (W, [S("grid"), S("axes", xlabel="$x$", ylabel="$y$"), S("area", F("sqrt"), 1, 3, fill="#DCE6F2"),
                                      S("function", F("sqrt"), stroke="#1F2F57")])
    scenes["trig"] = (N, [S("grid"), S("axes", xlabel="$t$", ylabel="$y$"), S("function", F("sin"), stroke="#AA0000", width=2.4),
                          S("function", F("cos"), dash="5,4"), S("hline", 0.5), S("vline", 1.0, stroke="#00AA00"),
                          S("tangent", F("sin"), 1.0, half=1.5), S("dot", 1.0, 0.8414709848078965, radius=4.5, label="$P$"),
                          S("label", 3, 1.0, "peak", size=13, anchor="bottom_left", dx=4, dy=-4, color="#112233"),
                          S("frame")])
    scenes["tan_jump"] = (N, [S("axes"), S("function", F("tan"), jump=5.0, stroke="#445566"), S("function", F("tan"), n=50),
                              S("function", F("inv"), lo=-3, hi=3), S("function", F("sqrt"), lo=-2, hi=2),
                              S("function", F("log"), -1, 4)])
    scenes["off_zero_axes"] = (dict(x=[1, 5], y=[2, 9], origin=[70, 260], size=[360, 220]),
                               [S("grid", xstep=1, ystep=2), S("axes", xlabel="x", ylabel="y"), S("polyline", [[1, 2], [3, 5], [6, 11], [5, 9]]),
                                S("line", [1, 2], [5, 9], stroke="#aa00aa", width=2, dash="3,2")])
    scenes["same_start"] = (dict(x=[0, 5], y=[0, 5], origin=[70, 260], size=[300, 200]),
                            [S("axes", through_zero=False), S("axes", through_zero=False, labels=False),
                             S("axes", xlabels=False), S("axes", ylabels=False, arrows=False)])
    scenes["tick_labels"] = (dict(x=[-3.14159, 3.14159], y=[-1, 1], origin=[60, 220], size=[420, 160]),
                             [S("axes", xtick_labels={"map": [[-3.14159, "$-\\pi$"], [0.0, "$0$"], [3.14159, "$\\pi$"], [1.5, "mid"]]},
                                ytick_labels={"map": [[0.5, "half"], [9.0, "outside"]]}, xstep=1.0, ystep=0.5),
                              S("axes", xtick_labels={"map": [[1.0, "one"]]}, size=9)])
    scenes["log_axes"] = (dict(x=[1, 10000], y=[0.1, 100], origin=[70, 260], size=[400, 220], xscale="log", yscale="log"),
                          [S("grid"), S("axes", xlabel="f", ylabel="|H|"), S("function", F("sqrt")),
                           S("polyline", [[1, 1], [100, 10], [10000, 100]]), S("dot", 100, 10, label="p")])
    scenes["log_x_only"] = (dict(x=[1, 1000], y=[-2, 2], origin=[70, 260], size=[400, 220], xscale="log"),
                            [S("grid", xstep=None), S("axes"), S("function", F("sin"), n=120, stroke="#123456")])
    scenes["parametric"] = (dict(x=[-2, 2], y=[-2, 2], origin=[100, 300], size=[260, 260]),
                            [S("axes"), S("parametric", F("cos"), F("sin"), 0, 6.283185307179586, n=64),
                             S("parametric", F("cos"), F("sqrt"), 0, 6.283185307179586, stroke="#990000", dash="2,2")])
    scenes["regions"] = (W, [S("axes"), S("band", F("half"), F("sq"), a=0.5, b=3.5, fill="#E8E1F3", n=30),
                             S("area", F("sq"), 0.2, 2.5, g=F("half"), n=40, opacity=0.5),
                             S("area", F("neg"), 0, 3), S("bars", 0, 3, F("sqrt"), 6), S("bars", 0, 3, F("sqrt"), 5, rule="right"),
                             S("bars", 0, 3, F("sq"), 4, rule="mid", fill="#aabbcc"), S("bars", 0, 3, F("sin"), 7, rule="lower"),
                             S("bars", 0, 3, F("sin"), 7, rule="upper", stroke="#ff0000", width=1.5)])
    scenes["fields"] = (dict(x=[-3, 3], y=[-3, 3], origin=[60, 330], size=[300, 300]),
                        [S("axes"), S("slope_field", F2("xmy")), S("slope_field", F2("inv_xy"), nx=6, ny=5, length=12, stroke="#888", width=0.8),
                         S("vector_field", FP("rot")), S("vector_field", FP("rot"), nx=5, ny=4, length=14, head=3, stroke="#336699", width=1.2),
                         S("vector_field", FP("zero"), nx=3, ny=3)])
    scenes["trajectories"] = (dict(x=[-3, 3], y=[-3, 3], origin=[60, 330], size=[300, 300]),
                              [S("axes"), S("trajectory", FP("damped"), [2, 0], t_end=12, steps=240),
                               S("trajectory", FP("rot"), [1, 1], stroke="#aa3333", width=2.0, steps=100, t_end=3),
                               S("trajectory", FP("blowup"), [1, 1], t_end=20, steps=200),
                               S("solve_ode", F2("xmy"), -3, 0.0, steps=60, x1=2), S("solve_ode", F2("decay"), 0, 2.0, dash="4,2"),
                               S("orbit", FP("damped"), [2, 0], t_back=3, t_fwd=6, arrows=[0.25, 0.5, 0.75, 1.5, 0], steps=120),
                               S("orbit", FP("rot"), [1, 0], t_fwd=2, steps=50), S("orbit", FP("rot"), [0.5, 0.5], t_back=2, t_fwd=0, steps=50,
                                                                              arrows=[0.5], stroke="#44aa44", head=8)])
    scenes["marks"] = (W, [S("axes"), S("dot", 1, 1), S("dot", 2, 2, fill="none", stroke="#aa0000", radius=4), S("dot", 3, 1, fill="#FFFFFF"),
                           S("dot", 1.5, 2.5, stroke="#00aa00", label="open", size=10, dx=5, dy=5, anchor="top_left"),
                           S("label", 2, 2, "text"), S("label", 2, 1, "c", color=""),
                           S("candles", [[0.5, 1.0, 1.6, 0.8, 1.4], [1.5, 1.4, 1.5, 0.9, 1.0], [2.5, 1.0, 1.0, 1.0, 1.0]]),
                           S("candles", [[3.5, 1.0, 2, 0.5, 1.5]], width=0.3, up="#00ff00", down="#ff0000")])
    scenes["bars"] = (dict(x=[0, 6], y=[-1, 5], origin=[60, 260], size=[360, 200]),
                      [S("axes"), S("bar_chart", [[1, 2], [2, 3.5], [3, -0.5], [4, 4]]),
                       S("bar_chart", [[5, 1]], width=0.4, fill="#ffcc00", stroke="#000000"),
                       S("stacked_bars", [[1, [1, 2, 1]], [2, [0.5, 0.5]], [3, []]], ["#aaa", "#bbb"]),
                       S("stacked_bars", [[4, [1, 1]]], ["#c00"], width=0.3, stroke="#00c")])
    scenes["legend"] = (W, [S("axes"), S("legend", [["solid", "#aa0000", ""], ["dashed", "#00aa00", "5,4"], ["box", "#aabbee", "fill"],
                                                   ["pt", "#0000aa", "dot"]], [300, 40]),
                           S("legend", [["one", "#111111", ""]], [20, 20], size=14, row=30)])
    for name, (pk, ops) in scenes.items():
        pass

    out["scenes"] = {}
    for name, (pk, ops) in scenes.items():
        out["scenes"][name] = run(pk, ops)

    # ---- px / inside / sample (return values, no drawing) ----
    out["query"] = {}
    for name, pk in [("linear", W), ("log", dict(x=[1, 100], y=[0.5, 50], origin=[10, 200], size=[100, 80], xscale="log", yscale="log"))]:
        diag = Diagram("q")
        p = P.Plot(diag, **{k: tuple(v) if isinstance(v, list) else v for k, v in pk.items()})
        pts = [(rnd.uniform(0.6, 90), rnd.uniform(0.6, 40)) for _ in range(12)] + [(1, 0.5), (100, 50), (4, 3), (0, 0)]
        if name == "linear":
            pts = [(rnd.uniform(-1, 5), rnd.uniform(-1, 4)) for _ in range(12)] + [(0, 0), (4, 3), (4 + 1e-10, 3), (4 + 1e-8, 0)]
        rec = {"plot": pk, "px": [], "inside": [], "sample": []}
        for pt in pts:
            if name == "log" and (pt[0] <= 0 or pt[1] <= 0):
                continue
            rec["px"].append({"p": list(pt), "out": [R(v) for v in p.px(*pt)]})
            rec["inside"].append({"p": list(pt), "out": p.inside(pt)})
        for fnname, lo, hi, n in [("sqrt", None, None, 8), ("sin", 1, 50, 9), ("inv", -1, 1, 4), ("log", None, None, 5), ("exp", 0, 800, 8)]:
            if name == "linear":
                rec["sample"].append({"fn": fnname, "lo": lo, "hi": hi, "n": n, "out": enc(p.sample(FN1[fnname], lo, hi, n))})
            elif fnname in ("sqrt", "sin", "log"):
                rec["sample"].append({"fn": fnname, "lo": lo, "hi": hi, "n": n, "out": enc(p.sample(FN1[fnname], lo, hi, n))})
        out["query"][name] = rec

    # ---- randomised scenes ----
    out["random"] = []
    for i in range(12):
        x0 = rnd.uniform(-5, 2)
        x1 = x0 + rnd.uniform(1, 12)
        y0 = rnd.uniform(-5, 2)
        y1 = y0 + rnd.uniform(1, 9)
        pk = dict(x=[x0, x1], y=[y0, y1], origin=[rnd.uniform(30, 120), rnd.uniform(250, 400)], size=[rnd.uniform(200, 500), rnd.uniform(120, 300)])
        ops = [S("grid"), S("axes", xlabel="x", ylabel="y", through_zero=rnd.random() < 0.7),
               S("function", F(rnd.choice(["sin", "cos", "sq", "cube", "abs", "exp"])), stroke="#336699", n=rnd.choice([30, 100, 400])),
               S("polyline", [[rnd.uniform(x0 - 2, x1 + 2), rnd.uniform(y0 - 2, y1 + 2)] for _ in range(rnd.randint(2, 9))]),
               S("area", F("sin"), x0, x1), S("dot", (x0 + x1) / 2, (y0 + y1) / 2, label="mid")]
        out["random"].append(run(pk, ops))

    ctx.write_json("units/plot.json", out)
    return {"cases": len(out["scenes"]) + len(out["random"])}


def FP(n):
    return {"fn": n, "kind": "pt"}


def F2(n):
    return {"fn": n, "kind": "2"}
