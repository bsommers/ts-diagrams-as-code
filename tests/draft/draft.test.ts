import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Diagram } from "../../src/diagram.js";
import { Draft, RUNOUT, THICK, THIN, INK, catmullRom, ecgBeat, hatchSegments } from "../../src/draft.js";
import { pyRepr } from "../../src/py/format.js";
import { replay } from "../plot/replay.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/draft.json", import.meta.url), "utf8"));
const R = (p: readonly number[]): string[] => p.map(pyRepr);

describe("constants", () => {
  it("match the Python module", () => {
    expect(INK).toBe(corpus.consts.ink);
    expect(pyRepr(THIN)).toBe(corpus.consts.thin);
    expect(pyRepr(THICK)).toBe(corpus.consts.thick);
    expect(RUNOUT).toBe(corpus.consts.runout);
  });
});

describe("catmullRom", () => {
  corpus.catmull_rom.forEach((c: any, i: number) => it(`case ${i}`, () => expect(catmullRom(c.points, c.closed, c.tension)).toBe(c.out)));
});

describe("hatchSegments", () => {
  corpus.hatch_segments.forEach((c: any, i: number) =>
    it(`case ${i}`, () => expect(hatchSegments(c.polygon, c.angle, c.gap).map(([a, b]) => [R(a), R(b)])).toEqual(c.out)));
});

describe("ecgBeat", () => {
  for (const c of corpus.ecg_beat) it(`${c.phase}`, () => expect(pyRepr(ecgBeat(c.phase))).toBe(c.out));
});

describe("scenes (SVG byte for byte)", () => {
  for (const [name, runs] of Object.entries<any>(corpus.scenes)) {
    for (const rec of runs) {
      it(`${name} ${JSON.stringify(rec.ctor)}`, () => {
        const d = new Diagram(name, { theme: "paper" });
        const k = new Draft(d, rec.ctor);
        expect(replay(k, rec.ops, { ecg: ecgBeat })).toEqual(rec.returns);
        expect(d.renderSvg()).toBe(rec.svg);
      });
    }
  }
});
