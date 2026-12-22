"""CPython math results (libm-backed) that src/py/math.ts must reproduce bit for bit."""
from __future__ import annotations

import math
import random
import struct
import sys

N = 20000


def _next(x: float, k: int) -> float:
    for _ in range(abs(k)):
        x = math.nextafter(x, math.inf if k > 0 else -math.inf)
    return x


def _angles(rnd: random.Random) -> list[float]:
    out = [0.0, -0.0, 1e-300, 5e-324, 1e-10, 1e-5, 0.5, 1.0, math.pi, math.pi / 2, 1e22, 1e300, 1.7976931348623157e308,
           6381956970095103.0 * 2.0 ** 797, 355.0, 1.5707963267948966, 3.141592653589793, 2.0 ** 52, 2.0 ** 100]
    for k in range(-40, 41):
        base = k * math.pi / 2
        for d in (-2, -1, 0, 1, 2):
            out.append(_next(base, d))
    for k in range(200):
        out.append(float(2 ** rnd.randint(-1000, 1023)) * rnd.choice((-1, 1)))
    while len(out) < N:
        r = rnd.random()
        if r < 0.5:
            out.append(rnd.uniform(-4 * math.pi, 4 * math.pi))
        elif r < 0.65:
            k = rnd.randint(-8, 8)
            out.append(_next(k * math.pi / 2, rnd.randint(-3, 3)))
        elif r < 0.75:
            out.append(rnd.uniform(-1e5, 1e5))
        elif r < 0.85:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(-20, -1))
        elif r < 0.92:
            out.append(math.radians(rnd.randint(-720, 720) + rnd.choice((0, 0, 0.5, 0.25))))
        else:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(0, 22))
    return out


def _coords(rnd: random.Random) -> list[float]:
    out = [0.0, -0.0, 1.0, -1.0, 3.0, 4.0, 1e-300, 5e-324, 1e300, 1e154, 1e-154, 0.1, 0.2, 1e5, -1e5]
    while len(out) < 2 * N:
        r = rnd.random()
        if r < 0.5:
            out.append(rnd.uniform(-1e5, 1e5))
        elif r < 0.7:
            out.append(rnd.uniform(-1000, 1000))
        elif r < 0.8:
            out.append(float(rnd.randint(-2000, 2000)))
        elif r < 0.9:
            out.append(round(rnd.uniform(-500, 500), rnd.randint(0, 3)))
        else:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(-300, 300))
    return out


def _pairs(rnd: random.Random) -> list[tuple[float, float]]:
    cs = _coords(rnd)
    pairs = [(cs[2 * i], cs[2 * i + 1]) for i in range(N)]
    axes = [0.0, -0.0, 1.0, -1.0, 2.0, 1e-300, 1e300, 5e-324]
    for a in axes:
        for b in axes:
            pairs.append((a, b))
    for _ in range(2000):  # near-axis and equal-magnitude pairs the router produces
        v = rnd.uniform(-1e3, 1e3)
        pairs.append((v, rnd.choice((v, -v, v * 2, 0.0, _next(v, 1)))))
    return pairs


def _exp_args(rnd: random.Random) -> list[float]:
    out = [0.0, -0.0, 1.0, -1.0, 709.782712893384, -745.1332191019411, -745.2, -708.0, 1e-300, -1e-17, 1e-16,
           2.0 ** -53, 2.0 ** -54, math.log(2), math.log(10), 5e-324, 700.0, -700.0]
    while len(out) < N:
        r = rnd.random()
        if r < 0.5:
            out.append(rnd.uniform(-10, 10))
        elif r < 0.7:
            out.append(rnd.uniform(-745, 709))
        elif r < 0.85:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(-20, -1))
        else:
            out.append(rnd.uniform(-100, 100))
    return out


def _log_args(rnd: random.Random) -> list[float]:
    out = [1.0, 2.0, 10.0, 100.0, 1000.0, 1e-300, 5e-324, 1.7976931348623157e308, 0.5, math.e, 1.0000000000000002,
           0.9999999999999999, 1e15, 2.0 ** 52, 1e-5, 8.0, 0.1]
    while len(out) < N:
        r = rnd.random()
        if r < 0.4:
            out.append(rnd.uniform(0, 1e5))
        elif r < 0.6:
            out.append(10 ** rnd.uniform(-300, 300))
        elif r < 0.75:
            out.append(1.0 + rnd.uniform(-1, 1) * 10 ** rnd.randint(-16, -1))
        elif r < 0.85:
            out.append(float(rnd.randint(1, 5000)))
        else:
            out.append(10.0 ** rnd.randint(-10, 20))
    return [x for x in out if x > 0]


def _erf_args(rnd: random.Random) -> list[float]:
    out = [0.0, -0.0, 1e-300, 5e-324, 0.5, 1.0, -1.0, 6.0, 5.9, 5.8, 6.1, -6.0, 26.0, 1e-8, 3.0, 4.0, 5.0, 0.84506]
    while len(out) < N:
        r = rnd.random()
        if r < 0.5:
            out.append(rnd.uniform(-4, 4))
        elif r < 0.7:
            out.append(rnd.uniform(-6.5, 6.5))
        elif r < 0.85:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(-20, -1))
        else:
            out.append(rnd.uniform(-10, 10))
    return out


