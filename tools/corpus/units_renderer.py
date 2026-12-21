"""Unit records for renderer_svg.py and renderer_interactive.py.

Two kinds of record:

* ``units``: single functions (``fix_precision``, ``font_face_css``, ``resolve_*``,
  contrast colours, the ellipsis split) with their exact outputs.
* ``scenes``: for a spread of example scripts, the *solved* diagram as plain JSON
  (every element, group and edge with its fields, style, bounds, route and, for
  elements that draw themselves, the SVG their ``draw`` items produce) and the
  exact SVG ``SVGRenderer.render`` writes from it, for the diagram's own options
  and, on the smaller diagrams, for each renderer option (interactive, crisp,
  shadow, scale, precision, font file).

Floats are written as JSON numbers (Python's ``repr`` round-trips); a non-finite
float is ``{"f": "inf"}``.
"""
from __future__ import annotations

import base64
import contextlib
import dataclasses
import importlib.util
import io
import json
import os
import random
import sys
import tempfile
from pathlib import Path

N_PER_DOMAIN = 2
N_VARIANT_SCENES = 14
FONT_BYTES = bytes(range(256)) * 3 + b"\x00\x01wOF2"


def _num(v):
    if isinstance(v, float) and v != v or v in (float("inf"), float("-inf")):
        return {"f": repr(v)}
    return v


def _enc(v):
    """JSON value for a metadata or style value, keeping order."""
    if v is None or isinstance(v, (bool, str, int)):
        return v
    if isinstance(v, float):
        return _num(v)
    if isinstance(v, (list, tuple)):
        return [_enc(x) for x in v]
    if isinstance(v, dict):
        return {"d": [[str(k), _enc(x)] for k, x in v.items()]}
    return {"repr": repr(v)}


def _style(s):
    if s is None:
        return None
    return {f.name: _enc(getattr(s, f.name)) for f in dataclasses.fields(s)}


def _theme(t):
    return {f.name: _enc(getattr(t, f.name)) for f in dataclasses.fields(t)}


def _rect(r):
    return [_num(float(r.x)), _num(float(r.y)), _num(float(r.width)), _num(float(r.height))]


def _path(p):
    if p is None:
        return None
    return {"kind": p.kind.value if hasattr(p.kind, "value") else str(p.kind),
            "points": [[_num(float(q.x)), _num(float(q.y))] for q in p.points],
            "corner_radius": _num(float(p.corner_radius))}


