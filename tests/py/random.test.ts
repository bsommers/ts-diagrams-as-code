import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pyRepr } from "../../src/py/format.js";
import { PyRandom } from "../../src/py/random.js";

// Corpus: conformance/units/py_random.json, recorded from CPython 3.13 by tools/corpus/units_py_random.py.
const corpus = JSON.parse(readFileSync(new URL("../../conformance/units/py_random.json", import.meta.url), "utf8")) as {
  cases: any[];
};

// gauss() calls cos, sin and log. glibc's sin and cos are not correctly rounded (see tests/py/math.test.ts), and
// src/py/math.ts returns the correctly rounded value, so a sequence can differ by 1 ULP. Exactly these samples
// do (seed, index into the sequence); the test fails if any other differs or if one of these starts to match.
const KNOWN_GAUSS = ["18446744073709551619:18", "18446744073709551619:19"];
const KNOWN_MIXED = ["18446744073709551619:gauss:-0.1892821656105588", "18446744073709551619:gauss:-0.35881095555665865"];

describe("py/random against CPython random.Random", () => {
  it("random(): several seeds and sequence lengths", () => {
    const rows = corpus.cases.filter((c) => c.random);
    expect(rows.length).toBeGreaterThan(50);
    for (const c of rows) {
      const r = new PyRandom(BigInt(c.seed));
      const got = Array.from({ length: c.n }, () => pyRepr(r.random()));
      expect(got, `seed ${c.seed} n ${c.n}`).toEqual(c.random);
    }
  });
  it("uniform(a, b)", () => {
    for (const c of corpus.cases.filter((c) => c.uniform)) {
      const r = new PyRandom(BigInt(c.seed));
      expect(c.uniform.map(() => pyRepr(r.uniform(-2.5, 7.25))), `seed ${c.seed}`).toEqual(c.uniform);
    }
  });
  it("gauss(mu, sigma), including the cached second value", () => {
    const idx: string[] = [];
    for (const c of corpus.cases.filter((c) => c.gauss)) {
      const r = new PyRandom(BigInt(c.seed));
      c.gauss.forEach((want: string, i: number) => {
        if (pyRepr(r.gauss(0.002, 0.014)) !== want) idx.push(`${c.seed}:${i}`);
      });
    }
    expect(idx).toEqual(KNOWN_GAUSS);
  });
  it("interleaved random, uniform and gauss", () => {
    const bad: string[] = [];
    for (const c of corpus.cases.filter((c) => c.mixed)) {
      const r = new PyRandom(BigInt(c.seed));
      for (const [k, want] of c.mixed as Array<[string, string]>) {
        const got = pyRepr(k === "gauss" ? r.gauss(0, 1) : k === "uniform" ? r.uniform(0, 2.5) : r.random());
        if (got !== want) bad.push(`${c.seed}:${k}:${got}`);
      }
    }
    expect(bad).toEqual(KNOWN_MIXED);
  });
  it("accepts a plain number seed", () => {
    expect(new PyRandom(42).random()).toBe(new PyRandom(42n).random());
  });
});
