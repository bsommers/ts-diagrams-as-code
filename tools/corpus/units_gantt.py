"""Unit records for gantt.py: dates and ticks, CPM scheduling, level packing, palettes, and
whole GanttChart / Timeline scenes (layout dump plus the exact SVG).

Floats are written as ``repr`` strings; dates as ISO strings (``YYYY-MM-DD``, or
``YYYY-MM-DDTHH:MM:SS`` for a datetime). Every record holds ``out`` or ``error`` (exception class
name) and ``message``.
"""
from __future__ import annotations

import json
import random
import sys
import warnings
from datetime import date, datetime, timedelta


def enc(v):
    if isinstance(v, bool) or v is None or isinstance(v, (int, str)):
        return v
    if isinstance(v, float):
        return repr(v)
    if isinstance(v, (list, tuple)):
        return [enc(x) for x in v]
    if isinstance(v, dict):
        return {k: enc(x) for k, x in v.items()}
    if isinstance(v, datetime):
        return v.isoformat()
    if isinstance(v, date):
        return v.isoformat()
    raise TypeError(type(v))


def pd(s):
    """ISO string to date or datetime."""
    if s is None:
        return None
    if "T" in s:
        return datetime.fromisoformat(s)
    return date.fromisoformat(s)


def iso(d):
    return d.isoformat()


def outcome(fn):
    try:
        return {"out": enc(fn())}
    except Exception as e:  # noqa: BLE001
        return {"error": type(e).__name__, "message": str(e)}


