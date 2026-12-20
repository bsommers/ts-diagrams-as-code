"""Unit records for shapes.py: ShapeLibrary shapes, badges, the icon catalog and render_icon."""
from __future__ import annotations

import random
import tempfile
from pathlib import Path


def export(ctx) -> dict:
    from diagrams_as_code.shapes import ShapeLibrary, ShapeRenderer
    from diagrams_as_code.theme import get_theme, list_themes

    rnd = random.Random(20261224)

    def call(fn):
        try:
            return {"out": fn()}
        except Exception as e:  # noqa: BLE001
            msg = e.args[0] if isinstance(e, KeyError) else str(e)
            return {"error": type(e).__name__, "message": msg}

    lib = ShapeLibrary()
    out: dict = {"same_alias": ShapeRenderer is ShapeLibrary}

    # ---- catalog ----
    out["catalog"] = [[k, v[0], v[1]] for k, v in ShapeLibrary._ICON_CATALOG.items()]
    out["aliases"] = [[k, v] for k, v in ShapeLibrary._ICON_ALIASES.items()]
    out["canonical"] = sorted(ShapeLibrary._CANONICAL_ICONS)
    out["list_icons"] = lib.list_icons()
    probe = ["sensor", " Sensor ", "SENSOR", "edge", "Gateway/Edge", "k8s", "nope", "", "  ", "robot", "Robot", "LB",
             "database/influx", "sparkles", "x\ty", "\u00e9", "milestone", "escalation"]
    out["has_icon"] = [{"name": n, "out": lib.has_icon(n)} for n in probe]

    # ---- every icon via render_icon ----
    names = list(ShapeLibrary._ICON_CATALOG) + list(ShapeLibrary._ICON_ALIASES)
    out["icons"] = []
    combos = [(0.0, 0.0, 24.0, "#FFC000", 2.0), (10.5, -3.25, 16.0, "#112233", 1.5), (100.0, 50.0, 48.0, "rgb(1, 2, 3)", 0.75),
              (-0.0, 1e-07, 12.5, "currentColor", 3.0), (1234.5678, 0.1 + 0.2, 7.0, "red", 2.0)]
    for name in names:
        for (x, y, size, color, sw) in combos:
            out["icons"].append({"name": name, "args": [x, y, size, color, sw], **call(lambda: lib.render_icon(name, x, y, size, color, sw))})
        out["icons"].append({"name": name, "args": None, **call(lambda: lib.render_icon(name, 1.0, 2.0))})
        out["icons"].append({"name": " " + name.upper() + " ", "args": None, **call(lambda: lib.render_icon(" " + name.upper() + " ", 1.0, 2.0))})
    out["icon_errors"] = [{"name": n, "args": a, **call(lambda: lib.render_icon(n, *a))}
                          for n, a in [("sensor", (0.0, 0.0, 0.0)), ("sensor", (0.0, 0.0, -4.0)), ("missing", (0.0, 0.0)),
                                       ("", (0.0, 0.0)), ("O'Brien", (0.0, 0.0)), ("sensor", (0.0, 0.0, 1e-9))]]
    # glyph content with an int stroke width (as the Python icon tests do)
    out["content_int"] = [{"name": n, "out": lib._render_icon_content(n, "currentColor", 2)} for n in ShapeLibrary._ICON_CATALOG]
    out["content_float"] = [{"name": n, "out": lib._render_icon_content(n, "#ABCDEF", 1.25)} for n in ShapeLibrary._ICON_CATALOG]
    out["content_unhandled"] = call(lambda: lib._render_icon_content("nonesuch", "#000", 2.0))

    # ---- convenience helpers ----
    helpers = ["render_sensor", "render_gateway", "render_edge", "render_broker", "render_database_icon",
               "render_influx_icon", "render_influx", "render_queue", "render_kafka", "render_cloud_icon",
               "render_dashboard", "render_grafana"]
    out["helpers"] = []
    for h in helpers:
        out["helpers"].append({"name": h, "default": getattr(lib, h)(5.0, 6.0),
                               "args": getattr(lib, h)(5.5, 6.5, 32.0, "#ABCDEF", 1.0)})

    # ---- shapes: kinds x sizes x themes ----
    themes = [get_theme(n) for n in ("dark", "light", "nord", "paper")] if False else [get_theme(n) for n in list_themes()[:6]]
    sizes = [(0.0, 0.0, 140.0, 70.0), (60.0, 80.0, 140.0, 70.0), (-12.5, 3.25, 33.3, 20.0), (10.0, 10.0, 1.0, 1.0),
             (1e-3, 2e3, 400.0, 300.0), (5.0, 5.0, 30.0, 12.0), (0.5, 0.25, 21.0, 200.0)]
    sizes += [(rnd.uniform(-100, 100), rnd.uniform(-100, 100), rnd.uniform(1, 300), rnd.uniform(1, 200)) for _ in range(6)]
    out["shapes"] = []
    for th in themes:
        fill, stroke, sw = th.node_fill, th.node_stroke, th.node_stroke_width
        for (x, y, w, h) in sizes:
            rec = {"theme": th.name, "rect": [x, y, w, h], "fill": fill, "stroke": stroke, "sw": sw, "radius": th.node_radius}
            rec["box"] = lib.render_box(x, y, w, h, fill, stroke, sw, radius=th.node_radius)
            rec["box_dash"] = lib.render_box(x, y, w, h, fill, stroke, sw, 0.0, "4,2", 0.5)
            rec["box_str"] = lib.render_box(x, y, w, h, fill, stroke, "2", radius="6", dash="", fill_opacity=1.0)
            rec["box_default"] = lib.render_box(x, y, w, h, fill, stroke)
            rec["cylinder"] = lib.render_cylinder(x, y, w, h, fill, stroke, sw)
            rec["cylinder_str"] = lib.render_cylinder(x, y, w, h, fill, stroke, "1.5")
            rec["diamond"] = lib.render_diamond(x, y, w, h, fill, stroke, sw)
            rec["cloud"] = lib.render_cloud(x, y, w, h, fill, stroke, sw)
            rec["rack"] = {str(n): lib.render_server_rack(x, y, w, h, fill, stroke, sw, n) for n in (1, 2, 4, 8, 0, -3)}
            rec["rack_default"] = lib.render_server_rack(x, y, w, h, fill, stroke)
            rec["database"] = {str(n): lib.render_database(x, y, w, h, fill, stroke, sw, n) for n in (1, 2, 3, 5, 0, -2)}
            rec["database_default"] = lib.render_database(x, y, w, h, fill, stroke)
            out["shapes"].append(rec)

    out["shape_errors"] = []
    for fn in ("render_box", "render_cylinder", "render_diamond", "render_cloud", "render_server_rack", "render_database"):
        for (w, h) in [(0.0, 10.0), (10.0, 0.0), (-1.0, 5.0), (5.0, -2.5), (0.0, 0.0)]:
            out["shape_errors"].append({"fn": fn, "w": w, "h": h,
                                        **call(lambda: getattr(lib, fn)(0.0, 0.0, w, h, "#fff", "#000"))})
    out["box_opacity"] = [{"fo": fo, "out": lib.render_box(1.0, 2.0, 3.0, 4.0, "#abc", "#def", 2.0, 6.0, "", fo)}
                          for fo in (None, 0.0, 0.25, 0.999, 1.0, 1.5)]
    out["tiers_float"] = [{"n": n, "out": lib.render_database(0.0, 0.0, 50.0, 60.0, "#fff", "#000", 2.0, n)} for n in (2.9, 3.0, 1.2)]

    # ---- badges ----
    out["badges"] = []
    for text in ["OPC UA", "MQTT", "HTTP/2", "A longer protocol label that wraps", "$g_k \\leq 0$", "", "two\nlines",
                 "**b**"]:
        for kw in [{}, {"fill": "#00FF00", "text_color": "#112233"}, {"font_size": 12.0}, {"height": 30.0},
                   {"padding_x": 2.0}, {"max_width": 50.0}, {"font_family": "Georgia, serif", "font_size": 8.5, "height": 10.0},
                   {"font_family": "A \"quoted\" & <font>"}]:
            x, y = rnd.choice([(0.0, 0.0), (10.5, 20.25), (-3.0, 4.0)])
            out["badges"].append({"text": text, "kw": kw, "x": x, "y": y,
                                  **call(lambda: lib.render_badge(x, y, text, **kw))})
    out["badge_errors"] = [{"kw": kw, **call(lambda: lib.render_badge(0.0, 0.0, "x", **kw))}
                           for kw in ({"font_size": 0.0}, {"font_size": -1.0}, {"height": 0.0}, {"height": -5.0})]

    # ---- custom icons ----
    cust = ShapeLibrary()
    steps = []

    def step(label, fn):
        steps.append({"label": label, **call(fn), "list": cust.list_icons(), "customs": sorted(cust._custom_icons.items())})

    step("register plain", lambda: cust.register_svg_icon("Logo", '<svg viewBox="0 0 24 24"><path d="M0 0" stroke="currentColor"/></svg>'))
    step("register bare", lambda: cust.register_svg_icon("  Bare ", '  <circle r="3" fill="currentColor"/>  '))
    step("register multiline", lambda: cust.register_svg_icon("multi", '<SVG\n a="b">\n <g/>\n</SVG>\n<svg><p/></svg>'))
    step("register empty name", lambda: cust.register_svg_icon("", "<svg/>"))
    step("register nonstr", lambda: cust.register_svg_icon(5, "<svg/>"))
    step("register shadow canonical", lambda: cust.register_svg_icon("sensor", "<svg><i/></svg>"))
    step("register shadow alias", lambda: cust.register_svg_icon("db", "<svg><b/></svg>"))
    step("register unicode ws", lambda: cust.register_svg_icon("ws", "\u00a0\x1c<svg>\u2003x\u3000</svg>\x85"))
    out["custom_steps"] = steps
    out["custom_render"] = [{"name": n, **call(lambda: cust.render_icon(n, 1.0, 2.0, 12.0, "#ABCDEF", 1.5))}
                            for n in ("logo", "LOGO", "bare", "multi", "sensor", "db", "ws", "database", "missing")]
    out["custom_has"] = [{"name": n, "out": cust.has_icon(n)} for n in ("logo", " Bare", "multi", "db", "nothing")]
    out["custom_error_list"] = call(lambda: cust.render_icon("zzz", 0.0, 0.0))

    # ---- load_icon_file / load_icons_from_directory ----
    files = {
        "a.svg": '<svg viewBox="0 0 24 24"><path d="M1 1" stroke="currentColor"/></svg>',
        "Sub/B.SVG": "<svg><circle r='2'/></svg>",   # not matched by *.svg glob on case-sensitive fs
        "sub/deep/c_icon.svg": "<svg>\n  <rect/>\n</svg>\n",
        "sub/d.svg": "<rect fill='currentColor'/>",
        "notes.txt": "not an icon",
    }
    with tempfile.TemporaryDirectory() as td:
        root = Path(td)
        for rel, text in files.items():
            p = root / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
        l1 = ShapeLibrary()
        out["load_file"] = {
            "name_default": l1.load_icon_file(root / "a.svg"),
            "name_given": l1.load_icon_file(str(root / "sub" / "d.svg"), "Dee"),
            "name_empty_falls_back": l1.load_icon_file(root / "sub" / "d.svg", ""),
            "missing": call(lambda: l1.load_icon_file(root / "nope.svg")),
            "dir_as_file": call(lambda: l1.load_icon_file(root / "sub")),
            "customs": sorted(l1._custom_icons.items()),
        }
        l2 = ShapeLibrary()
        loaded = l2.load_icons_from_directory(root)
        scrub_root = str(root)
        out["load_dir"] = {"loaded": loaded, "customs": sorted(l2._custom_icons.items()), "list": l2.list_icons(),
                           "not_dir": call(lambda: l2.load_icons_from_directory(root / "a.svg")),
                           "missing": call(lambda: l2.load_icons_from_directory(root / "zzz"))}
    import json as _json
    for k in ("load_file", "load_dir"):
        out[k] = _json.loads(_json.dumps(out[k]).replace(scrub_root, "/icons"))
    out["load_files"] = files
    ctx.write_json("units/shapes.json", out)
    return {"cases": sum(len(v) if isinstance(v, list) else 1 for v in out.values())}
