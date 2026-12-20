"""Record theme, style and icon glyph behaviour for tests/theme."""
from __future__ import annotations

import dataclasses

FIELDS = None


def _d(th) -> dict:
    return {f.name: getattr(th, f.name) for f in dataclasses.fields(th)} | {
        "accent_gold": th.accent_gold, "text_color": th.text_color, "subtext_color": th.subtext_color}


def _attempt(fn):
    try:
        return {"ok": fn()}
    except Exception as e:  # noqa: BLE001
        return {"error": type(e).__name__, "message": str(e)}


def _style_d(s) -> dict:
    return {f.name: getattr(s, f.name) for f in dataclasses.fields(s)}


def _themes(T) -> dict:
    T.reset_themes()
    rec: dict = {}
    rec["registry"] = [[k, _d(v)] for k, v in T.THEMES.items()]
    rec["list"] = T.list_themes()
    rec["light"] = T.get_light_themes()
    rec["dark"] = T.get_dark_themes()
    gets = {}
    for n in ["dark", "light", "nord", " Nord ", "PAPER", "missing", "", "iiot_dark_gold"]:
        gets[n] = _d(T.get_theme(n))
    rec["get"] = gets
    rec["get_default"] = _d(T.get_theme())
    rec["get_errors"] = [_attempt(lambda: T.get_theme(5)), _attempt(lambda: T.get_theme(None))]
    steps = []

    def step(label, fn):
        r = _attempt(lambda: (lambda x: _d(x) if isinstance(x, T.Theme) else x)(fn()))
        steps.append({"label": label, "result": r, "list": T.list_themes(), "light": T.get_light_themes(),
                      "dark": T.get_dark_themes(), "keys": list(T.THEMES.keys())})

    step("create plain", lambda: T.create_theme("Mine"))
    step("create base nord", lambda: T.create_theme("n2", base="nord", accent="#ff0000"))
    step("create base theme", lambda: T.create_theme("p2", base=T.get_theme("paper"), text="#111"))
    step("create overrides all", lambda: T.create_theme("big", node_stroke_width=3.5, node_radius=0.0,
                                                        group_stroke_width=2.0, group_radius=1.0, group_dash="2,2",
                                                        edge_width=0.5, shadow=False, serif_family="serif"))
    step("create missing base", lambda: T.create_theme("zz", base="nope"))
    step("create bad override", lambda: T.create_theme("bad", bogus=1))
    step("create empty name", lambda: T.create_theme(""))
    step("create blank name", lambda: T.create_theme("   "))
    step("create override name", lambda: T.create_theme("a", name="Renamed"))
    step("register bad type", lambda: T.register_theme("x"))
    step("register replace builtin", lambda: T.register_theme(T.Theme(
        name="Nord", background="#1", group_bg="#2", group_stroke="#3", node_fill="#4", node_stroke="#5",
        accent="#6", text="#7", subtext="#8", edge_color="#9")))
    step("get after register", lambda: T.get_theme("nord"))
    step("get Nord upper", lambda: T.get_theme(" NORD "))
    step("get Mine", lambda: T.get_theme("mine"))
    T.reset_themes()
    step("after reset", lambda: T.list_themes())
    rec["steps"] = steps
    T.reset_themes()
    return rec


class _El:
    """Identity-compared stand-in for an element or group."""

    def __init__(self, **kw):
        self.__dict__.update(kw)


def _el(**kw):
    return _El(**kw)


