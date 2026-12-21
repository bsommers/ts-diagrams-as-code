import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Diagram } from "../../src/diagram.js";
import { Plot, logTicks, niceStep, ticks } from "../../src/plot.js";
import { pyRepr } from "../../src/py/format.js";
import { decode, replay } from "./replay.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/plot.json", import.meta.url), "utf8"));
const R = (xs: number[]): string[] => xs.map(pyRepr);

describe("niceStep", () => {
  for (const c of corpus.nice_step) it(`${c.args}`, () => expect(pyRepr(niceStep(c.args[0], c.args[1]))).toBe(c.out));
});

describe("logTicks", () => {
  for (const c of corpus.log_ticks) it(`${c.args}`, () => expect(R(logTicks(c.args[0], c.args[1]))).toEqual(c.out));
});

describe("ticks", () => {
  for (const c of corpus.ticks) it(`${c.args}`, () => expect(R(ticks(c.args[0], c.args[1], c.args[2], c.args[3]))).toEqual(c.out));
});

describe("Plot constructor", () => {
  for (const c of corpus.constructor) {
    it(JSON.stringify(c.kw), () => {
      const d = new Diagram("err");
      if (c.error) {
        let err: any;
        try {
          new Plot(d, c.kw);
        } catch (e) {
          err = e;
        }
        expect(err?.name).toBe(c.error);
        expect(err?.message).toBe(c.message);
      } else {
        expect(() => new Plot(d, c.kw)).not.toThrow();
      }
    });
  }
});

describe("px, inside, sample", () => {
  for (const [name, rec] of Object.entries<any>(corpus.query)) {
    const plot = (): Plot => new Plot(new Diagram("q"), rec.plot);
    it(`${name} px`, () => {
      const p = plot();
      for (const c of rec.px) expect(R(p.px(c.p[0], c.p[1]))).toEqual(c.out);
    });
    it(`${name} inside`, () => {
      const p = plot();
      for (const c of rec.inside) expect(p.inside(c.p)).toBe(c.out);
    });
    for (const s of rec.sample) {
      it(`${name} sample ${s.fn}`, () => {
        const got = plot().sample(decode({ fn: s.fn }), { lo: s.lo, hi: s.hi, n: s.n });
        // glibc's sin differs from py/math's by one ulp in rare cases (see docs/PORTING.md): x is exact, y within 4e-16 relative.
        expect(got.length).toBe(s.out.length);
        got.forEach((q, i) => {
          const want = s.out[i];
          if (q === null || want === null) return expect(q === null).toBe(want === null);
          expect(pyRepr(q[0])).toBe(want[0]);
          expect(Math.abs(q[1] - Number(want[1]))).toBeLessThanOrEqual(4e-16 * Math.max(1, Math.abs(q[1])));
        });
      });
    }
  }
});

function scene(rec: any): void {
  const d = new Diagram("plot", { theme: "paper" });
  const p = new Plot(d, rec.plot);
  expect(replay(p, rec.ops)).toEqual(rec.returns);
  expect(d.renderSvg()).toBe(rec.svg);
}

describe("scenes (SVG byte for byte)", () => {
  for (const [name, rec] of Object.entries<any>(corpus.scenes)) it(name, () => scene(rec));
});

describe("random scenes", () => {
  corpus.random.forEach((rec: any, i: number) => it(`random_${i}`, () => scene(rec)));
});

describe("function overloads", () => {
  it("positional lo and hi equal the options form", () => {
    const a = new Diagram("t", { theme: "paper" });
    new Plot(a, { x: [0, 4], y: [-2, 2] }).function(Math.sin, 1, 3);
    const b = new Diagram("t", { theme: "paper" });
    new Plot(b, { x: [0, 4], y: [-2, 2] }).function(Math.sin, { lo: 1, hi: 3 });
    expect(a.renderSvg()).toBe(b.renderSvg());
  });
});
