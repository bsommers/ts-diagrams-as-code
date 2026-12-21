"""Unit records for sequence.py: layout geometry, built SVG, and error messages.

A case is a *recipe* (JSON) that the TS test replays with ``SequenceDiagram``; each op is one call:

* ``{"op": "participant", "name", "kind"?, "icon"?}``
* ``{"op": "message"|"reply", "src", "dst", "label"?, "style"?, "activate"?, "deactivate"?}``
  (``src``/``dst`` are a name, or ``{"p": index}`` for the Participant object)
* ``{"op": "activate"|"deactivate", "p"}``, ``{"op": "note", "over", "text", "side"?, "width"?}``, ``{"op": "space", "height"?}``
* ``{"op": "frame", "kind", "guards", "via"?, "ops"}`` (``via`` names the method: loop, opt, alt, par, critical, break_);
  inside ``ops``, ``{"op": "branch", "guard"?}`` calls ``branch`` / ``else_``.

Floats are written as ``repr`` strings. A case records ``error`` (type and message) when Python raises.
"""
from __future__ import annotations

import random


def R(x):
    return repr(float(x))


def P(name, kind=None, icon=None):
    d = {"op": "participant", "name": name}
    if kind:
        d["kind"] = kind
    if icon:
        d["icon"] = icon
    return d


def M(src, dst, label="", **kw):
    return {"op": "message", "src": src, "dst": dst, "label": label, **kw}


def RP(src, dst, label="", **kw):
    return {"op": "reply", "src": src, "dst": dst, "label": label, **kw}


def F(kind, guards, ops, via=None):
    d = {"op": "frame", "kind": kind, "guards": guards, "ops": ops}
    if via:
        d["via"] = via
    return d


def N(over, text, **kw):
    return {"op": "note", "over": over, "text": text, **kw}


def _ref(seq, parts, x):
    if isinstance(x, dict):
        return parts[x["p"]]
    return x


def replay(seq, ops, parts):
    for op in ops:
        k = op["op"]
        if k == "participant":
            parts.append(seq.participant(op["name"], op.get("kind", "participant"), op.get("icon")))
        elif k in ("message", "reply"):
            a, b = _ref(seq, parts, op["src"]), _ref(seq, parts, op["dst"])
            if k == "message":
                seq.message(a, b, op.get("label", ""), style=op.get("style", "solid"),
                            activate=op.get("activate", False), deactivate=op.get("deactivate", False))
            elif "deactivate" in op:
                seq.reply(a, b, op.get("label", ""), deactivate=op["deactivate"])
            else:
                seq.reply(a, b, op.get("label", ""))
        elif k == "activate":
            seq.activate(_ref(seq, parts, op["p"]))
        elif k == "deactivate":
            seq.deactivate(_ref(seq, parts, op["p"]))
        elif k == "note":
            over = op["over"]
            over = [_ref(seq, parts, o) for o in over] if isinstance(over, list) else _ref(seq, parts, over)
            kw = {x: op[x] for x in ("side", "width") if x in op}
            seq.note(over, op["text"], **kw)
        elif k == "space":
            seq.space(op["height"]) if "height" in op else seq.space()
        elif k == "frame":
            via = op.get("via")
            if via:
                fr = getattr(seq, via)(*op["guards"])
            else:
                fr = seq.frame(op["kind"], *op["guards"])
            with fr as f:
                for sub in op["ops"]:
                    if sub["op"] == "branch":
                        g = sub.get("guard")
                        (f.else_ if sub.get("else") else f.branch)(g) if g is not None else f.branch()
                    else:
                        replay(seq, [sub], parts)
        else:
            raise AssertionError(k)


def box(b):
    return None if b is None else [R(b.left), R(b.top), R(b.right), R(b.bottom)]


def enc_layout(lay):
    return {
        "columns": [R(x) for x in lay.columns],
        "headers": [box(b) for b in lay.headers],
        "footers": [box(b) for b in lay.footers],
        "messages": [{"src": m.src, "dst": m.dst, "label": m.label, "style": m.style,
                      "points": [[R(x), R(y)] for x, y in m.points], "label_box": box(m.label_box)}
                     for m in lay.messages],
        "bars": [[i, box(b)] for i, b in lay.bars],
        "notes": [box(b) for b in lay.notes],
        "frames": [[k, box(b)] for k, b in lay.frames],
        "texts": [[t, box(b)] for t, b in lay.texts],
        "lifelines": [[R(x), R(a), R(b)] for x, a, b in lay.lifelines],
        "bounds": box(lay.bounds),
    }