def _pow_args(rnd: random.Random) -> list[tuple[float, float]]:
    out = [(2.0, 10.0), (2.0, 0.5), (10.0, -3.0), (0.5, 3.0), (-2.0, 3.0), (-2.0, 2.0), (1.0, 1e300), (0.0, 2.0),
           (0.0, 0.5), (5e-324, 0.5), (1e300, 1.0), (1.5, 1074.0), (2.0, -1074.0), (2.0, 1023.0), (3.0, 0.3333333333333333),
           (7.0, 2.0), (1.0000000000000002, 1e15), (10.0, 22.0), (10.0, 23.0), (10.0, -22.0), (-8.0, 3.0), (-8.0, 1e300),
           (4.0, 0.5), (1e-300, 0.5), (1e-10, -2.0), (math.pi, 2.0), (-0.0, 3.0), (-0.0, 2.0)]
    while len(out) < N:
        r = rnd.random()
        if r < 0.25:
            out.append((rnd.uniform(0, 1e3), rnd.uniform(-20, 20)))
        elif r < 0.45:
            out.append((rnd.uniform(-1e3, 1e3), float(rnd.randint(-12, 12))))
        elif r < 0.6:
            out.append((rnd.uniform(0, 4), rnd.choice((0.5, 1.5, 2.5, -0.5, 1 / 3, 0.25, 0.75, 1.0, 2.0))))
        elif r < 0.75:
            out.append((float(rnd.randint(1, 100)), float(rnd.randint(-30, 60))))
        elif r < 0.85:
            out.append((rnd.uniform(0.5, 2.0), rnd.uniform(-500, 500)))
        else:
            out.append((10 ** rnd.uniform(-5, 5), rnd.uniform(-3, 3)))
    return out


def _unit_args(rnd: random.Random) -> list[float]:
    out = [0.0, -0.0, 1.0, -1.0, 0.5, -0.5, 1e-300, 5e-324, 1e-10, 2.0 ** -27, 2.0 ** -28, 2.0 ** -26, 0.7071067811865476,
           0.7071067811865475, 0.9999999999999999, -0.9999999999999999, 1.0000000000000002, 0.25, 0.8660254037844386,
           0.1, 0.3, 0.9, 0.99, 0.999999, 1e-5]
    for k in range(1, 21):
        out.append(math.cos(k * math.pi / 20))
        out.append(math.sin(k * math.pi / 20))
    while len(out) < N:
        r = rnd.random()
        if r < 0.5:
            out.append(rnd.uniform(-1, 1))
        elif r < 0.7:
            out.append(rnd.choice((-1, 1)) * (1 - 10 ** rnd.uniform(-16, -1)))
        elif r < 0.85:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(-12, -1))
        else:
            out.append(math.cos(math.radians(rnd.randint(0, 360) + rnd.choice((0, 0.5, 0.25)))))
    return out


def _erfc_args(rnd: random.Random) -> list[float]:
    out = [0.0, -0.0, 1e-300, 5e-324, 0.5, 1.0, -1.0, 6.0, -6.0, 5.9, -5.9, 10.0, 20.0, 26.0, 26.5, 27.0, 27.2, 27.3,
           27.5, 28.0, -26.0, 1e-8, 3.0, 4.0, 5.0, 0.84506, 0.4769362762044699, 2.5]
    while len(out) < 6000:
        r = rnd.random()
        if r < 0.5:
            out.append(rnd.uniform(-4, 4))
        elif r < 0.7:
            out.append(rnd.uniform(-6.5, 6.5))
        elif r < 0.85:
            out.append(rnd.uniform(-1, 1) * 10 ** rnd.randint(-20, -1))
        else:
            out.append(rnd.uniform(0, 28))
    return out


def export(ctx) -> dict:
    rnd = random.Random(20261221)
    data: dict[str, list] = {}

    def run(name, fn, argsets):
        rows = []
        for a in argsets:
            try:
                res = fn(*a)
            except (ValueError, OverflowError, ZeroDivisionError):
                continue
            if not math.isfinite(res):
                continue
            rows.append([list(a), repr(res)])
        data[name] = rows

    ang = [(x,) for x in _angles(rnd)]
    for name, fn in (("sin", math.sin), ("cos", math.cos), ("tan", math.tan)):
        run(name, fn, ang)
    pairs = _pairs(rnd)
    run("hypot", math.hypot, pairs)
    run("atan2", math.atan2, pairs)
    cs = _coords(rnd)
    run("hypot3", math.hypot, [(cs[i], cs[i + 1], cs[i + 2]) for i in range(0, 3 * 4000, 3)])
    run("exp", math.exp, [(x,) for x in _exp_args(rnd)])
    run("log", math.log, [(x,) for x in _log_args(rnd)])
    run("log10", math.log10, [(x,) for x in _log_args(rnd)])
    lb = [(x, b) for x, b in zip(_log_args(rnd), _log_args(rnd) * 2)]
    lb += [(8.0, 2.0), (1000.0, 10.0), (81.0, 3.0), (2.0, 10.0), (100.0, 10.0), (0.5, 2.0), (5.0, math.e)]
    run("log_base", math.log, lb)
    run("erf", math.erf, [(x,) for x in _erf_args(rnd)])
    run("pow", lambda x, y: x ** y if not isinstance(x ** y, complex) else math.nan, _pow_args(rnd))
    urnd = random.Random(20261223)  # drawn after everything above so earlier samples are unchanged
    ua = [(x,) for x in _unit_args(urnd)]
    run("asin", math.asin, ua)
    run("acos", math.acos, ua)
    run("erfc", math.erfc, [(x,) for x in _erfc_args(urnd)])
    ctx.write_json("units/py_math.json", {"python": sys.version.split()[0], "platform": sys.platform, **data})
    return {k: len(v) for k, v in data.items()}
