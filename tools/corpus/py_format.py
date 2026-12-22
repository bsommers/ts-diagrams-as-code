"""CPython number semantics the TS port emulates (src/py/format.ts)."""
from __future__ import annotations

import math
import random
import re
import sys


def _floats() -> list[float]:
    rnd = random.Random(20261220)
    edge = [0.0, -0.0, 0.5, 1.5, 2.5, -0.5, -2.5, 0.125, 0.375, -0.125, 1.0005, 2.675, 1e-5, 1.5e-5,
            0.0001, 0.00012345, 1e16, 1.5e16, 123456789012345678.0, 9.999999, 0.0005, 0.0015,
            0.0025, -0.0005, 1/3, 2/3, 100.0, 1e21, 1e-7, 5e-324, 1.7976931348623157e308,
            12.3455, 12.3445, 0.1 + 0.2, 1e15 + 0.3, 3.14159, -273.15, 299.99999999]
    vals = list(edge)
    for _ in range(400):
        vals.append(rnd.uniform(-2000, 2000))
    for _ in range(200):
        vals.append(round(rnd.uniform(-500, 500), rnd.randint(1, 6)) + rnd.choice([0, 5e-4, -5e-4, 5e-3]))
    for k in range(0, 2000):
        vals.append(k / 8.0)       # exact binary ties at 2 and 3 places
        vals.append(k / 1000.0 + 0.0005)
    return vals


def export(ctx) -> dict:
    from diagrams_as_code.renderer_svg import _num, fix_precision

    floats = _floats()
    cases = []
    for x in floats:
        case = {"x": x, "repr": repr(x)}
        if math.isfinite(x):
            case["round0"] = repr(float(round(x))) if abs(x) < 1e300 else None
            case["round2"] = repr(round(x, 2))
            case["round3"] = repr(round(x, 3))
            case["fixed2"] = f"{x:.2f}"
            case["fixed3"] = f"{x:.3f}"
            case["fixed6"] = f"{x:.6f}"
            case["num"] = _num(x)
        cases.append(case)
    rnd = random.Random(7)
    sums = []
    for n in (2, 3, 5, 10, 50, 200):
        for _ in range(20):
            xs = [rnd.uniform(-1, 1) * 10 ** rnd.randint(-3, 6) for _ in range(n)]
            sums.append({"xs": xs, "sum": repr(sum(xs))})
    hyp = []
    for _ in range(300):
        a, b = rnd.uniform(-1e4, 1e4), rnd.uniform(-1e4, 1e4)
        hyp.append({"a": a, "b": b, "hypot": repr(math.hypot(a, b)), "atan2": repr(math.atan2(a, b)),
                    "sin": repr(math.sin(a / 1000)), "cos": repr(math.cos(a / 1000)),
                    "sqrt": repr(math.sqrt(abs(a)))})
    divmod_cases = []
    for a in (-7.5, -7.0, -1.0, 0.0, 3.0, 7.25, 10.0, -10.0):
        for b in (-3.0, -2.0, 2.0, 3.0, 0.5):
            divmod_cases.append({"a": a, "b": b, "floordiv": repr(a // b), "mod": repr(a % b)})
    markup = [
        '<rect x="1.23456" y="-0.004" width="10.005" height="2.675"/>',
        '<path d="M 0.125 0.375 L 1e-05 2.5 C 1.0005 2 3.14159 4 5.5 6.25"/>',
        '<g transform="translate(10.12345 20.5) scale(0.0133333) rotate(45.123456)"><text x="3.333">p &lt; 0.00125</text></g>',
        '<polyline points="0.001,0.0049 100.9999,200.0051"/>',
    ]
    precision = [{"in": m, "places": p, "out": fix_precision(m, p)} for m in markup for p in (0, 1, 2, 3)]
    # format(x, "g") / "+g" / ",.nf" / "{n:,}" (py/format.ts: pyFormatG, pyFormatGSigned, pyFormatThousands, ...)
    grnd = random.Random(20261222)
    gx = list(floats[:40]) + [float("inf"), float("-inf"), float("nan"), 0.5, 1e5, 123456.0, 1234567.0, 999999.5,
                              9999995.0, 0.00001, 0.0001, 0.000099999949, 0.0000999999501, 1e100, 1.5e-100,
                              2.5, 0.25, 0.375, 1e22, 12345.65, 1e-320, 2.2250738585072014e-308]
    for _ in range(300):
        gx.append(grnd.uniform(-1, 1) * 10 ** grnd.randint(-12, 22))
    for k in range(0, 400):
        gx.append(k / 16.0)            # exact ties at several precisions
        gx.append(k * 125.0 / 1000.0)
    gcases = []
    for x in gx:
        c = {"x": x if math.isfinite(x) else repr(x), "g": {}, "gs": {}}  # non-finite as "inf"/"-inf"/"nan"
        for p in range(1, 18):
            c["g"][str(p)] = f"{x:.{p}g}"
            c["gs"][str(p)] = f"{x:+.{p}g}"
        c["g_default"] = f"{x:g}"
        c["gs_default"] = f"{x:+g}"
        c["g0"] = f"{x:.0g}"
        if True:
            c["fixed_signed2"] = f"{x:+.2f}"
            c["fixed_signed0"] = f"{x:+.0f}"
            c["thousands"] = {str(d): f"{x:,.{d}f}" for d in (0, 1, 2, 3, 6)}
        gcases.append(c)
    ints = [0, 1, -1, 12, 999, 1000, -1000, 1234, 12345, 123456, 1234567, -1234567, 2 ** 30, 2 ** 53, 2 ** 63,
            -(2 ** 64), 10 ** 21, 10 ** 30 + 7]
    ints += [grnd.randint(-10 ** 12, 10 ** 12) for _ in range(40)]
    int_cases = [{"n": str(n), "thousands": f"{n:,}"} for n in ints]
    ctx.write_json("units/py_format.json", {
        "python": sys.version.split()[0],
        "floats": cases, "sums": sums, "math": hyp, "divmod": divmod_cases,
        "fix_precision": precision,
        "g_cases": gcases, "int_thousands": int_cases,
    })
    return {"floats": len(cases), "sums": len(sums), "math": len(hyp)}
