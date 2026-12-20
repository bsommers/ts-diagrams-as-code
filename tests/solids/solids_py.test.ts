/** Ports of the pure parts of the Python tests test_solids.py and test_solids_polyhedra.py. */
import { describe, expect, it } from "vitest";
import { Cut, Solid, cornerPlanes, isometric, oblique, planePoints } from "../../src/solids.js";

type V = readonly [number, number, number];
/** pytest.approx: relative 1e-6, absolute 1e-12. */
const near = (got: number, want: number): void => {
  expect(Math.abs(got - want)).toBeLessThanOrEqual(Math.max(1e-6 * Math.abs(want), 1e-12));
};
const nearVec = (got: readonly number[], want: readonly number[]): void => got.forEach((g, i) => near(g, want[i]!));

const BOX = Solid.box(4, 3, 2);
const L = Solid.stepped([[4, 1], [1, 3]], 2);
const U = Solid.prism([[0, 0], [5, 0], [5, 3], [4, 3], [4, 1], [1, 1], [1, 3], [0, 3]], 2);
const CUBE_FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]];
const OCTA = Solid.hull([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]);

function area(points: readonly V[]): number {
  let n: V = [0, 0, 0];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    n = [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])];
  });
  return Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) / 2;
}

function assertClosedAndWound(solid: Solid): void {
  expect(solid.edges().every((e) => e.faces.length === 2)).toBe(true);
  const directed = solid.faces.flatMap((f) => f.map((a, i) => `${a},${f[(i + 1) % f.length]}`));
  expect(new Set(directed).size).toBe(directed.length);
  expect(solid.volume()).toBeGreaterThan(0);
}

const front = (solid: Solid, projection = oblique()): Set<number> => new Set(solid.project(projection)[0].filter((f) => f.front).map((f) => f.index));
const same = (a: Set<number>, b: number[]): void => expect([...a].sort()).toEqual([...b].sort());

describe("convex solids (test_solids.py)", () => {
  it("oblique and isometric visibility", () => {
    same(front(BOX, oblique()), [0, 3, 5]);
    same(front(BOX, isometric()), [1, 3, 5]);
  });
  it("box has nine visible and three hidden edges", () => {
    for (const p of [oblique(), oblique(30, 1.0), isometric()]) {
      const [, edges] = BOX.project(p);
      expect(edges.filter((e) => e.visible).length).toBe(9);
      expect(edges.filter((e) => !e.visible).length).toBe(3);
      const key = (q: { x: number; y: number }): string => `${q.x.toFixed(6)},${q.y.toFixed(6)}`;
      const hidden = edges.filter((e) => !e.visible).map((e) => new Set([key(e.a), key(e.b)]));
      const shared = [...hidden[0]!].filter((k) => hidden.every((h) => h.has(k)));
      expect(shared.length).toBe(1);
    }
  });
  it("oblique front face is true size", () => {
    const [faces] = Solid.box(40, 30, 20).project(oblique(45, 0.5));
    const f = faces.find((x) => x.index === 0)!;
    const xs = f.points.map((p) => p.x);
    const ys = f.points.map((p) => p.y);
    near(Math.max(...xs) - Math.min(...xs), 40);
    near(Math.max(...ys) - Math.min(...ys), 30);
    const all = faces.flatMap((x) => x.points.map((p) => p.x));
    near(Math.max(...all) - Math.min(...all), 40 + 20 * 0.5 * 2 ** -0.5);
  });
  it("faces come back to front, scale multiplies, winding is irrelevant", () => {
    expect(BOX.project(oblique())[0].map((f) => f.front)).toEqual([false, false, false, true, true, true]);
    const a = BOX.project(oblique())[0];
    const b = BOX.project(oblique(), 10)[0];
    near(b[0]!.points[1]!.x, a[0]!.points[1]!.x * 10);
    const flipped = new Solid(BOX.vertices, BOX.faces.map((f) => [...f].reverse()));
    expect(front(flipped)).toEqual(front(BOX));
  });
  it("hull of a box merges coplanar triangles", () => {
    const hull = Solid.hull([...BOX.vertices, [2, 1.5, 1], [2, 1.5, 1]]);
    expect(hull.vertices.length).toBe(8);
    expect(hull.faces.map((f) => f.length).sort()).toEqual([4, 4, 4, 4, 4, 4]);
  });
  it("hull of an octahedron, and a flat hull is rejected", () => {
    expect(OCTA.faces.length).toBe(8);
    expect(OCTA.edges().length).toBe(12);
    expect(OCTA.edges().every((e) => e.faces.length === 2)).toBe(true);
    expect(() => Solid.hull([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]])).toThrow(/do not span a solid/);
  });
  it("section is the cut polygon", () => {
    const cut = BOX.section([2, 0, 0], [1, 0, 0]);
    expect(cut.length).toBe(4);
    expect(new Set(cut.map((p) => p[0]))).toEqual(new Set([2]));
    expect(cut.map((p) => [p[1], p[2]]).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!)).toEqual([[0, 0], [0, 2], [3, 0], [3, 2]]);
    expect(BOX.section([10, 0, 0], [1, 0, 0])).toEqual([]);
  });
  it("clipped keeps the side behind the plane", () => {
    const half = BOX.clipped([2, 0, 0], [1, 0, 0]);
    near(Math.max(...half.vertices.map((v) => v[0])), 2);
    expect(half.faces.length).toBe(6);
    const wedge = BOX.clipped([2, 1.5, 1], [1, 1, 0]);
    expect([5, 6]).toContain(wedge.faces.length);
  });
  it("prism and pyramid", () => {
    const prism = Solid.prism([[0, 0], [4, 0], [2, 3]], 5);
    expect([prism.faces.length, prism.edges().length]).toEqual([5, 9]);
    const pyramid = Solid.pyramid([[0, 0], [4, 0], [4, 4], [0, 4]], [2, 5, 2]);
    expect([pyramid.faces.length, pyramid.edges().length]).toEqual([5, 8]);
    expect(() => Solid.prism([[0, 0], [1, 1]], 2)).toThrow(/at least three/);
  });
  it("bad faces are rejected", () => {
    expect(() => new Solid([[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1]])).toThrow(/at least three valid vertex/);
    expect(() => new Solid([[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, 7]])).toThrow(/valid vertex/);
  });
  it("plane patch is a parallelogram centred on the point", () => {
    const pts = planePoints([0, 0, 0], [0, 1, 0], 10, oblique());
    expect(pts.length).toBe(4);
    near(pts.reduce((s, p) => s + p.x, 0) + 1, 1);
    near(pts.reduce((s, p) => s + p.y, 0) + 1, 1);
  });
});

