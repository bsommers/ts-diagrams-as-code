import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pyFloorDiv, pyFormatFixed, pyMod, pyRepr, pyRound, pySum, svgNum } from "../../src/py/format.js";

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
});
