import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Point } from "../../src/geometry.js";
import { pyRepr } from "../../src/py/format.js";
import { Cut, ProjectedEdge, ProjectedFace, Projection, Solid, cornerPlanes, isometric, oblique, planePoints, sectionPoints } from "../../src/solids.js";
import * as sm from "../../src/solids_mesh.js";
import * as sv from "../../src/solids_view.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/solids.json", import.meta.url), "utf8"));

/** Plain structure of a result, mirroring the corpus encoder's tagged forms (numbers left raw). */
function struct(v: any): any {
  if (v === null || typeof v === "string" || typeof v === "boolean" || typeof v === "number") return v;
  if (v instanceof Point) return { Point: [v.x, v.y] };
  if (v instanceof Solid) return { Solid: [struct([...v.vertices]), struct([...v.faces])] };
  if (v instanceof Cut) return { Cut: [struct(v.solid), struct([...v.caps])] };
  if (v instanceof ProjectedFace) return { PF: [struct([...v.points]), v.front, v.depth, v.index] };
  if (v instanceof ProjectedEdge) return { PE: [struct(v.a), struct(v.b), v.visible] };
  if (Array.isArray(v)) return v.map(struct);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, struct(x)]));
  throw new Error(`cannot encode ${String(v)}`);
}

/** Encode like the corpus: a number is an int where the expected value holds a number, else a float repr. */
function like(v: any, exp: any): any {
  if (typeof v === "number") return typeof exp === "number" ? v : pyRepr(v);
  if (Array.isArray(v)) return v.map((x, i) => like(x, Array.isArray(exp) ? exp[i] : undefined));
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, like(x, exp && typeof exp === "object" ? exp[k] : undefined)]));
  }
  return v;
}

/** Run `fn` and compare with a corpus record `{out}` or `{error, message}`. */
function eq(label: string, fn: () => unknown, expected: any): void {
  let got: any;
  try {
    got = { out: like(struct(fn()), expected.out) };
  } catch (e: any) {
    got = { error: e.name, message: e.message };
  }
  expect(got, label).toEqual(expected);
}

/** Compare an infallible value with a corpus value. */
function eqv(label: string, v: unknown, expected: any): void {
  expect(like(struct(v), expected), label).toEqual(expected);
}

function build(spec: any): Solid {
  const [[kind, args]] = Object.entries(spec) as [string, any][];
  switch (kind) {
    case "box":
      return Solid.box(args[0], args[1], args[2]);
    case "prism":
      return Solid.prism(args[0], args[1]);
    case "pyramid":
      return Solid.pyramid(args[0], args[1]);
    case "stepped":
      return Solid.stepped(args[0], args[1]);
    case "hull":
      return Solid.hull(args[0]);
    case "polyhedron":
      return Solid.polyhedron(args[0], args[1]);
    case "raw":
      return new Solid(args[0], args[1]);
  }
  throw new Error(kind);
}

function proj(spec: any[]): Projection {
  if (spec[0] === "oblique") return oblique(...(spec.slice(1) as [number?, number?]));
  return isometric();
}

describe("solids corpus layout", () => {
  it("has the expected sections", () => {
    for (const k of ["construct", "construct_errors", "ops", "example_cuts", "plane_helpers", "projections", "mesh", "visibility"]) {
      expect(corpus[k]).toBeDefined();
    }
  });
});

describe("construction", () => {
  it("matches every solid", () => {
    for (const c of corpus.construct) {
      const s = build(c.spec);
      eqv(c.name, s, c.solid);
      eqv(c.name, [...s.centroid], c.centroid);
      expect(s.convex, c.name).toBe(c.convex);
      eqv(c.name, s.faces.map((_, i) => [...s.normal(i)]), c.normals);
      expect(s.edges().map((e) => [e.a, e.b, e.faces]), c.name).toEqual(c.edges);
      eq(c.name, () => s.volume(), c.volume);
      eqv(c.name, s.area(), c.area);
      eqv(c.name, s.translated(1.5, -2.0, 0.25), c.translated);
    }
  });
  it("raises the same errors", () => {
    for (const c of corpus.construct_errors) eq(JSON.stringify(c.spec), () => build(c.spec), c.result);
  });
});

describe("operations", () => {
  for (const c of corpus.ops) {
    it(`${c.name}: sections, clips and cutaways`, () => {
      const s = build(c.spec);
      eqv(c.name, s, c.solid);
      for (const sec of c.sections) {
        const [p, n] = sec.plane;
        const l = `${c.name} ${JSON.stringify(sec.plane)}`;
        eq(`${l} section`, () => s.section(p, n), sec.section);
        eq(`${l} sections`, () => s.sections(p, n), sec.sections);
        eq(`${l} clipped`, () => s.clipped(p, n), sec.clipped);
        eq(`${l} clip`, () => s.clip(p, n), sec.clip);
        eq(`${l} caps`, () => s.clip(p, n).capPolygons(), sec.cut_caps);
        eq(`${l} cutaway1`, () => s.cutaway([[p, n]]), sec.cutaway1);
      }
      for (const k of c.corners) {
        const l = `${c.name} ${JSON.stringify([k.point, k.toward])}`;
        eq(`${l} planes`, () => cornerPlanes(k.point, k.toward), k.planes);
        eq(`${l} cutaway`, () => s.cutaway(cornerPlanes(k.point, k.toward)), k.cutaway);
      }
      for (const p of c.projections) {
        eq(`${c.name} ${JSON.stringify(p.projection)} x${p.scale}`, () => s.project(proj(p.projection), p.scale), p.result);
      }
    });
  }
});