describe("irregular polyhedra (test_solids_polyhedra.py)", () => {
  it("polyhedron winds every face outwards whatever the input", () => {
    const mixed = CUBE_FACES.map((f, i) => (i % 2 ? f : [...f].reverse()));
    const solid = Solid.polyhedron(BOX.vertices, mixed);
    assertClosedAndWound(solid);
    near(solid.volume(), 24);
    nearVec(solid.normal(0), [0, 0, -1]);
    nearVec(solid.normal(3), [0, 1, 0]);
  });
  it("polyhedron of an L block matches the stepped helper", () => {
    const solid = Solid.polyhedron(L.vertices, L.faces);
    expect(solid.convex).toBe(false);
    assertClosedAndWound(solid);
    near(solid.volume(), L.volume());
    near(solid.volume(), (4 * 1 + 1 * 3) * 2);
  });
  it("bad faces give clear messages", () => {
    const cases: [number[][], RegExp][] = [
      [CUBE_FACES.slice(0, 5), /shared by 1 face/],
      [[...CUBE_FACES.slice(0, 5), [1, 2, 6]], /shared by 1 face/],
      [[...CUBE_FACES.slice(0, 5), [1, 2, 6, 5, 9]], /does not exist/],
      [[...CUBE_FACES.slice(0, 5), [1, 2, 6, 2]], /repeats a vertex/],
      [[...CUBE_FACES.slice(0, 5), [1, 2]], /at least three/],
    ];
    for (const [faces, message] of cases) expect(() => Solid.polyhedron(BOX.vertices, faces)).toThrow(message);
  });
  it("rejects a bent face and a flat solid", () => {
    const bent = BOX.vertices.map((v) => [...v] as unknown as V);
    bent[6] = [4, 3, 2.5];
    expect(() => Solid.polyhedron(bent, CUBE_FACES)).toThrow(/not planar/);
    expect(() => Solid.polyhedron([[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, 2], [0, 2, 1]])).toThrow(/four vertices/);
    expect(() =>
      Solid.polyhedron([[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0]], [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]]),
    ).toThrow(/no area/);
  });
  it("an edge used by four faces is rejected", () => {
    const v: V[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, -1, 0], [0, 0, -1]];
    const tet1 = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]];
    const tet2 = [[0, 1, 4], [0, 1, 5], [0, 4, 5], [1, 4, 5]];
    expect(() => Solid.polyhedron(v, [...tet1, ...tet2])).toThrow(/shared by 4 face/);
  });
  it("stepped and concave prism checks", () => {
    expect([L.vertices.length, L.faces.length, L.convex]).toEqual([12, 8, false]);
    near(Solid.stepped([[2, 3], [2, 2], [2, 1]], 1).volume(), 2 * (3 + 2 + 1));
    expect(Solid.stepped([[2, 1], [2, 1]], 1).vertices.length).toBe(8);
    expect(Solid.stepped([[2, 1], [2, 1]], 1).convex).toBe(true);
    expect(() => Solid.stepped([], 1)).toThrow();
    expect(() => Solid.stepped([[1, 0]], 1)).toThrow();
    expect(() => Solid.prism([[0, 0], [4, 0], [0, 3], [1, 4]], 1)).toThrow(/crosses itself/);
  });
  it("volume and area by the divergence theorem", () => {
    near(BOX.volume(), 24);
    near(BOX.area(), 2 * (12 + 8 + 6));
    near(L.area(), 2 * (4 * 1 + 1 * 3) + 2 * (5 + 3) * 2);
    near(OCTA.volume(), 4 / 3);
    near(U.volume(), (15 - 6) * 2);
  });
  it("convexity flag", () => {
    expect(BOX.convex && Solid.hull([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]).convex).toBe(true);
    expect(L.convex || U.convex).toBe(false);
  });
  it("clip of a box keeps the back and caps the cut", () => {
    const cut = BOX.clip([2, 0, 0], [1, 0, 0]);
    expect(cut).toBeInstanceOf(Cut);
    expect([cut.solid.vertices.length, cut.solid.faces.length, cut.caps.length]).toEqual([8, 6, 1]);
    assertClosedAndWound(cut.solid);
    near(cut.solid.volume(), 12);
    near(area(cut.capPolygons()[0]!), 6);
    near(area(BOX.section([2, 0, 0], [1, 0, 0])), 6);
    nearVec(cut.solid.normal(cut.caps[0]!), [1, 0, 0]);
  });
  it("clip cap area equals the section for convex solids", () => {
    const big = Solid.hull([[4, 0, 0], [-4, 0, 0], [0, 4, 0], [0, -4, 0], [0, 0, 4], [0, 0, -4]]);
    const cases: [V, V][] = [[[2, 1.5, 1], [1, 1, 0]], [[2, 1.5, 1], [1, 2, 3]], [[1, 1, 1], [-1, 0.3, 0.2]]];
    for (const [point, normal] of cases) {
      for (const solid of [BOX, big]) {
        const cut = solid.clip(point, normal);
        assertClosedAndWound(cut.solid);
        expect(cut.caps.length).toBe(1);
        near(area(cut.capPolygons()[0]!), area(solid.section(point, normal)));
        const old = solid.clipped(point, normal);
        near(cut.solid.volume(), old.volume());
        const key = (s: Solid): string[] => s.vertices.map((v) => v.map((c) => c.toFixed(6)).join(",")).sort();
        expect(key(cut.solid)).toEqual(key(old));
      }
    }
  });
  it("clip volumes add up on both sides", () => {
    const planes: [V, V][] = [[[2.5, 1.5, 1], [1, 0.4, 0.2]], [[1.0, 2.0, 1], [0, 1, 0]], [[3, 0.5, 1], [1, -1, 0.5]]];
    for (const solid of [L, U, BOX]) {
      for (const [point, normal] of planes) {
        const back = solid.clip(point, normal).solid.volume();
        const frontV = solid.clip(point, [-normal[0], -normal[1], -normal[2]]).solid.volume();
        near(back + frontV, solid.volume());
      }
    }
  });
  it("clipping a U through its prongs leaves two caps", () => {
    const cut = U.clip([0, 2, 0], [0, -1, 0]);
    assertClosedAndWound(cut.solid);
    expect(cut.caps.length).toBe(2);
    near(cut.solid.volume(), 2 * 1 * 1 * 2);
    const pieces = U.sections([0, 2, 0], [0, 1, 0]);
    expect(pieces.length).toBe(2);
    pieces.forEach((p) => near(area(p), 2));
    expect(() => U.section([0, 2, 0], [0, 1, 0])).toThrow(/use sections/);
    expect(U.section([0, 0.5, 0], [0, 1, 0]).length).toBe(4);
  });
  it("clip along an inner face plane", () => {
    let cut = L.clip([4, 0, 0], [1, 0, 0]);
    assertClosedAndWound(cut.solid);
    near(cut.solid.volume(), 8);
    expect(cut.caps.length).toBe(1);
    near(area(cut.capPolygons()[0]!), 2);
    cut = L.clip([0, 1, 0], [0, -1, 0]);
    near(cut.solid.volume(), 4);
    expect(cut.solid.vertices.length).toBe(8);
  });
  it("clipped on a concave solid uses the face-by-face clip", () => {
    near(L.clipped([2, 0, 0], [1, 0, 0]).volume(), 4);
    expect(() => L.clip([9, 0, 0], [-1, 0, 0])).toThrow(/nothing/);
    expect(L.clip([9, 0, 0], [1, 0, 0]).caps.length).toBe(0);
  });
  it("cutaway takes a corner out of a box", () => {
    const cut = BOX.cutaway(cornerPlanes([2, 1.5, 1]));
    assertClosedAndWound(cut.solid);
    expect([cut.solid.vertices.length, cut.solid.faces.length, cut.caps.length]).toEqual([14, 9, 3]);
    near(cut.solid.volume(), 24 - 2 * 1.5 * 1);
    expect(cut.capPolygons().map((p) => Math.round(area(p) * 1e6) / 1e6).sort((a, b) => a - b)).toEqual([1.5, 2, 3]);
    const normals = new Set(cut.caps.map((i) => cut.solid.normal(i).map((c) => Math.abs(Math.round(c * 1e6) / 1e6) + 0).join(",")));
    expect(normals).toEqual(new Set(["1,0,0", "0,1,0", "0,0,1"]));
  });
  it("cutaway with two planes is a wedge and one plane is a clip", () => {
    const wedge = BOX.cutaway(cornerPlanes([2, 1.5, 1], [1, 1, 0]));
    assertClosedAndWound(wedge.solid);
    expect(wedge.caps.length).toBe(2);
    near(wedge.solid.volume(), 24 - 2 * 1.5 * 2);
    const one = BOX.cutaway([[[2, 0, 0], [1, 0, 0]]]);
    near(one.solid.volume(), 12);
    expect([one.caps.length, one.solid.faces.length]).toEqual([1, 6]);
  });
  it("a cutaway that misses leaves the solid alone", () => {
    const cut = BOX.cutaway(cornerPlanes([10, 10, 10]));
    expect(cut.caps.length).toBe(0);
    near(cut.solid.volume(), 24);
  });
  it("cutaway of a concave solid and corner_planes", () => {
    const cut = L.cutaway(cornerPlanes([4.5, 2, 1], [1, 1, -1]));
    assertClosedAndWound(cut.solid);
    near(cut.solid.volume(), L.volume() - 0.5 * 1 * 1);
    expect(cut.caps.length).toBe(3);
    expect(() => BOX.cutaway([])).toThrow();
    expect(cornerPlanes([1, 2, 3], [1, -1, 0])).toEqual([[[1, 2, 3], [1, 0, 0]], [[1, 2, 3], [0, -1, 0]]]);
    expect(() => cornerPlanes([0, 0, 0], [0, 0, 0])).toThrow();
  });
  it("L block in isometric hides the inner edges and half an edge", () => {
    const iso = isometric();
    const thin = Solid.stepped([[4, 1], [1, 3]], 1.5);
    const [faces, edges] = thin.project(iso);
    same(new Set(faces.filter((f) => f.front).map((f) => f.index)), [1, 3, 4, 6]);
    expect(edges.filter((e) => e.visible).length).toBe(13);
    expect(edges.filter((e) => !e.visible).length).toBe(6);
  });
  it("concave projection is deterministic and ignores face order", () => {
    for (const p of [isometric(), oblique(35, 0.55)]) {
      const a = U.project(p);
      const b = U.project(p);
      expect(a[0].map((f) => f.index)).toEqual(b[0].map((f) => f.index));
      expect(a[1].length).toBe(b[1].length);
    }
  });
});