def random_recipe(rnd, idx):
    from diagrams_as_code.sequence import KINDS
    n = rnd.randint(1, 5)
    names = ["Web", "API Gateway", "Orders DB", "Customer", "Queue worker", "Cache", "A very long participant name here"]
    rnd.shuffle(names)
    kinds = ["participant", "participant", "actor", "database"]
    ops = [P(names[i], rnd.choice(kinds)) for i in range(n)]
    labels = ["", "ok", "POST /orders", "a longer message label for width", "x" * 30, "résumé ✓", "GET /a/b/c?d=e"]
    depth = [0] * n

    def body(level, count):
        out = []
        for _ in range(count):
            r = rnd.random()
            a, b = rnd.randrange(n), rnd.randrange(n)
            if r < 0.45:
                op = M(names[a], names[b], rnd.choice(labels), style=rnd.choice(["solid", "dashed", "async"]))
                if rnd.random() < 0.3:
                    op["activate"] = True
                    depth[b] += 1
                if rnd.random() < 0.2 and depth[a] > 0:
                    op["deactivate"] = True
                    depth[a] -= 1
                out.append(op)
            elif r < 0.55:
                out.append(RP(names[a], names[b], rnd.choice(labels)))
                if depth[a] > 0:
                    depth[a] -= 1
            elif r < 0.62:
                out.append({"op": "activate", "p": names[a]})
                depth[a] += 1
            elif r < 0.67 and depth[a] > 0:
                out.append({"op": "deactivate", "p": names[a]})
                depth[a] -= 1
            elif r < 0.78:
                over = names[a] if rnd.random() < 0.7 or n < 2 else [names[a], names[b]] if a != b else names[a]
                out.append(N(over, rnd.choice(["note", "a note with several words that wraps around", "two\nlines"]),
                             **({"side": rnd.choice(["right", "left", "over"])} if rnd.random() < 0.7 else {})))
            elif r < 0.82:
                out.append({"op": "space", "height": float(rnd.choice([0, 5, 20.5]))})
            elif level < 2:
                kind = rnd.choice(["loop", "alt", "opt", "par", "critical", "break"])
                guards = [rnd.choice(["", "x > 1", "until done"])] if kind not in ("alt", "par") else \
                    [rnd.choice(["a", "b", ""]) for _ in range(rnd.randint(0, 2))]
                sub = body(level + 1, rnd.randint(0, 3))
                if kind in ("alt", "par") and rnd.random() < 0.8:
                    sub.insert(rnd.randint(0, len(sub)), {"op": "branch", "guard": rnd.choice([None, "else", "other"])})
                out.append(F(kind, guards, sub))
        return out

    ops += body(0, rnd.randint(1, 9))
    opts = {"mirror": rnd.random() < 0.4, "autonumber": rnd.random() < 0.4}
    return {"name": f"random_{idx:03d}", "options": opts, "ops": ops}


