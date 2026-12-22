import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  pyFloorDiv, pyFormatFixed, pyFormatFixedSigned, pyFormatG, pyFormatGSigned, pyFormatThousands,
  pyFormatThousandsInt, pyMod, pyRepr, pyRound, pySum, svgNum,
} from "../../src/py/format.js";

const corpus = JSON.parse(readFileSync(new URL("../../conformance/units/py_format.json", import.meta.url), "utf8"));

describe("py/format against CPython", () => {
  it("repr", () => {
    const bad = corpus.floats.filter((c: any) => pyRepr(c.x) !== c.repr).slice(0, 5);
    expect(bad).toEqual([]);
  });
  it("round(x, 2), round(x, 3), round(x)", () => {
    const bad = corpus.floats
      .filter((c: any) => c.round3 !== undefined)
      .filter((c: any) => pyRepr(pyRound(c.x, 2)) !== c.round2 || pyRepr(pyRound(c.x, 3)) !== c.round3
        || (c.round0 !== null && pyRepr(pyRound(c.x)) !== c.round0))
      .slice(0, 5);
    expect(bad).toEqual([]);
  });
  it("format .2f .3f .6f", () => {
    const bad = corpus.floats
      .filter((c: any) => c.fixed2 !== undefined)
      .filter((c: any) => pyFormatFixed(c.x, 2) !== c.fixed2 || pyFormatFixed(c.x, 3) !== c.fixed3
        || pyFormatFixed(c.x, 6) !== c.fixed6)
      .slice(0, 5);
    expect(bad).toEqual([]);
  });
  it("renderer_svg._num", () => {
    const bad = corpus.floats.filter((c: any) => c.num !== undefined && svgNum(c.x) !== c.num).slice(0, 5);
    expect(bad).toEqual([]);
  });
  it("sum()", () => {
    const bad = corpus.sums.filter((c: any) => pyRepr(pySum(c.xs)) !== c.sum).slice(0, 5);
    expect(bad).toEqual([]);
  });
  it("// and %", () => {
    const bad = corpus.divmod.filter((c: any) => pyRepr(pyFloorDiv(c.a, c.b)) !== c.floordiv
      || pyRepr(pyMod(c.a, c.b)) !== c.mod);
    expect(bad).toEqual([]);
  });
  it("libm agreement (informational: Math.* vs CPython)", () => {
    const fns: Record<string, (c: any) => number> = {
      hypot: (c) => Math.hypot(c.a, c.b), atan2: (c) => Math.atan2(c.a, c.b),
      sin: (c) => Math.sin(c.a / 1000), cos: (c) => Math.cos(c.a / 1000), sqrt: (c) => Math.sqrt(Math.abs(c.a)),
    };
    const diffs: Record<string, number> = {};
    for (const [k, f] of Object.entries(fns)) diffs[k] = corpus.math.filter((c: any) => pyRepr(f(c)) !== c[k]).length;
    console.log("libm mismatches out of", corpus.math.length, diffs);
    expect(diffs.sqrt).toBe(0);
  });

  const gx = (c: any): number => (typeof c.x === "string" ? { inf: Infinity, "-inf": -Infinity, nan: NaN }[c.x as string]! : c.x);
  it("format(x, '.{p}g') for p = 1..17, default g, and .0g", () => {
    expect(corpus.g_cases.length).toBeGreaterThan(1000);
    const bad: string[] = [];
    for (const c of corpus.g_cases) {
      const x = gx(c);
      for (let p = 1; p <= 17; p++) if (pyFormatG(x, p) !== c.g[p]) bad.push(`${c.x} p=${p}: ${pyFormatG(x, p)} vs ${c.g[p]}`);
      if (pyFormatG(x) !== c.g_default) bad.push(`${c.x} default`);
      if (pyFormatG(x, 0) !== c.g0) bad.push(`${c.x} p=0`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("format(x, '+.{p}g') and '+.Nf'", () => {
    const bad: string[] = [];
    for (const c of corpus.g_cases) {
      const x = gx(c);
      for (let p = 1; p <= 17; p++) if (pyFormatGSigned(x, p) !== c.gs[p]) bad.push(`${c.x} p=${p}`);
      if (pyFormatGSigned(x) !== c.gs_default) bad.push(`${c.x} default`);
      if (pyFormatFixedSigned(x, 2) !== c.fixed_signed2 || pyFormatFixedSigned(x, 0) !== c.fixed_signed0) bad.push(`${c.x} fixed`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("format(x, ',.Nf')", () => {
    const bad: string[] = [];
    for (const c of corpus.g_cases) {
      for (const d of [0, 1, 2, 3, 6]) if (pyFormatThousands(gx(c), d) !== c.thousands[d]) bad.push(`${c.x} d=${d}`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("format(n, ',') for ints", () => {
    const bad = corpus.int_thousands.filter((c: any) => pyFormatThousandsInt(BigInt(c.n)) !== c.thousands);
    expect(bad).toEqual([]);
    expect(pyFormatThousandsInt(1234567)).toBe("1,234,567");
    expect(() => pyFormatThousandsInt(1.5)).toThrow();
  });
});