def _load(path):
    spec = importlib.util.spec_from_file_location(f"units_renderer_ex_{path.parent.name}_{path.stem}", path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def _scene(diag, renderer):
    """The solved diagram, as the renderer reads it."""
    from diagrams_as_code import drawing
    from diagrams_as_code.groups import Group
    from diagrams_as_code.style import resolve_node_style

    theme = renderer.theme
    shapes, groups = list(diag.shapes), list(diag.groups)
    ref = {}
    for i, s in enumerate(shapes):
        ref[id(s)] = ["s", i]
    for i, g in enumerate(groups):
        ref[id(g)] = ["g", i]

    def r(o):
        return ref.get(id(o)) if o is not None else None

    out_shapes = []
    for el in shapes:
        rec = {"type": type(el).__name__, "id": el.id, "label": el.label, "z": _num(float(getattr(el, "z", 0.0))),
               "kind": getattr(el, "kind", "box"), "icon": getattr(el, "icon", None),
               "label_position": getattr(el, "label_position", "auto"),
               "metadata": [[str(k), _enc(v)] for k, v in el.metadata.items()],
               "style": _style(getattr(el, "style", None)), "bounds": _rect(el.bounds),
               "parent": r(getattr(el, "parent", None)),
               "children": [r(c) for c in (getattr(el, "children", None) or [])]}
        if hasattr(el, "draw"):
            st = resolve_node_style(theme, el)
            items = el.draw(st, theme)
            rec["drawn"] = None if items is None else drawing.items_svg(items, "    ")
        out_shapes.append(rec)
    out_groups = []
    for g in groups:
        rec = {"type": type(g).__name__, "id": g.id, "label": g.label, "style": _style(g.style),
               "child_style": _style(g.child_style), "metadata": [[str(k), _enc(v)] for k, v in g.metadata.items()],
               "bounds": _rect(g.bounds), "parent": r(g.parent),
               "header_height": _num(float(getattr(g, "header_height", 35.0))), "padding": _num(float(g.padding))}
        notes = getattr(g, "note_items", None)
        rec["notes"] = None if notes is None else drawing.items_svg(notes(theme), "    ")
        out_groups.append(rec)
    out_edges = []
    routes = diag.routes
    for e in diag.edges:
        def end(o):
            return {"ref": r(o), "id": getattr(o, "id", None), "is_group": isinstance(o, Group)}
        out_edges.append({
            "source": end(e.source), "target": end(e.target), "label": e.label, "color": e.color, "style": e.style,
            "width": e.width, "head": e.head, "tail": e.tail, "arrow_size": _num(float(e.arrow_size)),
            "arrow_head": e.arrow_head, "arrow_tail": e.arrow_tail, "ellipsis": bool(e.ellipsis),
            "z": _num(float(e.z)), "custom_arrows": bool(e.custom_arrows),
            "metadata": [[str(k), _enc(v)] for k, v in (e.metadata or {}).items()],
            "label_wrap": e._label_wrap, "label_anchor": None if e._label_anchor is None else [e._label_anchor.x, e._label_anchor.y],
            "label_owned": e._label_owner is not None,
            "source_port": getattr(e.source_port, "value", None), "target_port": getattr(e.target_port, "value", None),
            "route": _path(routes.get(e)), "resolved": _path(getattr(e, "_resolved_path", None)),
        })
    return {"theme": _theme(theme), "width": _num(float(diag.width)), "height": _num(float(diag.height)),
            "shapes": out_shapes, "groups": out_groups, "edges": out_edges}


def _render(diag, theme, opts):
    from diagrams_as_code.renderer_svg import SVGRenderer
    renderer = SVGRenderer(theme, precision=opts.get("precision", 2), crisp=opts.get("crisp", False),
                           shadow=opts.get("shadow"), scale=opts.get("scale"), font_file=opts.get("font_file"))
    return renderer.render(elements=diag.shapes, groups=diag.groups, edges=diag.edges, width=diag.width,
                           height=diag.height, routes=diag.routes, interactive=opts.get("interactive", False))


def _scenes(ctx):
    index = json.loads((ctx.out / "examples" / "index.json").read_text())
    by_domain = {}
    for rec in index:
        svg = ctx.out / "examples" / rec["domain"] / rec["stem"] / "out.svg"
        if svg.exists():
            by_domain.setdefault(rec["domain"], []).append((svg.stat().st_size, rec))
    chosen = []
    for domain in sorted(by_domain):
        ranked = sorted(by_domain[domain], key=lambda t: (t[0], t[1]["stem"]))
        # skip the trivially small ones: take the smallest few that still have a few shapes
        chosen += [rec for _, rec in ranked[1:1 + N_PER_DOMAIN]] or [rec for _, rec in ranked[:1]]
    from diagrams_as_code.renderer_svg import SVGRenderer  # noqa: F401

    scenes, failures = [], []
    cwd = os.getcwd()
    os.chdir(ctx.py_repo)
    font_dir = tempfile.mkdtemp(prefix="dac_font_")
    font_path = os.path.join(font_dir, "face.woff2")
    Path(font_path).write_bytes(FONT_BYTES)
    try:
        for rec in chosen:
            path = ctx.py_repo / rec["script"]
            case = f"{rec['domain']}/{rec['stem']}"
            try:
                with contextlib.redirect_stdout(io.StringIO()):
                    diag = _load(path).diagram()
                    diag._ensure_solved()
                renderer = diag._renderer()
                theme = renderer.theme
                own = {"precision": diag.precision, "crisp": diag.pixel_snap, "shadow": diag.shadow,
                       "scale": diag.scale, "font_file": diag.font_file, "interactive": diag.interactive}
                variants = [{"name": "own", "opts": own, "svg": _render(diag, theme, own)}]
                scenes.append({"case": case, "scene": _scene(diag, renderer), "variants": variants,
                               "_size": len(variants[0]["svg"]), "_diag": diag, "_theme": theme})
            except Exception as exc:  # noqa: BLE001
                failures.append({"case": case, "error": f"{type(exc).__name__}: {exc}"})
        # option variants on the smallest scenes
        small = sorted(scenes, key=lambda s: s["_size"])[:N_VARIANT_SCENES]
        for s in small:
            diag, theme = s["_diag"], s["_theme"]
            base = {"precision": 2, "crisp": False, "shadow": None, "scale": None, "font_file": None, "interactive": False}
            for name, over in (
                ("interactive", {"interactive": True}),
                ("crisp", {"crisp": True}),
                ("crisp_interactive", {"crisp": True, "interactive": True}),
                ("shadow_offset", {"shadow": "offset"}),
                ("shadow_soft", {"shadow": "soft"}),
                ("shadow_soft_interactive", {"shadow": "soft", "interactive": True}),
                ("scale_1", {"scale": 1.0}),
                ("scale_2_5", {"scale": 2.5, "interactive": True}),
                ("precision_0", {"precision": 0}),
                ("precision_3", {"precision": 3}),
                ("font_file", {"font_file": font_path}),
                ("font_url", {"font_file": "https://example.com/fonts/face.woff2?v=3"}),
                ("font_url_noext", {"font_file": "http://example.com/face"}),
            ):
                opts = {**base, **over}
                s["variants"].append({"name": name, "opts": opts, "svg": _render(diag, theme, opts)})
        for s in scenes:
            for v in s["variants"]:
                if v["opts"].get("font_file") == font_path:
                    v["opts"]["font_file"] = "fonts/face.woff2"
            for k in ("_size", "_diag", "_theme"):
                del s[k]
    finally:
        os.chdir(cwd)
    return scenes, failures


def _units():
    from diagrams_as_code import renderer_svg as RS
    from diagrams_as_code.geometry import Point
    from diagrams_as_code.renderer_interactive import OVERLAY_IDS
    from diagrams_as_code.theme import THEMES

    rnd = random.Random(20261224)

    def call(fn):
        try:
            return {"out": fn()}
        except Exception as e:  # noqa: BLE001
            return {"error": type(e).__name__, "message": str(e)}

    out = {"overlay_ids": list(OVERLAY_IDS)}

    # fix_precision: hand-written and random markup
    samples = [
        '<rect x="10.123456" y="-0.004" width="3.0" height="100.50000"/>',
        '<text x="1.005" y="2.675" font-size="12.345">p &lt; 0.00125 at 3.14159</text>',
        '<g transform="translate(1.23456 7.891) scale(0.01349) rotate(33.33333 1.99999 2.00001)"/>',
        '<path d="M 0.123456 1.987654 L -0.001 -0.0049 C 1e-05 1.5e-05 2.5e+3 3.14159265" fill="#fff"/>',
        '<svg viewBox="0 0 1200.5 800.25" width="1800.755" height="1200.375">',
        '<g data-orig-height="35.123456" data-label="x=1.234567"><rect x="1.234567" /></g>',
        '  <rect\nx="1.23456"\ty="2.34567" width="4.56789"/>',
        '<rect x="0.5" y=\'1.23456\' width="1.23456"/>',
        '<circle cx="-0.0" cy="-0.004" r="2.5e-3" opacity="0.123456" fill-opacity="0.9999"/>',
        '<use xx="1.23456" x="2.34567"/>',
        'stroke-width="1.23456" in text x="3.456789"',
        '<g transform="matrix(1.23456 0.00012 -0.00012 1.23456 5.678912 6.789123)"/>',
        '<g transform="translate(-0.001, 0.002) scale(0.0001234)"/>',
        '<rect x="1234567.891234" y="0.995" width="0.005" height="0.015"/>',
        '<rect\u00a0x="1.23456" y="2"/>',
        '',
    ]
    for _ in range(300):
        parts = ['<rect']
        for name in ("x", "y", "width", "height", "rx", "cx", "d", "transform", "opacity", "stroke-width", "viewBox", "data-x"):
            if rnd.random() < 0.5:
                if name == "transform":
                    val = f"translate({rnd.uniform(-99, 99):.5f} {rnd.uniform(-99, 99):.5f}) scale({rnd.uniform(0, 2):.6f})"
                elif name in ("d", "viewBox"):
                    val = " ".join(f"{rnd.uniform(-500, 500):.{rnd.randint(0, 7)}f}" for _ in range(rnd.randint(1, 6)))
                else:
                    val = f"{rnd.uniform(-999, 999) * rnd.choice([1, 1e-3, 1e-5]):.{rnd.randint(0, 8)}f}"
                parts.append(f'{name}="{val}"')
        samples.append(" ".join(parts) + "/>")
    out["fix_precision"] = [{"markup": m, "places": p, "out": RS.fix_precision(m, p)}
                            for m in samples for p in ((2,) if len(out.get("fix_precision", [])) > 40 else (0, 1, 2, 3))]

    # resolve_shadow / resolve_scale (env is passed as the TS `env` option)
    out["shadow"] = []
    for value, env in [(None, None), ("offset", None), ("SOFT", None), ("None", None), ("blur", None), (None, "soft"),
                       (None, "OFFSET"), (None, "x"), ("", None), ("", "soft"), (None, "")]:
        os.environ.pop(RS.ENV_SHADOW, None)
        if env is not None:
            os.environ[RS.ENV_SHADOW] = env
        out["shadow"].append({"value": value, "env": env, **call(lambda: RS.resolve_shadow(value))})
    os.environ.pop(RS.ENV_SHADOW, None)
    out["scale"] = []
    for value, env in [(None, None), (1.0, None), (2, None), (0.5, None), (0, None), (-1.0, None), ("2.5", None),
                       ("abc", None), ("", None), (" 3 ", None), ("1e1", None), ("nan", None), (None, "2"), (None, "x"),
                       (None, "0"), (None, "1_0"), (float("nan"), None), (float("inf"), None)]:
        os.environ.pop(RS.ENV_SCALE, None)
        if env is not None:
            os.environ[RS.ENV_SCALE] = env
        enc_value = _num(value) if isinstance(value, float) else value
        out["scale"].append({"value": enc_value, "env": env,
                             **call(lambda: (lambda s: {"f": repr(s)} if s != s or s in (float("inf"),) else s)(RS.resolve_scale(value)))})
    os.environ.pop(RS.ENV_SCALE, None)

    # font_face_css: local files of each type, URLs, bad types
    out["font_face"] = []
    with tempfile.TemporaryDirectory() as tmp:
        for size in (0, 1, 2, 3, 4, 100, 767):
            data = bytes(rnd.randrange(256) for _ in range(size))
            for ext in (".woff2", ".WOFF", ".ttf", ".otf", ".eot", ""):
                p = Path(tmp) / f"f{size}{ext}"
                p.write_bytes(data)
                out["font_face"].append({"path": f"fonts/f{size}{ext}", "bytes": base64.b64encode(data).decode(),
                                         "family": "Inter", **call(lambda: RS.font_face_css(str(p), "Inter"))})
                # the error text names the path suffix only, so it matches across hosts
    for url in ("https://x.org/a.woff2", "http://x.org/a.ttf?v=1", "https://x.org/a.OTF", "https://x.org/a.woff#f",
                "https://x.org/a", "https://x.org/a.eot", "https://x.org/dir.d/a", "https://x.org/.woff2"):
        out["font_face"].append({"path": url, "bytes": "", "family": "My Font", **call(lambda: RS.font_face_css(url, "My Font"))})

    # contrast colour per theme and odd inputs
    r = RS.SVGRenderer(THEMES["iiot_dark_gold"])
    colours = ["#FFFFFF", "#000", "#ffc000", "FFC000", "##123456", " #abc ", "#12345", "#gggggg", "#12345g", "red", "", "#8c8c8c",
               "#8d8d8d", "#8c8c8d", "#7f7f7f", None, 5, "#+1+2+3"]
    out["contrast"] = [{"color": c, "out": r._contrast_color(c)} for c in colours]

    # ellipsis split and pulled_back
    out["ellipsis"] = []
    for _ in range(40):
        n = rnd.randint(2, 7)
        pts = [Point(rnd.uniform(0, 400), rnd.uniform(0, 300)) for _ in range(n)]
        if rnd.random() < 0.2:
            pts.insert(1, pts[0])  # a zero-length segment
        pitch = rnd.choice([6.0, 9.0, 15.0, rnd.uniform(3, 30)])
        skew = rnd.choice([0.0, rnd.uniform(-20, 20)])
        before, dots, after = RS.SVGRenderer._ellipsis(pts, pitch, skew)
        enc = lambda ps: [[p.x, p.y] for p in ps]
        out["ellipsis"].append({"pts": enc(pts), "pitch": pitch, "skew": skew,
                                "out": [enc(before), enc(dots), enc(after)]})
    out["pulled_back"] = []
    for _ in range(40):
        a, b = Point(rnd.uniform(0, 100), rnd.uniform(0, 100)), Point(rnd.uniform(0, 100), rnd.uniform(0, 100))
        if rnd.random() < 0.1:
            b = a
        d = rnd.choice([0.0, -1.0, 5.0, rnd.uniform(0, 200)])
        q = RS.SVGRenderer._pulled_back(a, b, d)
        out["pulled_back"].append({"end": [a.x, a.y], "neighbour": [b.x, b.y], "distance": d, "out": [q.x, q.y]})
    return out


def export(ctx) -> dict:
    scenes, failures = _scenes(ctx)
    units = _units()
    ctx.write_json("units/renderer.json", {"units": units, "scenes": scenes, "failures": failures})
    return {"scenes": len(scenes), "variants": sum(len(s["variants"]) for s in scenes), "failures": len(failures)}