def curated():
    web, api, db = "Web", "API", "Orders DB"
    return [
        {"name": "readme_checkout", "options": {"theme": "iiot_light"}, "ops": [
            P(web), P(api), P(db, "database"),
            M(web, api, "POST /orders", activate=True),
            F("loop", ["until committed"], [M(api, db, "INSERT order"), RP(db, api, "ok")], via="loop"),
            F("alt", ["paid"], [RP(api, web, "201 Created"), {"op": "branch", "guard": "declined"},
                                RP(api, web, "402 Payment Required")], via="alt"),
            N(api, "idempotent on the order key"),
        ]},
        {"name": "single", "ops": [P("Solo")]},
        {"name": "single_message", "ops": [P("Solo"), M("Solo", "Solo", "self")]},
        {"name": "autonumber_mirror", "options": {"autonumber": True, "mirror": True}, "ops": [
            P("A", "actor"), P("B"), P("C", "database"), M("A", "B", "one"), M("B", "C"), RP("C", "B", ""), M("B", "B", "self"),
        ]},
        {"name": "theme_paper", "options": {"theme": "paper", "width": 900}, "ops": [
            P("A"), P("B"), M("A", "B", "hi", activate=True), RP("B", "A", "bye"),
        ]},
        {"name": "nested_activations", "ops": [
            P("A"), P("B"), M("A", "B", "m1", activate=True), M("A", "B", "m2", activate=True),
            M("B", "B", "inner", activate=True), RP("B", "B", "r"), RP("B", "A", "r2"), RP("B", "A", "r3"),
            {"op": "activate", "p": "A"}, {"op": "deactivate", "p": "A"},
        ]},
        {"name": "activation_events", "ops": [
            P("A"), P("B"), {"op": "activate", "p": "A"}, M("A", "B", "x"), {"op": "activate", "p": "B"},
            {"op": "deactivate", "p": "B"}, {"op": "deactivate", "p": "A"}, {"op": "activate", "p": "A"},
        ]},
        {"name": "unclosed_bars", "ops": [P("A"), P("B"), M("A", "B", "x", activate=True), M("B", "A", "y", activate=True)]},
        {"name": "notes_all_sides", "ops": [
            P("A"), P("B"), P("C"),
            N("A", "left note", side="left"), N("B", "over B", side="over"), N("C", "right of C"),
            N(["A", "C"], "spans A and C with a lot of text to wrap around the width"), N(["A", "B"], "pair", side="right"),
            N("C", "narrow", width=40.0), N({"p": 0}, "by object"),
        ]},
        {"name": "frames_nested", "ops": [
            P("A"), P("B"),
            F("par", ["left", "right"], [M("A", "B", "p1"), {"op": "branch"}, M("B", "A", "p2"),
                                        F("opt", ["inner"], [N("A", "n")], via="opt")], via="par"),
            F("critical", ["c"], [], via="critical"), F("break", [""], [M("A", "A", "x")], via="break_"),
            F("loop", [], [], via=None) if False else F("loop", ["g"], [{"op": "space", "height": 10.0}]),
        ]},
        {"name": "branch_else_default", "ops": [
            P("A"), P("B"),
            F("alt", ["one", "two", "three"], [M("A", "B", "1"), {"op": "branch"}, M("A", "B", "2"), {"op": "branch"},
                                              M("A", "B", "3"), {"op": "branch", "guard": "extra"},
                                              {"op": "branch", "guard": "x", "else": True}], via="alt"),
        ]},
        {"name": "icons_and_long_names", "ops": [
            P("A very long participant name that must grow the header box wide", icon="database"),
            P("Sensor", icon="sensor"), P("X", "database", icon="server"), M("Sensor", "X", "reading"),
        ]},
        {"name": "empty_labels_and_markup", "ops": [P("A"), P("B"), M("A", "B"), M("A", "B", "**bold** *it*"), M("B", "B")]},
        {"name": "space_and_big_gaps", "ops": [P("A"), P("B"), P("C"), M("A", "C", "long way round " * 3), {"op": "space"},
                                              {"op": "space", "height": 0}, M("C", "A", "x")]},
        {"name": "right_edge_selfcall", "ops": [P("A"), P("B"), M("B", "B", "self call at the far right end"),
                                                 N("B", "right note at the end")]},
    ]


ERRORS = [
    ("kind", [P("A", "robot")]),
    ("empty_name", [P("  ")]),
    ("dup_name", [P("A"), P("A")]),
    ("bad_style", [P("A"), M("A", "A", "x", style="wavy")]),
    ("unknown_participant", [P("A"), M("A", "Z", "x")]),
    ("deactivate_inactive", [P("A"), M("A", "A", "x", deactivate=True)]),
    ("deactivate_event_inactive", [P("A"), {"op": "deactivate", "p": "A"}]),
    ("note_side", [P("A"), N("A", "t", side="up")]),
    ("note_empty", [P("A"), N("A", "")]),
    ("note_width", [P("A"), N("A", "t", width=0.0)]),
    ("note_three", [P("A"), P("B"), P("C"), N(["A", "B", "C"], "t")]),
    ("note_pair_left", [P("A"), P("B"), N(["A", "B"], "t", side="left")]),
    ("space_negative", [P("A"), {"op": "space", "height": -1.0}]),
    ("frame_kind", [P("A"), F("foo", [], [])]),
    ("frame_two_guards", [P("A"), F("loop", ["a", "b"], [])]),
    ("branch_on_loop", [P("A"), F("loop", ["a"], [{"op": "branch"}])]),
]