def _styles(T, S) -> dict:
    rec: dict = {}
    rec["style_default"] = _style_d(S.Style())
    st_cases = [
        {}, {"fill": "#fff"}, {"stroke_width": 0}, {"stroke_width": 1.5, "radius": 0.0, "double": 2.0},
        {"opacity": 0.5, "fill_opacity": 1.0}, {"opacity": 1.5}, {"opacity": -0.1}, {"fill_opacity": 2.0},
        {"stroke_width": -1.0}, {"radius": -0.5}, {"font_size": float("inf")}, {"double": -3.0},
        {"stroke_width": float("nan")}, {"shadow": False, "dash": "", "text_color": "#000"},
    ]
    cases = []
    for kw in st_cases:
        cases.append({"in": {k: ("nan" if v != v else "inf" if v == float("inf") else v) for k, v in kw.items()},
                      "out": _attempt(lambda: _style_d(S.Style(**kw)))})
    rec["style_ctor"] = cases
    base = S.Style(fill="#a", stroke="#b", stroke_width=2.0, radius=3.0, dash="", shadow=True)
    over = S.Style(fill="#c", dash="6,4", shadow=False, opacity=0.25)
    rec["merged"] = [
        {"a": _style_d(base), "b": _style_d(over), "out": _style_d(base.merged(over))},
        {"a": _style_d(base), "b": None, "out": _style_d(base.merged(None))},
        {"a": _style_d(base), "b": _style_d(S.Style()), "out": _style_d(base.merged(S.Style()))},
    ]
    metas = [None, {}, {"fill": "#123", "stroke": 5, "text_color": "red", "dash": "1,2"},
             {"stroke_width": 3, "radius": "4.5", "font_size": 12, "opacity": 0.5, "fill_opacity": 0, "double": 1},
             {"shadow": 0}, {"shadow": 1}, {"shadow": ""}, {"shadow": "no"}, {"fill": None, "stroke_width": None},
             {"stroke_width": -2}, {"opacity": 2}, {"stroke_width": "abc"}]
    rec["from_metadata"] = [{"meta": m, "out": _attempt(lambda: _style_d(S.Style.from_metadata(m)))} for m in metas]
    themes = {n: T.get_theme(n) for n in ("iiot_dark_gold", "paper", "nord")}
    rec["theme_node_style"] = {n: _style_d(S.theme_node_style(t)) for n, t in themes.items()}
    rec["theme_group_style"] = {n: _style_d(S.theme_group_style(t)) for n, t in themes.items()}

    outer = _el(parent=None, style=S.Style(stroke="#outer"), child_style=S.Style(fill="#g1", radius=1.0), metadata={})
    mid = _el(parent=outer, style=None, child_style=S.Style(fill="#g2", stroke_width=4.0), metadata={"fill": "#meta"})
    leaf = _el(parent=mid, style=S.Style(stroke="#leaf", opacity=0.5), metadata={"stroke_width": 7, "shadow": 0})
    bare = _el()
    lone = _el(parent=None, style=None, metadata=None)
    cyc_a = _el(parent=None, child_style=S.Style(fill="#ca"), style=None, metadata=None)
    cyc_b = _el(parent=cyc_a, child_style=S.Style(fill="#cb"), style=None, metadata=None)
    cyc_a.parent = cyc_b
    cyc_leaf = _el(parent=cyc_a, style=None, metadata=None)
    els = {"outer": outer, "mid": mid, "leaf": leaf, "bare": bare, "lone": lone, "cyc_leaf": cyc_leaf}

    rec["resolve_node"] = []
    rec["resolve_group"] = []
    for tn, t in themes.items():
        for en, e in els.items():
            rec["resolve_node"].append({"theme": tn, "element": en, "out": _style_d(S.resolve_node_style(t, e))})
            rec["resolve_group"].append({"theme": tn, "element": en, "out": _style_d(S.resolve_group_style(t, e))})
    # element definitions, serialised without parent cycles (parent given by name)
    names = {id(v): k for k, v in els.items()} | {id(cyc_a): "cyc_a", id(cyc_b): "cyc_b"}
    defs = {}
    for en, e in list(els.items()) + [("cyc_a", cyc_a), ("cyc_b", cyc_b)]:
        d = {}
        for k, v in vars(e).items():
            if k == "parent":
                d["parent"] = names.get(id(v)) if v is not None else None
            elif isinstance(v, S.Style):
                d[k] = _style_d(v)
            else:
                d[k] = v
        defs[en] = d
    rec["elements"] = defs
    return rec


def _icons(I) -> dict:
    rec = {"names": list(I.GLYPHS.keys()), "render": {}}
    combos = [("#FFC000", 2.0), ("#FFC000", 2), ("red", 1.5), ("rgb(10, 20, 30)", 0.5), ("#000", 3.0), ("currentColor", 1.25)]
    for name, fn in I.GLYPHS.items():
        rec["render"][name] = [{"color": c, "sw": sw, "float": isinstance(sw, float), "svg": fn(c, sw)} for c, sw in combos]
    return rec


def export(ctx) -> None:
    from diagrams_as_code import icon_glyphs as I, style as S, theme as T

    ctx.write_json("units/theme.json", {"themes": _themes(T), "styles": _styles(T, S)})
    ctx.write_json("units/icons.json", _icons(I))