describe("example cuts", () => {
  for (const c of corpus.example_cuts) {
    it(c.name, () => {
      const base = build(c.spec);
      const cut: Cut = c.kind === "clip" ? base.clip(c.args[0], c.args[1]) : base.cutaway(cornerPlanes(c.args[0], c.args[1]));
      eqv(c.name, cut, c.cut);
      eqv(c.name, cut.capPolygons(), c.cap_polygons);
      for (const p of c.projections) eq(c.name, () => cut.solid.project(proj(p.projection), p.scale), p.result);
    });
  }
});

describe("plane helpers", () => {
  it("matches section_points and plane_points", () => {
    for (const c of corpus.plane_helpers) {
      const s = build(c.spec);
      const p = proj(c.projection);
      const lbl = `${c.solid} ${JSON.stringify(c.projection)} x${c.scale}`;
      eq(lbl, () => sectionPoints(s, c.point, c.normal, p, c.scale), c.section_points);
      eq(lbl, () => planePoints(c.point, c.normal, 125.0, p, c.scale), c.plane_points);
      eq(lbl, () => planePoints(c.point, c.normal, 95.0, p, c.scale, [0.0, 0.0, 1.0]), c.plane_points_up);
      eq(lbl, () => planePoints([0.0, 15.0, 0.0], [0.0, 1.0, 0.0], 95.0, p, c.scale), c.plane_points_y);
    }
  });
});

describe("projections", () => {
  it("match axes, point and depth", () => {
    for (const c of corpus.projections) {
      const p = proj(c.projection);
      expect(p.name).toBe(c.name);
      eqv("x", [...p.xAxis], c.x);
      eqv("y", [...p.yAxis], c.y);
      eqv("view", [...p.view], c.view);
      eqv("point", p.point([1.0, 2.0, 3.0]), c.point);
      eqv("depth", p.depth([1.0, 2.0, 3.0]), c.depth);
    }
  });
});

describe("mesh", () => {
  const t3 = (x: number[]): sm.Vec3 => [x[0]!, x[1]!, x[2]!];
  const cubeV: sm.Vec3[] = [
    [0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [0, 0, 2], [2, 0, 2], [2, 2, 2], [0, 2, 2],
  ];
  const cubeF = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]];
  const outward = sm.orient(cubeV, cubeF);

  it("check_closed and orient", () => {
    for (const c of corpus.mesh.check_closed) eq("check_closed", () => sm.checkClosed(cubeV, c.faces) ?? null, c.result);
    for (const c of corpus.mesh.orient) eq("orient", () => sm.orient(cubeV, c.faces), c.result);
  });
  it("helpers", () => {
    const h = corpus.mesh.helpers;
    eqv("signed_volume", sm.signedVolume(cubeV, outward), corpus.mesh.signed_volume);
    eqv("signed_volume_empty", sm.signedVolume(cubeV, []), corpus.mesh.signed_volume_empty);
    eqv("extent", sm.extent(cubeV), h.extent);
    eqv("extent_empty", sm.extent([]), h.extent_empty);
    eqv("newell", [...sm.newell(cubeV, outward[0]!)], h.newell);
    h.unit_in.forEach((v: number[], i: number) => eqv("unit", [...sm.unit(t3(v))], h.unit[i]));
    expect([...sm.edgeFaces(outward).values()].map((e) => [e.a, e.b, e.faces])).toEqual(h.edge_faces);
  });
  it("clip_mesh and split_mesh", () => {
    for (const c of corpus.mesh.clip_mesh) {
      eq(JSON.stringify(c), () => sm.clipMesh(cubeV, outward, t3(c.point), t3(c.normal)), c.result);
    }
    for (const c of corpus.mesh.split_mesh) {
      eq(JSON.stringify(c), () => sm.splitMesh(cubeV, outward, t3(c.point), t3(c.normal), "t"), c.result);
    }
  });
  it("cutaway_mesh", () => {
    for (const c of corpus.mesh.cutaway_mesh) {
      const planes = c.planes.map(([p, n]: number[][]) => [t3(p!), t3(n!)] as const);
      eq(JSON.stringify(c.planes), () => sm.cutawayMesh(cubeV, outward, planes), c.result);
    }
  });
});

describe("visibility", () => {
  it("matches stretches, order and front flags", () => {
    const solids = new Map<string, Solid>();
    for (const c of corpus.construct) solids.set(c.name, build(c.spec));
    for (const c of corpus.visibility) {
      const s = solids.get(c.solid)!;
      const p = proj(c.projection);
      const out = (s as any).outward as readonly (readonly number[])[] | null;
      const loops = out && out.length ? out : s.faces;
      const normals = s.faces.map((_, i) => s.normal(i));
      eq(`${c.solid} ${JSON.stringify(c.projection)}`, () => sv.visibility(s.vertices, loops, normals, p.xAxis, p.yAxis, p.view), c.result);
    }
  });
});
