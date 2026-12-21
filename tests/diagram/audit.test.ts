import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFECTS, AUDIT_EPS as EPS, Finding, auditDiagram, auditFindings, edgeProblems, findingsJson, labelOverflows, sharedRun, side,
} from "../../src/audit.js";
import { Edge } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import { build } from "./recipe.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/audit.json", import.meta.url), "utf8"));
const box = (v: number[]): Rect => new Rect(v[0]!, v[1]!, v[2]!, v[3]!);

describe("audit constants", () => {
  it("DEFECTS and EPS", () => {
    expect([...DEFECTS]).toEqual(corpus.defects);
    expect(EPS).toBe(corpus.eps);
  });
});

describe("edgeProblems", () => {
  for (const c of corpus.edge_problems) {
    it(c.name, () => {
      const a = new Shape("a", "A");
      const b = new Shape("b", "B");
      a.bounds = box(c.a);
      b.bounds = box(c.b);
      const e = new Edge(a, b, { manualWaypoints: c.fixed ? [new Point(1, 1)] : null });
      const path = new RoutedPath(c.kind as PathKind, c.points.map((p: number[]) => new Point(p[0]!, p[1]!)));
      expect(edgeProblems(e, path, c.others.map(box))).toEqual(c.out);
    });
  }
  it("non_finite", () => {
    const a = new Shape("a", "A");
    const b = new Shape("b", "B");
    const e = new Edge(a, b);
    const path = new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(Number.NaN, 1)]);
    expect(edgeProblems(e, path, [])).toEqual(["non_finite"]);
    expect(edgeProblems(e, new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(Infinity, 1)]), [])).toEqual(["non_finite"]);
  });
});

describe("side and sharedRun", () => {
  const r = new Rect(10, 20, 100, 60);
  for (const s of corpus.sides) it(`side ${JSON.stringify(s.p)}`, () => expect(side(new Point(s.p[0], s.p[1]), r)).toBe(s.side));
  corpus.shared_run.forEach((s: any, i: number) => {
    it(`sharedRun ${i}`, () => {
      const pts = (x: number[][]): [Point, Point] => [new Point(x[0]![0]!, x[0]![1]!), new Point(x[1]![0]!, x[1]![1]!)];
      expect(sharedRun(pts(s.s1), pts(s.s2))).toBe(s.run);
    });
  });
});

describe("Finding and findingsJson", () => {
  it("str", () => expect(new Finding("edge_through_node", "A -> B crosses 'C'").toString()).toBe(corpus.finding_str));
  it("findingsJson", () => {
    expect(findingsJson([new Finding("k", "d", ["a", "b"]), new Finding("k2", "d2")], ["warn one", 2])).toEqual(corpus.findings_json);
  });
});

describe("auditFindings", () => {
  const recipes = new Map<string, any>(corpus.recipes.map((r: any) => [r.name, r]));
  for (const rec of corpus.findings) {
    it(rec.name, () => {
      const d = build(recipes.get(rec.name));
      const found = auditFindings(d);
      expect(found.map((f) => ({ kind: f.kind, detail: f.detail, ids: [...f.ids] }))).toEqual(rec.findings);
      expect(findingsJson(found)).toEqual(rec.json);
      expect(found.map(String)).toEqual(rec.str);
      expect(Object.fromEntries(auditDiagram(d))).toEqual(rec.counts);
      expect(Object.fromEntries(d.shapes.map((s) => [s.id, labelOverflows(s)]))).toEqual(rec.overflow);
    });
  }
});