def export(ctx) -> dict:
    from diagrams_as_code import gantt as G
    from diagrams_as_code.diagram import Diagram
    from diagrams_as_code.theme import THEMES

    rec: dict = {}

    # ------------------------------------------------------------------ times and ticks
    times = ["0001-01-01", "0001-01-02", "1970-01-01", "2000-02-29", "2026-03-11", "9999-12-31",
             "2026-03-11T00:00:00", "2026-03-11T13:07:05", "2026-12-31T23:59:59", "0001-01-01T00:00:01"]
    rec["to_seconds"] = [{"in": t, **outcome(lambda t=t: G.to_seconds(pd(t)))} for t in times]
    rec["to_seconds_bad"] = [{"in": repr(x), **outcome(lambda x=x: G.to_seconds(x))} for x in ("x", 3, None, 2.5)]
    secs = [G.to_seconds(pd(t)) for t in times[:5]] + [86400 * 5 + 3661, 86400 * 738000 + 45296]
    rec["from_seconds"] = [{"in": s, **outcome(lambda s=s: G.from_seconds(s))} for s in secs]

    ranges = [("2026-03-02", "2026-03-30"), ("2026-01-01", "2026-12-31"), ("2024-02-26", "2024-03-04"),
              ("2020-01-01", "2031-06-01"), ("2026-03-11T00:00:00", "2026-03-11T06:30:00"),
              ("2026-03-11T00:07:00", "2026-03-11T02:00:00"), ("2026-03-11", "2026-03-11"),
              ("1999-12-25", "2000-01-10"), ("1900-01-01", "2200-01-01"), ("2026-03-11T12:00:00", "2026-03-14T03:00:00")]
    ticks = []
    for lo, hi in ranges:
        span_s = G.to_seconds(pd(hi)) - G.to_seconds(pd(lo))
        for scale in G.SCALES:
            if scale in ("minutes", "hours") and span_s > 4 * 86400:
                continue  # millions of ticks; keep the corpus (and memory) bounded
            for step in list(G.STEPS[scale]) + [3, 7]:
                ticks.append({"lo": lo, "hi": hi, "scale": scale, "step": step,
                              **outcome(lambda lo=lo, hi=hi, scale=scale, step=step:
                                        [iso(x) for x in G.date_ticks(pd(lo), pd(hi), scale, step)])})
    ticks.append({"lo": "2026-01-01", "hi": "2026-02-01", "scale": "fortnights", "step": 1,
                  **outcome(lambda: G.date_ticks(date(2026, 1, 1), date(2026, 2, 1), "fortnights", 1))})
    ticks.append({"lo": "2026-01-01", "hi": "2026-02-01", "scale": "days", "step": 0,
                  **outcome(lambda: G.date_ticks(date(2026, 1, 1), date(2026, 2, 1), "days", 0))})
    rec["date_ticks"] = ticks

    labels = []
    for s in secs + [G.to_seconds(date(2026, 1, 1)), G.to_seconds(datetime(2026, 1, 1, 7, 5))]:
        for scale in G.SCALES:
            for long in (False, True):
                labels.append({"s": s, "scale": scale, "long": long, **outcome(lambda s=s, scale=scale, long=long: G.tick_label(s, scale, long))})
    rec["tick_label"] = labels

    # private helpers that shape the layout
    rec["period"] = []
    for t in ["2026-03-11", "2026-03-09", "2026-03-15", "2026-01-01", "2026-12-31", "2024-02-29"]:
        s = G.to_seconds(pd(t))
        for scale in G.SCALES:
            if scale in ("minutes", "hours"):
                continue
            rec["period"].append({"s": s, "scale": scale, "floor": G._period_floor(s, scale), "ceil": G._period_ceil(s, scale),
                                  "upper": G._upper_scale(scale) if scale != "years" else None,
                                  "label": G._upper_label(s, G._upper_scale(scale) or "years")})

    # ------------------------------------------------------------------ scheduling
    def T(id, duration, start=None, after=(), lag=0, label=None, milestone=False):
        return {"id": id, "label": label or id, "duration": duration, "start": start, "after": list(after), "lag": lag,
                "milestone": milestone}

    def run_schedule(sc):
        tasks = [G.Task(t["id"], t["label"], t["duration"], pd(t["start"]), tuple(t["after"]), t["lag"], None,
                        t["milestone"], None, None, i) for i, t in enumerate(sc["tasks"])]
        s = G.schedule(tasks, pd(sc.get("project_start")))
        return {
            "tasks": [[tid, {"start": iso(x.start), "finish": iso(x.finish), "latest_start": iso(x.latest_start),
                             "latest_finish": iso(x.latest_finish), "slack": x.slack, "critical": x.critical,
                             "duration": x.duration}] for tid, x in s.tasks.items()],
            "start": iso(s.start), "finish": iso(s.finish), "critical_links": [list(l) for l in s.critical_links],
            "order": list(s.order), "critical": s.critical, "paths": s.paths(), "paths1": s.paths(limit=1),
            "paths2": s.paths(limit=2), "critical_path": s.critical_path,
        }

    sched = []

    def sadd(name, tasks, project_start=None):
        sched.append({"name": name, "tasks": tasks, "project_start": project_start})

    sadd("chain", [T("a", 3, "2026-03-02"), T("b", 4, after=["a"]), T("c", 2, after=["b"])])
    sadd("diamond", [T("a", 3, "2026-03-02"), T("b", 4, after=["a"]), T("c", 4, after=["a"]), T("d", 1, after=["b", "c"])])
    sadd("tied_paths", [T("s", 2, "2026-01-01"), T("x", 5, after=["s"]), T("y", 5, after=["s"]), T("z", 5, after=["s"]),
                        T("e", 0, after=["x", "y", "z"], milestone=True)])
    sadd("milestones", [T("a", 3, "2026-03-02"), T("m", 0, after=["a"], milestone=True), T("b", 2, after=["m"]),
                        T("m2", 0, "2026-03-20", milestone=True)])
    sadd("lag_lead", [T("a", 5, "2026-03-02"), T("b", 3, after=["a"], lag=2), T("c", 3, after=["a"], lag=-2), T("d", 2, after=["b", "c"], lag=1)])
    sadd("start_constraint", [T("a", 5, "2026-03-02"), T("b", 3, "2026-04-01", after=["a"]), T("c", 3, "2026-02-01", after=["a"])])
    sadd("project_start", [T("a", 3), T("b", 4, after=["a"]), T("c", 2)], "2026-05-04")
    sadd("duplicate_deps", [T("a", 3, "2026-03-02"), T("b", 4, after=["a", "a"])])
    sadd("empty", [])
    sadd("dup_id", [T("a", 1, "2026-03-02"), T("a", 2, "2026-03-02")])
    sadd("unknown_dep", [T("a", 1, "2026-03-02", after=["nope"])])
    sadd("cycle2", [T("a", 1, after=["b"]), T("b", 1, after=["a"])])
    sadd("cycle3", [T("s", 1, "2026-03-02"), T("a", 1, after=["s", "c"]), T("b", 1, after=["a"]), T("c", 1, after=["b"])])
    sadd("self_cycle", [T("a", 1, after=["a"])])
    sadd("no_start", [T("a", 3), T("b", 2, after=["a"])])
    sadd("single", [T("a", 1, "2026-03-02")])
    sadd("single_milestone", [T("m", 0, "2026-03-02", milestone=True)])
    sadd("independent", [T("a", 3, "2026-03-02"), T("b", 7, "2026-03-04"), T("c", 1, "2026-03-01")])
    rng = random.Random(4041)
    for k in range(40):
        n = rng.randint(2, 30)
        tasks = []
        for i in range(n):
            pool = [f"t{j}" for j in range(i)]
            after = rng.sample(pool, min(len(pool), rng.choice([0, 1, 1, 2, 3]))) if pool else []
            start = None
            if not after or rng.random() < 0.15:
                start = (date(2026, 1, 1) + timedelta(days=rng.randint(0, 60))).isoformat()
            ms = rng.random() < 0.12
            tasks.append(T(f"t{i}", 0 if ms else rng.randint(1, 20), start, after, rng.choice([0, 0, 0, 1, -1, 2, 5]), milestone=ms))
        # shuffle declaration order sometimes: schedule must handle forward references
        if k % 4 == 3:
            order = list(range(n))
            rng.shuffle(order)
            tasks = [tasks[i] for i in order]
        sadd(f"random_{k:02d}", tasks, "2026-02-01" if k % 5 == 0 else None)
    rec["schedule"] = [{**sc, **outcome(lambda sc=sc: run_schedule(sc))} for sc in sched]

    # ------------------------------------------------------------------ pack_levels
    packs = []
    rng = random.Random(77)
    base = [[], [(10.0, 50.0)], [(10.0, 50.0), (10.0, 50.0)], [(0.0, 100.0), (20.0, 30.0), (60.0, 40.0), (200.0, 10.0)],
            [(5.0, 10.0), (5.0, 10.0), (5.0, 10.0)]]
    for items in base:
        packs.append(items)
    for _ in range(40):
        n = rng.randint(1, 25)
        packs.append([(round(rng.uniform(0, 600), 1) if rng.random() < 0.7 else float(rng.randint(0, 600)), round(rng.uniform(5, 160), 2)) for _ in range(n)])
    rec["pack_levels"] = []
    for items in packs:
        for pad, gap in ((5.0, 8.0), (0.0, 0.0), (2.5, 12.0)):
            rec["pack_levels"].append({"items": items, "pad": pad, "gap": gap, "out": G.pack_levels(items, pad, gap)})
    rec["pack_levels_default"] = [{"items": items, "out": G.pack_levels(items)} for items in packs]

    # ------------------------------------------------------------------ boxes, palettes
    boxes = [(0.0, 0.0, 10.0, 10.0), (5.0, 5.0, 15.0, 15.0), (10.0, 0.0, 20.0, 10.0), (11.0, 0.0, 20.0, 10.0),
             (0.0, 10.0, 10.0, 20.0), (0.0, 12.0, 10.0, 20.0), (-5.0, -5.0, 100.0, 100.0), (3.0, 3.0, 4.0, 4.0)]
    rec["boxes_overlap"] = [{"a": a, "b": b, "gap": gap, "out": G.boxes_overlap(a, b, gap)}
                            for a in boxes for b in boxes for gap in (0.0, 2.0, 5.5)]
    rec["boxes_overlap_default"] = [{"a": a, "b": b, "out": G.boxes_overlap(a, b)} for a in boxes for b in boxes]
    rec["palette_for"] = [{"theme": name, "out": enc({k: getattr(G.palette_for(th), k) for k in G.Palette.__dataclass_fields__}),
                           "bg": th.background} for name, th in THEMES.items()]
    rec["luminance"] = [{"in": c, "out": repr(G._luminance(c))} for c in
                        ["#fff", "#FFFFFF", "#000", "#1F2F57", "#abc", "zzz", "#12", "", "#C9DAF0", "#FF9F43", "123456"]]
    rec["safe_id"] = [{"in": s, "out": G._safe_id(s)} for s in ["abc", "a b", "a/b.c", "", "é", "x-y_z"]]
    rec["choose_step"] = [{"scale": sc, "pxs": repr(px), "min_px": repr(m), "out": list(G._choose_step(sc, px, m))}
                          for sc in G.DATE_SCALES for px in (0.00001, 0.0001, 0.0003, 0.001, 0.01) for m in (20.0, 36.0)]

    # ------------------------------------------------------------------ GanttChart scenes
    def apply_ops(g, ops):
        for op in ops:
            if op["op"] == "phase":
                with g.phase(op["label"]):
                    apply_ops(g, op["ops"])
            elif op["op"] == "task":
                kw = dict(op.get("kw", {}))
                for k in ("start", "end"):
                    if k in kw:
                        kw[k] = pd(kw[k])
                g.task(op["id"], op.get("label"), **kw)
            elif op["op"] == "milestone":
                kw = dict(op.get("kw", {}))
                if "date" in kw:
                    kw["date"] = pd(kw["date"])
                g.milestone(op["id"], op.get("label"), **kw)
            elif op["op"] == "schedule":
                g.schedule()
            else:
                raise ValueError(op)

    def dump_layout(lay):
        return {
            "scale": lay.scale, "step": lay.step, "start": iso(lay.start), "end": iso(lay.end),
            "ticks": [[iso(d), x] for d, x in lay.ticks],
            "bars": [[k, list(v)] for k, v in lay.bars.items()],
            "phases": [[k, list(v)] for k, v in lay.phases.items()],
            "labels": [[k, list(v)] for k, v in lay.labels],
            "arrows": [[p, s, [list(q) for q in pts]] for (p, s), pts in lay.arrows.items()],
            "obstacles": [list(b) for b in lay.obstacles],
            "today_x": lay.today_x, "warnings": list(lay.warnings),
            "schedule_critical": lay.schedule.critical, "schedule_finish": iso(lay.schedule.finish),
            "schedule_start": iso(lay.schedule.start),
        }

    def run_chart(sc):
        opts = dict(sc.get("opts", {}))
        for k in ("start", "end", "today"):
            if k in opts:
                opts[k] = pd(opts[k])
        if "origin" in opts:
            opts["origin"] = tuple(opts["origin"])
        d = Diagram(sc["title"], theme=sc.get("theme", "pastel_light"))
        caught = []
        with warnings.catch_warnings(record=True) as w:
            warnings.simplefilter("always")
            g = G.GanttChart(d, **opts)
            apply_ops(g, sc["ops"])
            lay = g.draw() if sc.get("draw", True) else None
            caught = [str(x.message) for x in w]
        res = {"warnings": caught}
        if lay is not None:
            res["layout"] = dump_layout(lay)
            res["svg"] = d.render_svg()
            res["shapes"] = len(d.shapes)
            res["edges"] = len(d.edges)
            res["edge_meta"] = [[str(k), str(v)] for e in d.edges[:3] for k, v in e.metadata.items()]
            res["ids"] = [s.id for s in d.shapes if s.id.endswith(("-finish", "-start")) or "-finish-" in s.id or "-start-" in s.id][:40]
            if sc.get("redraw"):
                try:
                    g.draw()
                except Exception as e:  # noqa: BLE001
                    res["redraw"] = {"error": type(e).__name__, "message": str(e)}
                try:
                    g.task("late", duration=1, start=date(2026, 1, 1))
                except Exception as e:  # noqa: BLE001
                    res["late_task"] = {"error": type(e).__name__, "message": str(e)}
        return res

    def P(label, *ops):
        return {"op": "phase", "label": label, "ops": list(ops)}

    def Tk(id, label=None, **kw):
        return {"op": "task", "id": id, "label": label, "kw": kw}

    def M(id, label=None, **kw):
        return {"op": "milestone", "id": id, "label": label, "kw": kw}

    launch = [
        P("Discovery", Tk("research", "User research", start="2026-03-02", duration=10, progress=1.0),
          Tk("spec", "Product spec", after="research", duration=5, progress=1.0),
          Tk("arch", "Architecture review", after="research", duration=4, progress=1.0)),
        M("signoff", "Spec sign-off", after=["spec", "arch"]),
        P("Build", Tk("api", "Backend API", after="signoff", duration=20, progress=0.45),
          Tk("ui", "Web client", after="signoff", duration=15, progress=0.6),
          Tk("data", "Data migration", after="signoff", duration=8, progress=0.8),
          Tk("integ", "Integration tests", after=["api", "ui"], duration=6)),
        P("Launch", Tk("docs", "Docs and training", after="ui", duration=7),
          Tk("beta", "Private beta", after=["integ", "data"], duration=10),
          Tk("fix", "Beta fixes", after="beta", duration=5)),
        M("ga", "General availability", after=["fix", "docs"]),
    ]
    charts = []

    def cadd(name, ops, opts=None, theme="pastel_light", draw=True, **extra):
        charts.append({"name": name, "title": name, "theme": theme, "opts": opts or {}, "ops": ops, "draw": draw, **extra})

    cadd("example_launch", launch, {"today": "2026-03-30", "width": 760, "origin": [40, 40]})
    cadd("launch_dark", launch, {"today": "2026-03-30"}, theme="nord")
    cadd("launch_dark2", launch, {"today": "2026-03-30", "critical": False, "legend": False}, theme="iiot_dark_gold")
    cadd("launch_days", launch, {"scale": "days", "day_width": 22.0})
    cadd("launch_weeks", launch, {"scale": "weeks", "width": 900})
    cadd("launch_months", launch, {"scale": "months", "width": 400})
    cadd("launch_years", launch, {"scale": "years", "width": 300})
    cadd("launch_narrow", launch, {"width": 200})
    cadd("launch_wide", launch, {"width": 2400, "font_size": 14.0})
    cadd("launch_small_font", launch, {"font_size": 9.0, "row_height": 20.0, "today": "2026-04-15"})
    cadd("launch_label_width", launch, {"label_width": 90.0, "label_header": "Work item", "origin": [10.5, 20.25]})
    cadd("launch_no_header", launch, {"label_header": ""})
    cadd("launch_range", launch, {"start": "2026-02-01", "end": "2026-09-30", "today": "2026-12-01"})
    cadd("launch_palette", launch, {"palette": {"bar": "#ddeeff", "today": "#00AA00", "critical": "#990000"}, "today": "2026-04-01"})
    cadd("launch_tall_rows", launch, {"row_height": 41.5})
    cadd("launch_dayw_fraction", launch, {"day_width": 7.3, "today": "2026-04-01"})
    cadd("nested_phases", [
        P("Outer", Tk("a", start="2026-03-02", duration=3), P("Inner", Tk("b", after="a", duration=4, progress=0.5), M("mm", after="b"),
                                                          P("Deep", Tk("c", "Deep task", after="mm", duration=2, color="#88CC88"))),
          Tk("d", "After inner", after="a", duration=9, progress=0.0)),
        P("Empty"), Tk("loose", "Loose task", after="d", duration=1), M("end", "End", date="2026-04-30", color="#112233")])
    cadd("single_task", [Tk("only", "Only task", start="2026-03-02", duration=1)])
    cadd("single_milestone", [M("m", "Just a milestone", date="2026-03-02")])
    cadd("milestone_chain", [Tk("a", start="2026-03-02", duration=2), M("m1", after="a"), M("m2", after="m1"), M("m3", after="m2"),
                             Tk("b", after="m3", duration=2), M("m4", date="2026-03-03")])
    cadd("end_given", [Tk("a", start="2026-03-02", end="2026-03-06"), Tk("b", after="a", duration=3, lag=2), Tk("c", after="a", duration=3, lag=-1)])
    cadd("lag_lead", [Tk("a", start="2026-03-02", duration=6), Tk("b", after="a", lag=4, duration=3), Tk("c", after="a", lag=-3, duration=3),
                      Tk("d", after=["b", "c"], duration=2)], {"day_width": 30.0})
    cadd("progress_edge", [Tk("a", start="2026-03-02", duration=4, progress=0.0), Tk("b", start="2026-03-03", duration=4, progress=1.0),
                           Tk("c", start="2026-03-04", duration=4, progress=0.333), Tk("d", start="2026-03-05", duration=4, progress=0.005),
                           Tk("e", start="2026-03-05", duration=4, progress=0.125), Tk("f", start="2026-03-05", duration=4, progress=0.625)])
    cadd("fanout", [Tk("a", start="2026-03-02", duration=6)] + [Tk(f"f{i}", after="a", duration=2 + i) for i in range(8)] +
         [Tk("join", after=[f"f{i}" for i in range(8)], duration=2)])
    cadd("fanin_milestones", [Tk(f"s{i}", start="2026-03-02", duration=3 + 2 * i) for i in range(6)] + [M("sync", after=[f"s{i}" for i in range(6)]),
                                                                                                    Tk("after", after="sync", duration=2)])
    cadd("back_and_forth", [Tk("a", start="2026-03-10", duration=3), Tk("b", start="2026-03-02", duration=3), Tk("c", after=["a", "b"], duration=2),
                            Tk("d", start="2026-03-02", duration=12), Tk("e", after="d", duration=1)])
    cadd("forward_ref_error", [Tk("a", after="zzz", duration=2, start="2026-03-02")])
    cadd("unlabeled", [Tk("a"), ] if False else [Tk("a", duration=2, start="2026-03-02"), Tk("b a/b", duration=2, after="a"), Tk("b_a_b", duration=2, after="b a/b")])
    cadd("markup_labels", [Tk("a", "**Bold** task", start="2026-03-02", duration=3), Tk("b", "Long label that wraps at the configured maximum width", after="a", duration=3)],
         {"label_width": 80.0})
    cadd("tall_label_rows", [Tk("a", "A very long label that has to wrap over several lines to fit in the label column", start="2026-03-02", duration=3),
                             Tk("b", "short", after="a", duration=3)], {"label_width": 70.0})
    cadd("redraw_checks", launch[:2], {}, redraw=True)
    cadd("no_draw", launch[:2], {}, draw=False)
    cadd("cycle_error", [Tk("a", after="b", duration=1), Tk("b", after="a", duration=1)])
    cadd("empty_error", [])
    cadd("dup_error", [Tk("a", start="2026-03-02", duration=1), Tk("a", start="2026-03-02", duration=1)])
    cadd("no_start_error", [Tk("a", duration=1)])
    cadd("start_before_end", [Tk("a", start="2026-03-02", duration=1)], {"start": "2026-03-10", "end": "2026-03-01"})
    cadd("bad_scale", [Tk("a", start="2026-03-02", duration=1)], {"scale": "hours"})
    cadd("bad_width", [Tk("a", start="2026-03-02", duration=1)], {"width": 0})
    cadd("bad_day_width", [Tk("a", start="2026-03-02", duration=1)], {"day_width": -1.0})
    cadd("bad_row_height", [Tk("a", start="2026-03-02", duration=1)], {"row_height": 10.0})
    cadd("bad_palette", [Tk("a", start="2026-03-02", duration=1)], {"palette": {"nope": "#fff", "also_bad": "#000"}})
    cadd("bad_task_duration0", [Tk("a", start="2026-03-02", duration=0)])
    cadd("bad_task_nodur", [Tk("a", start="2026-03-02")])
    cadd("bad_task_both", [Tk("a", start="2026-03-02", end="2026-03-04", duration=3)])
    cadd("bad_task_end_nostart", [Tk("a", end="2026-03-04")])
    cadd("bad_task_end_before", [Tk("a", start="2026-03-04", end="2026-03-02")])
    cadd("bad_task_progress", [Tk("a", start="2026-03-02", duration=2, progress=1.5)])
    cadd("bad_task_id", [Tk("", start="2026-03-02", duration=2)])
    cadd("bad_task_datetime", [Tk("a", start="2026-03-02T10:00:00", duration=2)])
    rng = random.Random(9090)
    for k in range(24):
        n = rng.randint(3, 28)
        ops = []
        flat = []
        for i in range(n):
            pool_all = [f"t{j}" for j in range(i)]
            after = rng.sample(pool_all, min(len(pool_all), rng.choice([0, 1, 1, 2, 3]))) if pool_all else []
            start = (date(2026, 1, 1) + timedelta(days=rng.randint(0, 50))).isoformat()
            if rng.random() < 0.12:
                kw = {"after": after} if after else {"date": start}
                flat.append({"op": "milestone", "id": f"t{i}", "label": f"M{i}", "kw": kw})
                continue
            kw = {}
            if after:
                kw["after"] = after
            if not after or rng.random() < 0.1:
                kw["start"] = start
            kw["duration"] = rng.randint(1, 18)
            if after and rng.random() < 0.2:
                kw["lag"] = rng.choice([-2, -1, 1, 3])
            if rng.random() < 0.5:
                kw["progress"] = rng.choice([0.0, 0.25, 0.5, 0.75, 1.0])
            flat.append({"op": "task", "id": f"t{i}", "label": f"Task {i}" if rng.random() < 0.8 else None, "kw": kw})
        # group runs of consecutive rows into phases
        i = 0
        while i < len(flat):
            if rng.random() < 0.3:
                run = rng.randint(1, 5)
                ops.append(P(f"Phase {i}", *flat[i:i + run]))
                i += run
            else:
                ops.append(flat[i])
                i += 1
        opts = {"width": rng.choice([500, 720, 1000, 1600]), "today": "2026-02-10" if k % 2 else None,
                "critical": k % 5 != 4, "legend": k % 7 != 6}
        opts = {kk: v for kk, v in opts.items() if v is not None}
        cadd(f"random_{k:02d}", ops, opts, theme=rng.choice(["pastel_light", "nord", "iiot_dark_gold", "pastel_light"]))
    rec["charts"] = [{**sc, **outcome(lambda sc=sc: run_chart(sc))} for sc in charts]

    # ------------------------------------------------------------------ Timeline scenes
    def run_timeline(sc):
        opts = dict(sc.get("opts", {}))
        for k in ("start", "end"):
            if k in opts:
                opts[k] = pd(opts[k])
        if "origin" in opts:
            opts["origin"] = tuple(opts["origin"])
        d = Diagram(sc["title"], theme=sc.get("theme", "pastel_light"))
        t = G.Timeline(d, **opts)
        for op in sc["ops"]:
            kw = dict(op.get("kw", {}))
            if op["op"] == "event":
                t.event(pd(op["when"]), op["label"], **kw)
            else:
                t.span(pd(op["start"]), pd(op["end"]), op["label"], **kw)
        lay = t.draw()
        res = {
            "layout": {
                "scale": lay.scale, "step": lay.step, "ticks": [list(x) for x in lay.ticks],
                "events": [[a, b, c, e, list(f)] for a, b, c, e, f in lay.events],
                "stems": [[list(a), list(b)] for a, b in lay.stems],
                "labels": [[k, list(v)] for k, v in lay.labels],
                "spans": [[k, list(v)] for k, v in lay.spans],
            },
            "svg": d.render_svg(),
        }
        if sc.get("redraw"):
            try:
                t.draw()
            except Exception as e:  # noqa: BLE001
                res["redraw"] = {"error": type(e).__name__, "message": str(e)}
            try:
                t.event(pd("2026-01-01"), "late")
            except Exception as e:  # noqa: BLE001
                res["late_event"] = {"error": type(e).__name__, "message": str(e)}
            try:
                t.span(pd("2026-01-01"), pd("2026-01-02"), "late")
            except Exception as e:  # noqa: BLE001
                res["late_span"] = {"error": type(e).__name__, "message": str(e)}
        return res

    def Ev(when, label, **kw):
        return {"op": "event", "when": when, "label": label, "kw": kw}

    def Sp(start, end, label, **kw):
        return {"op": "span", "start": start, "end": end, "label": label, "kw": kw}

    tls = []

    def tadd(name, ops, opts=None, theme="pastel_light", **extra):
        tls.append({"name": name, "title": name, "theme": theme, "opts": opts or {}, "ops": ops, **extra})

    trains = [("26.1", "2026-01-05", "2026-02-23"), ("26.2", "2026-02-16", "2026-04-06"), ("26.3", "2026-03-30", "2026-05-18"),
              ("26.4", "2026-05-11", "2026-06-29"), ("26.5", "2026-06-22", "2026-08-10"), ("26.6", "2026-08-03", "2026-09-21"),
              ("26.7", "2026-09-14", "2026-11-02"), ("26.8", "2026-10-26", "2026-12-14")]
    ops = []
    for name, cut, rel in trains:
        ops.append(Sp(cut, rel, f"Train {name}"))
        ops.append(Ev(rel, f"**{name}** release", marker="diamond"))
        ops.append(Ev((date.fromisoformat(rel) - timedelta(days=14)).isoformat(), f"{name} code freeze", side="below"))
    ops += [Ev("2026-03-03", "26.1.1 hotfix", color="#B03A2E"), Ev("2026-07-21", "26.4.2 security fix", color="#B03A2E")]
    tadd("release_trains", ops, {"width": 1100, "origin": [40, 40], "label_width": 150})
    tadd("release_trains_dark", ops, {"width": 700}, theme="nord")
    inc = [("13:58", "Primary DB disk latency climbs"), ("14:02", "**Alert:** p99 latency > 2 s"), ("14:04", "On-call engineer paged"),
           ("14:07", "Incident declared, SEV-2"), ("14:09", "Automatic failover starts"), ("14:12", "Failover stalls: replica lag 40 s"),
           ("14:21", "Writes paused; manual promotion"), ("14:34", "Replica promoted to primary"), ("14:52", "Error rate back to baseline"),
           ("15:30", "Incident resolved")]
    comms = [("14:10", "Status page: investigating"), ("14:25", "Status page: writes paused"), ("14:40", "Status page: monitoring"),
             ("15:32", "Status page: resolved")]
    ops = [Sp("2026-04-14T14:02:00", "2026-04-14T14:52:00", "Customer impact: failed writes", color="#BF616A"),
           Sp("2026-04-14T14:52:00", "2026-04-14T15:30:00", "Degraded: elevated latency", color="#EBCB8B")]
    ops += [Ev(f"2026-04-14T{h}:00", l) for h, l in inc]
    ops += [Ev(f"2026-04-14T{h}:00", l, side="below", color="#5E81AC") for h, l in comms]
    tadd("incident", ops, {"width": 1000, "origin": [40, 40], "label_width": 160}, theme="nord")
    tadd("incident_hours", ops, {"width": 1000, "scale": "hours"}, theme="nord")
    tadd("incident_minutes", ops, {"width": 1400, "scale": "minutes"})
    tadd("one_event_date", [Ev("2026-03-11", "Only event")])
    tadd("one_event_datetime", [Ev("2026-03-11T09:30:00", "Only event")])
    tadd("one_event_below_bold", [Ev("2026-03-11", "Bold below", side="below", bold=True, marker="diamond")])
    tadd("two_same_instant", [Ev("2026-03-11", "First"), Ev("2026-03-11", "Second"), Ev("2026-03-11", "Third", side="below"), Ev("2026-03-11", "Fourth", side="below")])
    tadd("only_span", [Sp("2026-03-01", "2026-03-20", "Window")])
    tadd("spans_lanes", [Sp("2026-03-01", "2026-03-10", "A"), Sp("2026-03-05", "2026-03-15", "B overlapping a lot"), Sp("2026-03-12", "2026-03-30", "C"),
                         Sp("2026-03-02", "2026-03-04", "A very long label for a short span"), Sp("2026-03-16", "2026-03-18", "D", color="#118833")])
    tadd("range_given", [Ev("2026-03-11", "mid")], {"start": "2026-03-01", "end": "2026-03-31", "width": 600})
    tadd("range_datetime", [Ev("2026-03-11T12:00:00", "noon")], {"start": "2026-03-11T00:00:00", "end": "2026-03-12T00:00:00", "width": 800})
    tadd("years", [Ev("2001-06-01", "a"), Ev("2012-01-01", "b"), Ev("2020-03-03", "c", side="below"), Ev("2026-12-12", "d")], {"width": 800})
    tadd("years_long", [Ev("1850-06-01", "a"), Ev("2250-01-01", "b")], {"width": 600})
    tadd("months", [Ev("2026-01-10", "Jan"), Ev("2026-06-10", "Jun", side="below"), Ev("2026-09-30", "Sep")], {"width": 700})
    tadd("weeks", [Ev("2026-03-02", "Mon"), Ev("2026-03-24", "Tue", side="below")], {"width": 600})
    tadd("scale_months", [Ev("2026-01-10", "Jan"), Ev("2026-12-10", "Dec")], {"width": 500, "scale": "months"})
    tadd("scale_days", [Ev("2026-03-01", "d1"), Ev("2026-03-09", "d2")], {"width": 900, "scale": "days"})
    tadd("scale_weeks", [Ev("2026-03-01", "d1"), Ev("2026-05-09", "d2")], {"width": 500, "scale": "weeks"})
    tadd("scale_years", [Ev("2016-03-01", "d1"), Ev("2026-05-09", "d2")], {"width": 500, "scale": "years"})
    tadd("scale_too_tight", [Ev("2016-03-01", "d1"), Ev("2026-05-09", "d2")], {"width": 100, "scale": "days"})
    tadd("narrow_auto", [Ev("2016-03-01", "d1"), Ev("2026-05-09", "d2")], {"width": 60})
    tadd("tight_labels", [Ev(f"2026-03-{d:02d}", f"E{d}") for d in range(1, 29)], {"width": 500, "label_width": 40.0, "font_size": 10.0})
    tadd("wrapped", [Ev("2026-03-01", "A long label that must wrap onto multiple lines in the flag"), Ev("2026-03-03", "Another long label wrapping too", side="below")],
         {"width": 700, "label_width": 90.0, "font_size": 13.0})
    tadd("dated_midnight_ticks", [Ev("2026-03-11T00:00:00", "start"), Ev("2026-03-13T00:00:00", "end")], {"width": 900})
    tadd("redraw_checks", [Ev("2026-03-11", "x")], redraw=True)
    rng = random.Random(31337)
    for k in range(20):
        n = rng.randint(1, 30)
        base = datetime(2026, 1, 1) + timedelta(days=rng.randint(0, 300))
        span_days = rng.choice([0.05, 0.5, 3, 40, 400, 4000])
        ops = []
        for i in range(n):
            t = base + timedelta(seconds=rng.randint(0, int(span_days * 86400)))
            when = t.replace(microsecond=0).isoformat() if span_days < 5 else t.date().isoformat()
            ops.append(Ev(when, rng.choice(["Short", "Medium length label", "**Bold** label with words that will wrap"]) + f" {i}",
                          side=rng.choice(["above", "below"]), marker=rng.choice(["dot", "diamond"]), bold=rng.random() < 0.2))
        for i in range(rng.randint(0, 6)):
            a = base + timedelta(seconds=rng.randint(0, int(span_days * 86400)))
            b = a + timedelta(seconds=rng.randint(60, max(120, int(span_days * 86400 / 3))))
            fm = (lambda x: x.replace(microsecond=0).isoformat()) if span_days < 5 else (lambda x: x.date().isoformat())
            if fm(a) == fm(b):
                continue
            ops.append(Sp(fm(a), fm(b), f"Span {i}", **({"color": "#445566"} if i % 2 else {})))
        tadd(f"random_{k:02d}", ops, {"width": rng.choice([500, 900, 1400]), "label_width": rng.choice([100.0, 170.0])},
             theme=rng.choice(["pastel_light", "nord", "iiot_dark_gold"]))
    # errors
    tadd("empty_error", [])
    tadd("bad_scale", [Ev("2026-03-11", "x")], {"scale": "fortnights"})
    tadd("bad_width", [Ev("2026-03-11", "x")], {"width": 0})
    tadd("bad_label_width", [Ev("2026-03-11", "x")], {"label_width": -3.0})
    tadd("bad_end", [Ev("2026-03-11", "x")], {"start": "2026-03-11", "end": "2026-03-11"})
    tadd("bad_side", [Ev("2026-03-11", "x", side="left")])
    tadd("bad_marker", [Ev("2026-03-11", "x", marker="star")])
    tadd("bad_span", [Sp("2026-03-11", "2026-03-11", "x")])
    tadd("bad_palette", [Ev("2026-03-11", "x")], {"palette": {"zzz": "#fff"}})
    rec["timelines"] = [{**sc, **outcome(lambda sc=sc: run_timeline(sc))} for sc in tls]

    text = json.dumps({"python": sys.version.split()[0], **rec}, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    ctx.write_text("units/gantt.json", text + "\n")
    return {k: len(v) for k, v in rec.items()}