def export(ctx) -> dict:
    from diagrams_as_code.sequence import SequenceDiagram
    import diagrams_as_code.sequence as S

    rnd = random.Random(20261224)
    def valid(rec):
        try:
            replay(SequenceDiagram("v"), rec["ops"], [])
            return True
        except Exception:  # noqa: BLE001
            return False

    recipes = curated()
    for i in range(60):  # draw until the recipe is valid, so every random case exercises the layout
        rec = random_recipe(rnd, i)
        while not valid(rec):
            rec = random_recipe(rnd, i)
        recipes.append(rec)
    cases = []
    for rec in recipes:
        seq = SequenceDiagram(rec.get("title", rec["name"]), **rec.get("options", {}))
        entry = dict(rec)
        try:
            replay(seq, rec["ops"], [])
            entry["layout"] = enc_layout(seq.layout())
            entry["svg"] = seq.build().render_svg()
            entry["participants"] = [[p.name, p.kind, p.index] for p in seq.participants]
        except Exception as e:  # noqa: BLE001
            entry["error"] = {"type": type(e).__name__, "message": str(e)}
        cases.append(entry)

    errors = []
    for name, ops in ERRORS:
        seq = SequenceDiagram("E")
        try:
            replay(seq, ops, [])
            seq.layout()
            errors.append({"name": name, "ops": ops, "error": None})
        except Exception as e:  # noqa: BLE001
            errors.append({"name": name, "ops": ops, "error": {"type": type(e).__name__, "message": str(e)}})

    misc = {}
    seq = SequenceDiagram("M")
    try:
        seq.layout()
    except Exception as e:  # noqa: BLE001
        misc["no_participants"] = {"type": type(e).__name__, "message": str(e)}
    seq = SequenceDiagram("M")
    seq.participant("A")
    f = seq.loop("g")
    f.__enter__()
    try:
        seq.layout()
    except Exception as e:  # noqa: BLE001
        misc["open_frame"] = {"type": type(e).__name__, "message": str(e)}
    f.__exit__(None, None, None)
    try:
        f.__enter__()
    except Exception as e:  # noqa: BLE001
        misc["reenter"] = {"type": type(e).__name__, "message": str(e)}
    f2, f3 = seq.loop("a"), seq.alt("b")
    f2.__enter__()
    f3.__enter__()
    try:
        f2.__exit__(None, None, None)
    except Exception as e:  # noqa: BLE001
        misc["close_order"] = {"type": type(e).__name__, "message": str(e)}
    try:
        f2.branch()
    except Exception as e:  # noqa: BLE001
        misc["branch_loop"] = {"type": type(e).__name__, "message": str(e)}
    try:
        f3.__exit__(None, None, None)
        f3.branch()
    except Exception as e:  # noqa: BLE001
        misc["branch_closed"] = {"type": type(e).__name__, "message": str(e)}
    f4 = seq.alt("x")
    f4.__enter__()
    f5 = seq.loop("y")
    f5.__enter__()
    try:
        f4.branch()
    except Exception as e:  # noqa: BLE001
        misc["branch_outer"] = {"type": type(e).__name__, "message": str(e)}
    other = SequenceDiagram("O")
    q = other.participant("Q")
    try:
        seq.message(q, "A")
    except Exception as e:  # noqa: BLE001
        misc["foreign"] = {"type": type(e).__name__, "message": str(e)}
    try:
        seq.message(3, "A")
    except Exception as e:  # noqa: BLE001
        misc["bad_type"] = {"type": type(e).__name__, "message": str(e)}

    out = {
        "constants": {k: (R(v) if isinstance(v, float) else v) for k, v in vars(S).items()
                      if k.isupper() and isinstance(v, (float, int, tuple)) and not isinstance(v, bool)},
        "cases": cases,
        "errors": errors,
        "misc": misc,
    }
    for k, v in list(out["constants"].items()):
        if isinstance(v, tuple):
            out["constants"][k] = list(v)
    ctx.write_json("units/sequence.json", out)
    return {"cases": len(cases), "errors": len(errors)}
