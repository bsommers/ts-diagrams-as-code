"""Shared helpers for units_plot.py and units_draft.py: named test functions and a scene replayer."""
from __future__ import annotations

import math

FN1 = {
    "sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan, "exp": math.exp, "log": math.log,
    "inv": lambda x: 1 / x, "sq": lambda x: x * x, "cube": lambda x: x * x * x, "abs": abs,
    "half": lambda x: 0.5 * x, "neg": lambda x: -x,
}
FN2 = {"xmy": lambda x, y: x - y, "inv_xy": lambda x, y: y / x, "decay": lambda x, y: x - 0.5 * y}
FNPT = {
    "rot": lambda x, y: (-y, x), "damped": lambda x, y: (y, -x - 0.4 * y),
    "blowup": lambda x, y: (x * x + 1.0, y * y + 1.0), "zero": lambda x, y: (0.0, 0.0),
}


def decode(v):
    if isinstance(v, dict) and "fn" in v:
        return {"2": FN2, "pt": FNPT}.get(v.get("kind"), FN1)[v["fn"]]
    if isinstance(v, dict) and "map" in v:
        return {k: t for k, t in v["map"]}
    if isinstance(v, list):
        return tuple(decode(x) for x in v)
    return v


def enc(v):
    if v is None or isinstance(v, (str, bool)):
        return v
    if isinstance(v, (int, float)):
        return repr(float(v))
    if isinstance(v, (list, tuple)):
        return [enc(x) for x in v]
    return "obj"


def call(fn, encode=lambda v: v):
    try:
        return {"out": encode(fn())}
    except Exception as e:  # noqa: BLE001
        return {"error": type(e).__name__, "message": str(e)}


def replay(obj, ops):
    """Run each op ``{"m": method, "a": [args], "kw": {...}}`` on ``obj``; return the encoded results."""
    rets = []
    for op in ops:
        args = [decode(a) for a in op["a"]]
        kw = {k: decode(v) for k, v in op["kw"].items()}
        try:
            rets.append(enc(getattr(obj, op["m"])(*args, **kw)))
        except Exception as e:  # noqa: BLE001  (an op that raises is part of the record)
            rets.append({"error": type(e).__name__, "message": str(e)})
    return rets
