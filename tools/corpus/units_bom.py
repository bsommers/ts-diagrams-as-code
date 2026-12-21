"""Unit records for bom.py: BOM items, connections, JSON and Markdown for a dozen diagrams.

The diagrams are *recipes* (JSON): the TS test replays them with its own builder (``tests/diagram/recipe.ts``),
so the diagram is defined once, here. A recipe is ``{"name", "title", "options", "ops"}``; each op is one
Diagram call (see ``build``). Option keys are camelCase, as in TS; they are converted to snake_case here.
Nothing is solved or rendered, so these records do not depend on the layout engine.
"""
from __future__ import annotations

import re
import tempfile
from pathlib import Path


def snake(s: str) -> str:
    return re.sub(r"([A-Z])", lambda m: "_" + m.group(1).lower(), s)


def conv(v):
    if isinstance(v, dict) and set(v) == {"$style"}:
        from diagrams_as_code.style import Style
        return Style(**{snake(k): x for k, x in v["$style"].items()})
    return v


def opts(o):
    return {snake(k): conv(v) for k, v in (o or {}).items()}


def build(rec, solve=False):
    """Replay a recipe: shapes, groups, edges, text and so on, without solving."""
    from diagrams_as_code.diagram import Diagram
    from diagrams_as_code.geometry import PathKind, Point, Rect, RoutedPath

    d = Diagram(rec["title"], **opts(rec.get("options")))
    made = {}

    def ref(x):
        return made[x["ref"]] if isinstance(x, dict) and "ref" in x else x

    def run(ops):
        for op in ops:
            k = op["op"]
            o = opts(op.get("opts"))
            if k == "shape":
                s = d.shape(op["label"], **o)
                made[s.id] = s
            elif k in ("group", "band"):
                ctx = (d.group if k == "group" else d.band)(op["label"], **o)
                with ctx as g:
                    made[g.id] = g
                    run(op.get("ops", []))
            elif k == "edge":
                d.connect(ref(op["from"]) if isinstance(op["from"], dict) else made[op["from"]],
                          ref(op["to"]) if isinstance(op["to"], dict) else made[op["to"]], **o)
            elif k in ("text", "caption"):
                s = getattr(d, k)(op["text"], **o)
                made[s.id] = s
            elif k == "bracket":
                s = d.bracket(op.get("label", ""), **o)
                made[s.id] = s
            elif k == "point":
                s = d.point(op["x"], op["y"], **o)
                made[s.id] = s
            elif k == "polygon":
                s = d.polygon(op["points"], op.get("label", ""), **o)
                made[s.id] = s
            elif k == "anchor":
                made[op["name"]] = made[op["id"]].anchor(op["side"], op.get("fraction", 0.5))
            elif k == "call":
                getattr(made[op["id"]], op["method"])(*[ref(a) for a in op.get("args", [])])
            elif k == "bounds":
                el = made[op["id"]]
                el.bounds = Rect(op["x"], op["y"], op["w"], op["h"])
                el.width, el.height = op["w"], op["h"]
            else:
                raise ValueError(k)

    run(rec["ops"])
    for r in rec.get("routes", []):
        d.routes[d.edges[r["edge"]]] = RoutedPath(PathKind(r["kind"]), tuple(Point(*p) for p in r["points"]),
                                                  r.get("cornerRadius", 0.0))
    if rec.get("routes") is not None or rec.get("preSolved"):
        d._is_solved = True
        d._solved_signature = d._signature()
    return d


def S(label, id, **o):
    return {"op": "shape", "label": label, "opts": {"id": id, **o}}


def E(a, b, **o):
    return {"op": "edge", "from": a, "to": b, "opts": o}


