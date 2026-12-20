"""Unit records for labels.py: label placement, fitting, group titles, edge badges."""
from __future__ import annotations

import random
from types import SimpleNamespace as NS


def export(ctx) -> dict:
    from diagrams_as_code import labels as L
    from diagrams_as_code.geometry import PathKind, Point, Rect, RoutedPath

    rnd = random.Random(20261223)

    def R(x):
        return repr(float(x))

    def rect_enc(r):
        return None if r is None else [R(r.x), R(r.y), R(r.width), R(r.height)]

    def block_enc(b):
        if b is None:
            return None
        return {"width": R(b.width), "height": R(b.height), "size": R(b.style.size), "lines": len(b.lines),
                "text": ["".join(getattr(r, "text", "$") for r in ln.runs) for ln in b.lines],
                "baselines": [R(v) for v in b.baselines(0.0)], "svg": b.to_svg(10.0, 20.0)}

    def label_enc(nl):
        return {"position": nl.position, "block": block_enc(nl.block), "icon_size": R(nl.icon_size), "fits": nl.fits,
                "needed_width": R(nl.needed_width), "needed_height": R(nl.needed_height),
                "content_height": R(nl.content_height)}

    def call(fn, enc=lambda v: v):
        try:
            return {"out": enc(fn())}
        except Exception as e:  # noqa: BLE001
            return {"error": type(e).__name__, "message": str(e)}

    out: dict = {"constants": {
        "INSIDE_SIZES": [R(v) for v in L.INSIDE_SIZES], "BELOW_SIZES": [R(v) for v in L.BELOW_SIZES],
        "INSIDE_WEIGHT": L.INSIDE_WEIGHT, "BELOW_WEIGHT": L.BELOW_WEIGHT, "PAD_X": R(L.PAD_X), "PAD_Y": R(L.PAD_Y),
        "ICON_GAP": R(L.ICON_GAP), "BELOW_GAP": R(L.BELOW_GAP), "BELOW_MIN_WIDTH": R(L.BELOW_MIN_WIDTH),
        "LINE_HEIGHT": R(L.LINE_HEIGHT), "BADGE_FONT_SIZE": R(L.BADGE_FONT_SIZE), "BADGE_WEIGHT": L.BADGE_WEIGHT,
        "BADGE_PAD_X": R(L.BADGE_PAD_X), "GROUP_TITLE_SIZE": R(L.GROUP_TITLE_SIZE),
        "GROUP_TITLE_BASELINE": R(L.GROUP_TITLE_BASELINE), "GROUP_TITLE_INSET": R(L.GROUP_TITLE_INSET),
        "PLATE_KINDS": sorted(L.PLATE_KINDS)}}

    # ---- shape_kind / label_position / label_valign ----
    out["kinds"] = []
    for kind in [None, "", "box", "Cylinder", "SERVER-RACK", "server_rack", "database", "cloud", "diamond", "icon",
                 "Icon", "db", "my-kind", "decision"]:
        for lp in ["auto", "inside", "below", "bottom", "top", "weird", None]:
            ns = NS(bounds=Rect(0.0, 0.0, 100.0, 50.0), label="x")
            if kind is not None:
                ns.kind = kind
            if lp is not None:
                ns.label_position = lp
            out["kinds"].append({"kind": kind, "lp": lp, "shape_kind": L.shape_kind(ns), "position": L.label_position(ns),
                                 "valign": L.label_valign(ns)})
    bare = NS(bounds=Rect(0.0, 0.0, 10.0, 10.0))
    out["bare"] = {"kind": L.shape_kind(bare), "position": L.label_position(bare), "valign": L.label_valign(bare)}

    # ---- label_area ----
    out["label_area"] = []
    for kind in ["box", "cylinder", "database", "cloud", "diamond", "server_rack", "icon", "other"]:
        for (x, y, w, h) in [(60.0, 80.0, 140.0, 70.0), (0.0, 0.0, 30.0, 20.0), (-5.5, 3.25, 200.0, 33.0),
                             (10.0, 10.0, 0.0, 0.0), (1.0, 2.0, 100.0, 10.0)] + \
                [(rnd.uniform(-50, 50), rnd.uniform(-50, 50), rnd.uniform(5, 300), rnd.uniform(5, 200)) for _ in range(3)]:
            for md in [None, {}, {"num_tiers": 5}, {"num_tiers": 0}, {"num_tiers": 1}, {"num_tiers": 2.7}, {"num_tiers": "4"}]:
                ns = NS(kind=kind, bounds=Rect(x, y, w, h))
                if md is not None:
                    ns.metadata = md
                if kind == "database" or md is None or md == {}:
                    out["label_area"].append({"kind": kind, "rect": [x, y, w, h], "md": md,
                                              "out": call(lambda: L.label_area(ns), rect_enc)})

    # ---- node_label / inside_icon_size / below_label_extent ----
    out["node_label"] = []
    labels = ["", "Primary Store", "A fairly long cloud region name", "Gateway", "x", "two\nlines",
              "**Bold** label with *italic*", "$E_{t+1}$", "Supercalifragilisticexpialidocious", "Wrap me please now",
              "Lorem ipsum dolor sit amet consectetur adipiscing elit sed do"]
    kinds = ["box", "cylinder", "database", "server_rack", "cloud", "diamond", "icon"]
    sizes = [(140.0, 70.0), (80.0, 40.0), (200.0, 120.0), (30.0, 20.0), (0.0, 0.0), (140.0, 20.0)]
    n = 0
    for kind in kinds:
        for (w, h) in sizes:
            for label in labels:
                for icon in (None, "database"):
                    for lp in ("auto", "bottom", "top"):
                        n += 1
                        if (n % 5) != 0 and not (label in ("Primary Store", "") and lp == "auto"):
                            continue
                        md = rnd.choice([None, None, {"icon_size": 20.0}, {"font_size": 11.0}, {"font_size": 0},
                                         {"num_tiers": 4}])
                        ns = NS(kind=kind, bounds=Rect(60.0, 80.0, w, h), label=label, icon=icon, label_position=lp,
                                metadata=md or {}, style=None, parent=None)
                        out["node_label"].append({
                            "kind": kind, "bounds": [60.0, 80.0, w, h], "label": label, "icon": icon, "lp": lp,
                            "md": md, "label_out": call(lambda: L.node_label(ns), label_enc),
                            "icon_size": call(lambda: L.inside_icon_size(ns), R),
                            "extent": call(lambda: L.below_label_extent(ns), lambda t: [R(t[0]), R(t[1])])})

    # pinned font size via metadata, style and parent chain
    out["pinned"] = []
    inner = NS(child_style=None, parent=None)
    mid = NS(child_style=NS(font_size=10.0), parent=inner)
    top = NS(child_style=NS(font_size=None), parent=None)
    chains = {"none": None, "child_style": mid, "empty_chain": top, "deep": NS(child_style=None, parent=mid)}
    for cname, parent in chains.items():
        for style in (None, NS(font_size=None), NS(font_size=12.0)):
            for md in ({}, {"font_size": 11.0}, {"font_size": 14.0}):
                for lp in ("auto", "bottom"):
                    ns = NS(kind="box", bounds=Rect(0.0, 0.0, 120.0, 60.0), label="Pinned label text here", icon=None,
                            label_position=lp, metadata=md, style=style, parent=parent)
                    out["pinned"].append({
                        "chain": cname, "style": None if style is None else style.font_size, "md": md, "lp": lp,
                        "out": call(lambda: L.node_label(ns), label_enc)})

    # ---- group titles ----
    out["group_title"] = []
    for label in ["Group", "A much longer group title that goes on", "$\\Omega$ layer", "", "two\nlines"]:
        out["group_title"].append({"label": label, "block": block_enc(L.group_title_block(label))})
        for inset in (None, 0.0, 8.5):
            g = NS(label=label if label else None, bounds=Rect(10.0, 20.0, 300.0, 200.0))
            r = L.group_title_rect(g) if inset is None else L.group_title_rect(g, inset)
            out["group_title"].append({"label": label, "inset": inset, "rect": rect_enc(r)})
    out["group_title"].append({"label": None, "inset": None,
                               "rect": rect_enc(L.group_title_rect(NS(label=None, bounds=Rect(0.0, 0.0, 1.0, 1.0))))})

    # ---- badges ----
    out["badge"] = []
    for label in ["x", "HTTP/2", "A longer badge label for wrapping", "$g_k \\leq 0$", "", "two\nlines"]:
        for fs in (None, 10.0, 12.0, 8.5):
            for mw in (None, 40.0, 80.0):
                for h, px in ((None, None), (18.0, 8.0), (30.0, 4.0), (10.0, 0.0)):
                    args, kw = [label], {}
                    if fs is not None:
                        args.append(fs)
                        if h is not None:
                            args.append(h)
                            args.append(px)
                    if mw is not None:
                        kw["max_width"] = mw
                    out["badge"].append({
                        "label": label, "fs": fs, "h": h, "px": px, "mw": mw,
                        "block": block_enc(L.badge_block(label, *([fs] if fs is not None else []), **kw)),
                        "size": [R(v) for v in L.badge_size(*args, **kw)]})

    out["edge_badge"] = []
    paths = [RoutedPath(PathKind.POLYLINE, [Point(0.0, 0.0), Point(100.0, 0.0), Point(100.0, 50.0)], 0.0),
             RoutedPath(PathKind.POLYLINE, [Point(10.0, 10.0), Point(50.0, 70.0)], 0.0),
             RoutedPath(PathKind.BEZIER_CHAIN, [Point(5.0, 5.0)], 0.0), RoutedPath(PathKind.POLYLINE, [], 0.0)]
    owner = object()
    for pi, path in enumerate(paths):
        for label in (None, "", "GET /items", "A longer edge label to wrap"):
            for extra in ({}, {"owner": True}, {"anchor": (33.0, 44.0)}, {"wrap": 50.0},
                          {"md": {"font_size": 12.0, "badge_height": 24.0}}, {"md": {"font_size": 8}},
                          {"anchor": (1.5, 2.5), "wrap": 30.0, "md": {"badge_height": 40}}):
                e = NS(label=label, metadata=extra.get("md", {}))
                if "owner" in extra:
                    e._label_owner = owner
                if "anchor" in extra:
                    e._label_anchor = Point(*extra["anchor"])
                if "wrap" in extra:
                    e._label_wrap = extra["wrap"]
                out["edge_badge"].append({"path": pi, "label": label, "extra": extra,
                                          "out": call(lambda: L.edge_badge_rect(e, path), rect_enc)})
    out["edge_badge_paths"] = [[p.kind.value, [[q.x, q.y] for q in p.points]] for p in paths]
    ctx.write_json("units/labels.json", out)
    return {"cases": sum(len(v) if isinstance(v, list) else 1 for v in out.values())}
