"""CPython random.Random sequences that src/py/random.ts must reproduce bit for bit."""
from __future__ import annotations

import random
import sys

SEEDS = [0, 1, 2, 7, 42, 123, 2024, 20261220, 2 ** 31, 2 ** 32 - 1, 2 ** 32, 2 ** 32 + 5, 2 ** 53 - 1, 2 ** 64 + 3,
         2 ** 100 + 12345, -1, -42]


def export(ctx) -> dict:
    rows = []
    for seed in SEEDS:
        for n in (1, 5, 50, 700, 1500):  # 700 and 1500 cross the 624-word state refresh
            r = random.Random(seed)
            rows.append({"seed": str(seed), "n": n, "random": [repr(r.random()) for _ in range(n)]})
        r = random.Random(seed)
        rows.append({"seed": str(seed), "uniform": [repr(r.uniform(-2.5, 7.25)) for _ in range(40)]})
        r = random.Random(seed)
        rows.append({"seed": str(seed), "gauss": [repr(r.gauss(0.002, 0.014)) for _ in range(61)]})  # odd count: cached value
        r = random.Random(seed)
        mixed = []
        for i in range(60):
            if i % 3 == 0:
                mixed.append(["gauss", repr(r.gauss(0, 1))])
            elif i % 3 == 1:
                mixed.append(["uniform", repr(r.uniform(0, 2.5))])
            else:
                mixed.append(["random", repr(r.random())])
        rows.append({"seed": str(seed), "mixed": mixed})
    ctx.write_json("units/py_random.json", {"python": sys.version.split()[0], "cases": rows})
    return {"cases": len(rows)}