RECIPES = [
    {"name": "empty", "title": "Empty", "ops": []},
    {"name": "single", "title": "one_box", "ops": [S("Only", "only")]},
    {"name": "flat", "title": "Flat plant", "ops": [
        S("Sensor", "sensor", kind="icon", icon="sensor", metadata={"range": "0-10 V", "vendor": "Acme"}),
        S("PLC", "plc", kind="box", metadata={"cpu": "2 vCPU", "ram": "4 GB"}),
        S("Historian", "hist", kind="database"),
        S("Cloud", "cloud", kind="cloud", width=150, height=70),
        E("sensor", "plc", label="4-20 mA"),
        E("plc", "hist", label="OPC UA", style="dashed", color="#ff0000"),
        E("hist", "cloud", label="MQTT", routing="curve", arrowHead=False, arrowTail=True),
        E("cloud", "sensor", routing="direct", twoWay=True, sourcePort="north", targetPort="south"),
    ]},
    {"name": "groups", "title": "Nested groups", "ops": [
        {"op": "group", "label": "Site", "opts": {"id": "site", "metadata": {"city": "Baltimore"}}, "ops": [
            S("A", "a"),
            {"op": "group", "label": "Cell", "opts": {"id": "cell"}, "ops": [S("B", "b"), S("C", "c", metadata={"n": "3"})]},
            {"op": "group", "label": "", "opts": {"id": "blank"}, "ops": [S("D", "d")]},
        ]},
        {"op": "group", "label": "Empty", "opts": {"id": "empty"}, "ops": []},
        S("Outside", "out"),
        E("a", "b", label="x"), E("c", "out"), E("site", "out", label="group"), E("d", "cell"),
    ]},
    {"name": "metadata", "title": "Metadata cells", "ops": [
        S("Pipes", "p", metadata={"a|b": "x|y", "multi": "line1\nline2", "crlf": "a\r\nb", "pad": "  padded  "}),
        S("Types", "t", metadata={"n": 5, "f": 1.5, "yes": True, "no": False, "none": None, "list": [1, "two"]}),
        S("Caf\u00e9 \u2603 \U0001f600", "u", metadata={"k\u00e9y": "v\u00e4l \u2013 \"quoted\" \\ back"}),
        S("Empty md", "e", metadata={}),
        S("Zero", "z", metadata={"zero": 0, "empty": ""}),
    ]},
    {"name": "annotations", "title": "Annotations", "ops": [
        S("Real", "real"),
        {"op": "text", "text": "A note", "opts": {"id": "note"}},
        {"op": "caption", "text": "Figure 1", "opts": {"id": "cap"}},
        {"op": "bracket", "label": "span", "opts": {"id": "br"}},
        {"op": "point", "x": 10, "y": 20, "opts": {"id": "pt", "dot": True}},
        {"op": "polygon", "points": [[0, 0], [10, 0], [5, 8]], "label": "tri", "opts": {"id": "poly"}},
        S("Real two", "real2"),
        E("real", "real2"), E("note", "real"), E("pt", "real2", label="from point"),
    ]},
    {"name": "edges", "title": "Edge variety", "ops": [
        S("A", "a"), S("B", "b"), S("C", "c"),
        E("a", "b", label="plain"),
        E("a", "b", label="both", twoWay=True, style="dotted", color="red"),
        E("b", "c", label="", routing="orthogonal", sourcePort="east", targetPort="WEST", cornerRadius=6,
          clearance=4, metadata={"proto": "mqtt", "qos": 1}),
        {"op": "anchor", "id": "a", "side": "right", "fraction": 0.25, "name": "a_r"},
        E({"ref": "a_r"}, "c", label="anchored", width=3, head="stealth", tail="none"),
        E("c", "a", label="pipe | in label", arrowHead=False),
        E("c", "c", label="self"),
        {"op": "point", "x": 40, "y": 50, "opts": {"id": "pnt"}},
        E("a", {"ref": "pnt"}, label="to point"),
    ]},
    {"name": "unicode_title", "title": "Caf\u00e9_Plan \u2603", "ops": [S("\u00dcber", "u1"), S("Naive", "u2"), E("u1", "u2", label="\u2192")]},
    {"name": "long", "title": "Longer", "ops": [S(f"Node {i}", f"n{i}", kind=["box", "cylinder", "database", "cloud", "diamond", "server_rack"][i % 6]) for i in range(10)]
        + [E(f"n{i}", f"n{i + 1}", label=f"link {i}") for i in range(9)]},
    {"name": "ids", "title": "Auto ids", "ops": [
        {"op": "shape", "label": "No id", "opts": {}}, {"op": "shape", "label": "Another", "opts": {}},
        {"op": "shape", "label": "Explicit", "opts": {"id": "shape_3"}}, {"op": "shape", "label": "After", "opts": {}}]},
    {"name": "kinds_layout", "title": "Layout options", "options": {"layout": "auto", "direction": "TB", "theme": "paper"},
     "ops": [S("A", "a"), S("B", "b"), E("a", "b", label="down")]},
]

IMAGES = ["x.svg", "./x.svg", "/abs/x.svg", "../up/x.svg", "http://host/x.svg", "dir/x.svg", ".hidden.svg"]
COLUMN_SETS = [
    None,
    ["Symbol / ID", "Label"],
    ["ID", "Kind", "Group"],
    ["id", "LABEL", " Group ", "Notes"],
    ["Foo", "Technical Notes / Metadata", "kind"],
    ["Symbol", "Metadata", "Label", "Kind", "Group", "Extra"],
    [],
]
ESCAPES = [None, "", "a|b", "x\r\ny", "x\ny", "x\rz", "  pad  ", "\tt\t", 5, 1.5, True, False, "caf\u00e9", "|", "\\|", 0, [1, 2], "a\u00a0", "\u2003em\u2003"]


def export(ctx) -> dict:
    from diagrams_as_code.bom import BOMGenerator, _escape_cell

    records = []
    for rec in RECIPES:
        d = build(rec)
        bom = BOMGenerator(d)
        with tempfile.TemporaryDirectory() as tmp:
            readmes = {}
            for img in IMAGES[:3]:
                readmes[img] = bom.generate_readme(img, output_path=Path(tmp) / "r.md")
            readme_noconn = bom.generate_readme("x.svg", output_path=Path(tmp) / "r2.md", include_connections=False)
            readme_named = bom.generate_readme("x.svg", diagram_name="a_b_c", output_path=Path(tmp) / "r3.md")
        records.append({
            "name": rec["name"],
            "items": bom.items(),
            "connections": bom.connections(),
            "dict": bom.to_dict(),
            "json": bom.to_json(),
            "json4": bom.to_json(indent=4),
            "markdown": bom.to_markdown(),
            "markdown_titles": [bom.to_markdown(title=t, image_file=i) for t in ("", "Parts") for i in (None, *IMAGES)],
            "markdown_columns": [bom.to_markdown(columns=c) for c in COLUMN_SETS],
            "connections_md": bom.connections_to_markdown(),
            "connections_md_untitled": bom.connections_to_markdown(title=""),
            "readme": readmes,
            "readme_no_connections": readme_noconn,
            "readme_named": readme_named,
        })
    out = {
        "recipes": RECIPES,
        "images": IMAGES,
        "column_sets": COLUMN_SETS,
        "escape_inputs": ESCAPES,
        "escape": [_escape_cell(v) for v in ESCAPES],
        "records": records,
    }
    ctx.write_json("units/bom.json", out)
    return {"recipes": len(RECIPES)}
