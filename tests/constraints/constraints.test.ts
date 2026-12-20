import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ConstraintSolver, RuntimeError } from "../../src/constraints.js";
import { AbsoluteConstraint, AlignConstraint, Constraint, RelativeConstraint, Shape, toConstraint } from "../../src/elements.js";
import { Anchor, Rect } from "../../src/geometry.js";
import { KeyError, TypeError_, ValueError } from "../../src/errors.js";
import { runScene } from "./scene.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/constraints.json", import.meta.url), "utf8"));

describe("constraint scenes (Python solver, bit for bit)", () => {
  it("has 50+ scenes", () => {
    expect(corpus.scenes.length).toBeGreaterThanOrEqual(50);
  });
  corpus.scenes.forEach((sc: any, i: number) => {
    it(`${sc.name}`, () => {
      expect(runScene(sc)).toEqual(corpus.results[i]);
    });
  });
});

// ---- ports of tests/test_constraints.py ---------------------------------------------------

describe("ConstraintSolver (port of test_constraints.py)", () => {
  it("element defaults and metadata", () => {
    const s = new Shape("s1", "Default Shape");
    expect(s.width).toBe(120);
    expect(s.height).toBe(60);
    expect(s.kind).toBe("box");
    expect(s.icon).toBeNull();
  });

  it("absolute placement, with and without a centre anchor", () => {
    const solver = new ConstraintSolver();
    const s1 = new Shape("s1", "Sensor", 100, 50).at(200, 150);
    const s2 = new Shape("s2", "Sensor", 100, 50).at(200, 150, Anchor.CENTER);
    const s3 = new Shape("s3", "S", 100, 50).at(100, 100, "top_right");
    solver.add(s1, s2, s3);
    solver.solve();
    expect([s1.bounds.x, s1.bounds.y]).toEqual([200, 150]);
    expect([s2.bounds.x, s2.bounds.y]).toEqual([150, 125]);
    expect([s3.bounds.x, s3.bounds.y]).toEqual([0, 100]);
  });

  it("relative directions and alignments", () => {
    const solver = new ConstraintSolver();
    const base = new Shape("base", "Base", 100, 80).at(100, 100);
    const mk = (id: string) => new Shape(id, id, 40, 20);
    const els = {
      rTop: mk("rt").rightOf(base, 10, "top"),
      rBottom: mk("rb").rightOf(base, 10, "bottom"),
      rCenter: mk("rc").rightOf(base, { margin: 10, align: "center" }),
      lTop: mk("lt").leftOf(base, 10, "top"),
      lBottom: mk("lb").leftOf(base, 10, "bottom"),
      lCenter: mk("lc").leftOf(base, 10, "center"),
      bLeft: mk("bl").below(base, 10, "left"),
      bRight: mk("br").below(base, 10, "right"),
      bCenter: mk("bc").below(base, 10, "center"),
      aLeft: mk("al").above(base, 10, "left"),
      aRight: mk("ar").above(base, 10, "right"),
      aCenter: mk("ac").above(base, 10, "center"),
    };
    solver.add(base, ...Object.values(els));
    solver.solve();
    const eq = (r: Rect, x: number, y: number) => expect(r).toEqual(new Rect(x, y, 40, 20));
    eq(els.rTop.bounds, 210, 100);
    eq(els.rBottom.bounds, 210, 160);
    eq(els.rCenter.bounds, 210, 130);
    eq(els.lTop.bounds, 50, 100);
    eq(els.lBottom.bounds, 50, 160);
    eq(els.lCenter.bounds, 50, 130);
    eq(els.bLeft.bounds, 100, 190);
    eq(els.bRight.bounds, 160, 190);
    eq(els.bCenter.bounds, 130, 190);
    eq(els.aLeft.bounds, 100, 70);
    eq(els.aRight.bounds, 160, 70);
    eq(els.aCenter.bounds, 130, 70);
  });

  it("resolves a chain added in reverse order", () => {
    const solver = new ConstraintSolver();
    const s1 = new Shape("s1", "S1", 100, 50).at(0, 0);
    const s2 = new Shape("s2", "S2", 100, 50).rightOf(s1, 10);
    const s3 = new Shape("s3", "S3", 100, 50).rightOf(s2, 10);
    const s4 = new Shape("s4", "S4", 100, 50).rightOf(s3, 10);
    solver.add(s4, s3, s2, s1);
    solver.solve();
    expect([s1.bounds.x, s2.bounds.x, s3.bounds.x, s4.bounds.x]).toEqual([0, 110, 220, 330]);
  });

  it("raises RuntimeError for cycles and for targets the solver does not know", () => {
    const solver = new ConstraintSolver();
    const s1 = new Shape("s1", "S1", 100, 50);
    const s2 = new Shape("s2", "S2", 100, 50);
    s1.rightOf(s2, 10);
    s2.rightOf(s1, 10);
    solver.add(s1, s2);
    expect(() => solver.solve()).toThrow(RuntimeError);
    expect(() => solver.solve()).toThrow(/Unresolved constraints/);
    const solver2 = new ConstraintSolver();
    const a = new Shape("a", "A", 100, 50);
    solver2.add(new Shape("b", "B", 100, 50).rightOf(a));
    expect(() => solver2.solve()).toThrow(/Unresolved constraints/);
    expect(() => solver2.solve(false)).not.toThrow();
  });

  it("raises ValueError for unknown direction and align", () => {
    for (const [direction, align, msg] of [
      ["diagonal", "center", /Unknown direction/],
      ["right", "diagonal", /Unknown align/],
    ] as const) {
      const solver = new ConstraintSolver();
      const s1 = new Shape("s1", "S1", 100, 50).at(0, 0);
      const s2 = new Shape("s2", "S2", 100, 50);
      s2.constraints.push(Constraint.fromDict({ type: "relative_dir", target: s1, direction, margin: 10, align }));
      solver.add(s1, s2);
      expect(() => solver.solve()).toThrow(ValueError);
      expect(() => solver.solve()).toThrow(msg);
    }
  });

  it("add takes sequences and validates its input", () => {
    const solver = new ConstraintSolver();
    const s1 = new Shape("s1", "S1", 100, 50).at(0, 0);
    const s2 = new Shape("s2", "S2", 100, 50).rightOf(s1);
    const s3 = new Shape("s3", "S3", 100, 50).below(s1);
    const s4 = new Shape("s4", "S4", 100, 50).rightOf(s3);
    solver.add([s1, s2]);
    solver.add([s3, s4]);
    solver.solve();
    expect([s2.bounds.x, s3.bounds.y, s4.bounds.x]).toEqual([120, 70, 120]);

    const bad = new ConstraintSolver();
    expect(() => bad.add("invalid_element" as any)).toThrow(TypeError_);
    expect(() => bad.add("invalid_element" as any)).toThrow(/Expected Element or sequence of Elements/);
    expect(() => bad.add([new Shape("x1", "S1"), 123 as any])).toThrow(/Expected Element/);
    const dup = new ConstraintSolver();
    dup.add(new Shape("s1", "S1"));
    expect(() => dup.add(new Shape("s1", "dup"))).toThrow(/Duplicate element id/);
  });

  it("typed constraints, dict behaviour and coercion", () => {
    const absC = new AbsoluteConstraint({ x: 100, y: 50, anchor: Anchor.CENTER });
    expect(absC.type).toBe("absolute");
    expect(absC.getItem("x")).toBe(100);
    expect(absC.has("_source")).toBe(false);
    expect(absC.get("_source")).toBeNull();
    absC.setItem("_source", "auto");
    expect(absC.getItem("_source")).toBe("auto");
    expect(absC.has("_source")).toBe(true);
    absC.source = null;
    expect(absC.has("_source")).toBe(false);

    const target = new Shape("t1", "Target");
    const rel = new RelativeConstraint({ target, direction: "right", margin: 30, align: "top" });
    expect(rel.type).toBe("relative_dir");
    expect(rel.target).toBe(target);
    const al = new AlignConstraint({ target, align: "center", axis: "horizontal" });
    expect(al.type).toBe("align");

    const coerced = toConstraint(new Map<string, unknown>([["type", "absolute"], ["x", 10], ["y", 20], ["anchor", "top_left"]]));
    expect(coerced).toBeInstanceOf(AbsoluteConstraint);
    expect(toConstraint(absC)).toBe(absC);
    const dRel = toConstraint({ type: "relative_dir", target, direction: "below", margin: 15, align: "center" });
    expect(dRel).toBeInstanceOf(RelativeConstraint);
    expect((dRel as RelativeConstraint).direction).toBe("below");

    const s = new Shape("s", "S");
    s.at(10, 20);
    s.rightOf(target);
    s.alignWith(target);
    expect(s.constraints[0]).toBeInstanceOf(AbsoluteConstraint);
    expect(s.constraints[1]).toBeInstanceOf(RelativeConstraint);
    expect(s.constraints[2]).toBeInstanceOf(AlignConstraint);
    expect(() => toConstraint(5 as any)).toThrow(TypeError_);
    expect(() => absC.getItem("nope")).toThrow(KeyError);
  });

  it("align_with solving", () => {
    const solver = new ConstraintSolver();
    const base = new Shape("base", "Base", 100, 80).at(100, 100);
    const cX = new Shape("c_x", "CX", 40, 30).at(0, 200).alignWith(base, "center", "horizontal");
    const lX = new Shape("l_x", "LX", 40, 30).at(0, 250).alignWith(base, "left");
    const rX = new Shape("r_x", "RX", 40, 30).at(0, 300).alignWith(base, { align: "right" });
    const tY = new Shape("t_y", "TY", 40, 30).at(300, 0).alignWith(base, "top");
    const bY = new Shape("b_y", "BY", 40, 30).at(300, 0).alignWith(base, "bottom");
    solver.add(base, cX, lX, rX, tY, bY);
    solver.solve();
    expect([cX.bounds.x, lX.bounds.x, rX.bounds.x, tY.bounds.y, bY.bounds.y]).toEqual([130, 100, 160, 100, 150]);
  });
});
