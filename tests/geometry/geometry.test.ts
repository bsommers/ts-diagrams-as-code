import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  Anchor,
  CubicBezier,
  PathKind,
  Point,
  QuadraticBezier,
  Rect,
  RoutedPath,
  Size,
  UnitBasis,
  flatten,
  mm,
  pt,
  segmentEnters,
  toPx,
} from "../../src/geometry.js";
import { ValueError, TypeError_ } from "../../src/errors.js";
import { pyRepr } from "../../src/py/format.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/geometry.json", import.meta.url), "utf8"));

const P = (a: number[]): Point => new Point(a[0]!, a[1]!);
const R = (a: number[]): Rect => new Rect(a[0]!, a[1]!, a[2]!, a[3]!);

/** Mirror of the corpus encoder: floats become repr strings. */
function enc(v: any): any {
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number") return pyRepr(v);
  if (v instanceof Point) return { Point: [pyRepr(v.x), pyRepr(v.y)] };
  if (v instanceof Size) return { Size: [pyRepr(v.width), pyRepr(v.height)] };
  if (v instanceof Rect) return { Rect: [pyRepr(v.x), pyRepr(v.y), pyRepr(v.width), pyRepr(v.height)] };
  if (v instanceof CubicBezier) return { Cubic: [enc(v.p0), enc(v.c1), enc(v.c2), enc(v.p3)] };
  if (v instanceof QuadraticBezier) return { Quad: [enc(v.p0), enc(v.p1), enc(v.p2)] };
  if (v instanceof RoutedPath) return { Path: [v.kind, enc([...v.points]), pyRepr(v.cornerRadius)] };
  if (Array.isArray(v)) return v.map(enc);
  throw new Error(`cannot encode ${String(v)}`);
}

/** Mirror of the corpus `call`: a result or the Python exception name and message. */
function call(fn: () => unknown): any {
  try {
    return { out: enc(fn()) };
  } catch (e: any) {
    return { error: e.name, message: e.message };
  }
}

describe("Point against CPython", () => {
  it("add, sub, mul, rmul, div, distance_to", () => {
    for (const c of corpus.point) {
      const a = P(c.a);
      const b = P(c.b);
      expect(call(() => a.add(b))).toEqual(c.add);
      expect(call(() => a.sub(b))).toEqual(c.sub);
      expect(call(() => a.mul(c.s))).toEqual(c.mul);
      expect(call(() => a.rmul(c.s))).toEqual(c.rmul);
      expect(call(() => a.div(c.s))).toEqual(c.div);
      expect(call(() => a.distanceTo(b))).toEqual(c.distance_to);
    }
  });
});

describe("Rect against CPython", () => {
  it("properties, anchors, union, intersects, expand", () => {
    for (const c of corpus.rect) {
      const r = R(c.r);
      const o = R(c.o);
      expect([r.left, r.right, r.top, r.bottom].map(pyRepr)).toEqual(c.props);
      expect(enc(r.center)).toEqual(c.center);
      expect(enc(r.topLeft)).toEqual(c.top_left);
      expect(enc(r.topRight)).toEqual(c.top_right);
      expect(enc(r.bottomLeft)).toEqual(c.bottom_left);
      expect(enc(r.bottomRight)).toEqual(c.bottom_right);
      for (const a of Object.values(Anchor)) expect(enc(r.getAnchor(a))).toEqual(c.anchors[a]);
      expect(enc(r.union(o))).toEqual(c.union);
      expect(enc(o.union(r))).toEqual(c.union_rev);
      expect(r.intersects(o)).toBe(c.intersects);
      expect(o.intersects(r)).toBe(c.intersects_rev);
      expect(call(() => r.expand(c.padding))).toEqual(c.expand);
    }
  });
  it("expand errors", () => {
    for (const c of corpus.rect_expand_errors) {
      expect(call(() => new Rect(0, 0, 10, 10).expand(c.padding))).toEqual(c.result);
    }
  });
  it("touching and zero-size rectangles", () => {
    for (const c of corpus.rect_touch) {
      expect(R(c.r).intersects(R(c.o))).toBe(c.intersects);
      expect(enc(R(c.r).union(R(c.o)))).toEqual(c.union);
    }
  });
  it("anchor values and errors", () => {
    expect(Anchor).toEqual(corpus.anchor_values);
    expect(PathKind).toEqual(corpus.path_kind_values);
    expect(corpus.anchor_errors.map((c: any) => call(() => new Rect(0, 0, 10, 10).getAnchor((c.message.slice(16)) as any)))).toEqual(
      corpus.anchor_errors,
    );
  });
});

describe("UnitBasis against CPython", () => {
  it("to_absolute", () => {
    for (const c of corpus.unit_basis) {
      const ub = new UnitBasis(new Size(c.size[0], c.size[1]));
      expect(call(() => ub.toAbsolute(c.u, c.v))).toEqual(c.result);
    }
  });
  it("constructor", () => {
    const k = corpus.unit_basis_ctor;
    expect(enc(new UnitBasis(new Size(1, 2)).canvasSize)).toEqual(k.positional);
    expect(enc(new UnitBasis(null, { canvasSize: new Size(3, 4) }).referenceSize)).toEqual(k.keyword);
    expect(enc(new UnitBasis(new Size(1, 2), { canvasSize: new Size(3, 4) }).referenceSize)).toEqual(k.both_prefers_keyword);
    expect(call(() => new UnitBasis())).toEqual(k.none);
  });
});

describe("CubicBezier against CPython", () => {
  it("all methods", () => {
    for (const c of corpus.cubic) {
      const cb = new CubicBezier(P(c.c[0]), P(c.c[1]), P(c.c[2]), P(c.c[3]));
      for (const e of c.point_at) expect(enc(cb.pointAt(e.t))).toEqual(e.out);
      for (const e of c.tangent_at) expect(enc(cb.tangentAt(e.t))).toEqual(e.out);
      for (const e of c.sample) expect(enc(cb.sample(e.n))).toEqual(e.out);
      expect(enc(cb.bbox())).toEqual(c.bbox);
      for (const e of c.arc_length) expect(enc(cb.arcLength(e.n))).toEqual(e.out);
      expect(enc(cb.arcLength())).toEqual(c.arc_length_default);
      for (const e of c.arc_length_midpoint) expect(enc(cb.arcLengthMidpoint(e.n))).toEqual(e.out);
      expect(enc(cb.arcLengthMidpoint())).toEqual(c.arc_length_midpoint_default);
      for (const e of c.subdivide) expect(call(() => cb.subdivide(e.t))).toEqual(e.out);
      for (const e of c.split) expect(call(() => cb.split(e.t))).toEqual(e.out);
      expect(enc(cb.subdivide())).toEqual(c.subdivide_default);
      for (const e of c.intersects_rect) expect(cb.intersectsRect(R(e.rect), e.depth)).toBe(e.out);
      const rects = c.intersects_rect_default;
      expect(rects.length).toBe(6);
    }
  });
});

describe("QuadraticBezier against CPython", () => {
  it("all methods", () => {
    for (const c of corpus.quad) {
      const q = new QuadraticBezier(P(c.q[0]), P(c.q[1]), P(c.q[2]));
      for (const e of c.point_at) expect(enc(q.pointAt(e.t))).toEqual(e.out);
      for (const e of c.tangent_at) expect(enc(q.tangentAt(e.t))).toEqual(e.out);
      for (const e of c.sample) expect(enc(q.sample(e.n))).toEqual(e.out);
      expect(enc(q.bbox())).toEqual(c.bbox);
      for (const e of c.arc_length) expect(enc(q.arcLength(e.n))).toEqual(e.out);
      expect(enc(q.arcLength())).toEqual(c.arc_length_default);
    }
  });
});

describe("RoutedPath against CPython", () => {
  it("all methods", () => {
    for (const c of corpus.routed_path) {
      const path = new RoutedPath(c.kind, c.points.map(P), c.corner_radius);
      expect(path.length).toBe(c.len);
      expect(call(() => path.at(0))).toEqual(c.first);
      expect(call(() => path.at(-1))).toEqual(c.last);
      expect(call(() => path.at(c.len))).toEqual(c.out_of_range);
      expect(enc(path.segments())).toEqual(c.segments);
      expect(call(() => path.bbox())).toEqual(c.bbox);
      expect(enc(path.translate(5.5, -10.25))).toEqual(c.translate);
      expect(call(() => path.labelAnchor())).toEqual(c.label_anchor);
      expect(call(() => path.svgD())).toEqual(c.svg_d);
      for (const [s, want] of Object.entries(c.flatten)) {
        expect(call(() => flatten(path, Number(s)))).toEqual(want);
      }
      expect(call(() => flatten(path))).toEqual(c.flatten_default);
      expect(enc([...path])).toEqual(c.iter);
    }
  });
  it("equality", () => {
    const a = new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(1, 1)]);
    const got: Record<string, boolean> = {
      same: a.equals(new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(1, 1)])),
      "other kind": a.equals(new RoutedPath(PathKind.BEZIER_CHAIN, [new Point(0, 0), new Point(1, 1)])),
      "other radius": a.equals(new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(1, 1)], 3)),
      list: a.equals([new Point(0, 0), new Point(1, 1)]),
      tuple: a.equals([new Point(0, 0), new Point(1, 1)]),
      "short list": a.equals([new Point(0, 0)]),
      string: a.equals("x"),
    };
    for (const e of corpus.routed_path_eq) expect(got[e.name]).toBe(e.result);
  });
});

describe("segment_enters, to_px, mm, pt against CPython", () => {
  it("segment_enters", () => {
    for (const c of corpus.segment_enters) {
      const got = c.inset === null ? segmentEnters(P(c.a), P(c.b), R(c.r)) : segmentEnters(P(c.a), P(c.b), R(c.r), c.inset);
      expect(got).toBe(c.out);
    }
  });
  it("to_px", () => {
    for (const c of corpus.to_px) {
      const v = c.in.t === "none" ? null : c.in.v;
      expect(call(() => toPx(v))).toEqual(c.result);
    }
  });
  it("mm and pt", () => {
    for (const c of corpus.mm_pt) {
      expect(pyRepr(mm(c.v))).toBe(c.mm);
      expect(pyRepr(pt(c.v))).toBe(c.pt);
    }
  });
});

// Direct ports of tests/test_geometry.py.
describe("ported Python geometry tests", () => {
  it("rect anchor points", () => {
    const rect = new Rect(10, 20, 100, 50);
    expect([rect.left, rect.right, rect.top, rect.bottom]).toEqual([10, 110, 20, 70]);
    expect(rect.center.equals(new Point(60, 45))).toBe(true);
    expect(rect.getAnchor(Anchor.TOP_CENTER).equals(new Point(60, 20))).toBe(true);
    expect(rect.getAnchor(Anchor.RIGHT_CENTER).equals(new Point(110, 45))).toBe(true);
    expect(rect.getAnchor(Anchor.BOTTOM_CENTER).equals(new Point(60, 70))).toBe(true);
    expect(rect.bottomRight.equals(new Point(110, 70))).toBe(true);
    expect(() => rect.getAnchor("invalid_anchor" as any)).toThrow(/Unknown anchor/);
    expect(() => rect.getAnchor("invalid_anchor" as any)).toThrow(ValueError);
  });
  it("union and expand", () => {
    const u = new Rect(10, 10, 40, 40).union(new Rect(60, 60, 20, 20));
    expect(u.equals(new Rect(10, 10, 70, 70))).toBe(true);
    expect(u.expand(10).equals(new Rect(0, 0, 90, 90))).toBe(true);
    expect(u.expand([5, 15]).equals(new Rect(-5, 5, 100, 80))).toBe(true);
    expect(u.expand([1, 2, 3, 4]).equals(new Rect(6, 9, 76, 74))).toBe(true);
    expect(() => u.expand([1, 2, 3])).toThrow(/Padding must be 1, 2, or 4 values/);
    expect(() => u.expand("invalid" as any)).toThrow(TypeError_);
    expect(() => u.expand({ top: 10 } as any)).toThrow(/Unsupported padding type: dict/);
  });
  it("unit basis", () => {
    const b = new UnitBasis(new Size(1000, 500));
    expect(b.toAbsolute(0.25, 0.5).equals(new Point(250, 250))).toBe(true);
    expect(b.toAbsolute("10%", "20%").equals(new Point(100, 100))).toBe(true);
    expect(b.toAbsolute(150, 200).equals(new Point(150, 200))).toBe(true);
    expect(b.toAbsolute(1.0, 1.0).equals(new Point(1000, 500))).toBe(true);
    expect(() => new UnitBasis()).toThrow(/A Size reference or canvas_size must be provided/);
  });
  it("immutability", () => {
    const p = new Point(1, 2);
    expect(() => {
      (p as any).x = 3;
    }).toThrow();
    const cb = new CubicBezier(new Point(0, 0), new Point(1, 1), new Point(2, 2), new Point(3, 3));
    expect(() => {
      (cb as any).p0 = new Point(4, 4);
    }).toThrow();
  });
  it("point operators", () => {
    const p1 = new Point(10, 20);
    const p2 = new Point(3, 5);
    expect(p1.add(p2).equals(new Point(13, 25))).toBe(true);
    expect(p1.sub(p2).equals(new Point(7, 15))).toBe(true);
    expect(p1.mul(2.5).equals(new Point(25, 50))).toBe(true);
    expect(p1.div(4).equals(new Point(2.5, 5))).toBe(true);
    expect(() => p1.add(5 as any)).toThrow(TypeError_);
    expect(p1.distanceTo(new Point(10, 20))).toBe(0);
  });
  it("cubic degenerate cases and subdivide", () => {
    const pc = new CubicBezier(new Point(10, 20), new Point(10, 20), new Point(10, 20), new Point(10, 20));
    expect(pc.bbox().equals(new Rect(10, 20, 0, 0))).toBe(true);
    expect(pc.arcLength()).toBe(0);
    expect(pc.arcLengthMidpoint().equals(new Point(10, 20))).toBe(true);
    const cb = new CubicBezier(new Point(0, 10), new Point(20, 50), new Point(80, 90), new Point(100, 20));
    const [l, r] = cb.subdivide(0.5);
    expect(l.p3.equals(r.p0)).toBe(true);
    expect(l.p3.distanceTo(cb.pointAt(0.5))).toBeLessThan(1e-9);
    expect(() => cb.subdivide(-0.01)).toThrow(/Parameter t must be in \[0\.0, 1\.0\]/);
    expect(() => cb.subdivide(1.01)).toThrow(ValueError);
  });
  it("cubic intersects_rect", () => {
    const line = new CubicBezier(new Point(0, 50), new Point(30, 50), new Point(70, 50), new Point(100, 50));
    const rect = new Rect(40, 40, 20, 20);
    for (const d of [0, -5, 1, 100]) expect(line.intersectsRect(rect, d)).toBe(true);
    const graze = new CubicBezier(new Point(30, 70), new Point(35, 45), new Point(45, 35), new Point(70, 30));
    const r2 = new Rect(50, 50, 40, 40);
    expect(graze.bbox().intersects(r2)).toBe(true);
    expect(graze.intersectsRect(r2)).toBe(false);
  });
  it("routed path basics", () => {
    const pts = [new Point(0, 0), new Point(100, 0), new Point(100, 100)];
    expect(new RoutedPath(PathKind.POLYLINE, pts).svgD()).toBe("M 0.0 0.0 L 100.0 0.0 L 100.0 100.0");
    expect(new RoutedPath(PathKind.POLYLINE, pts, 10).svgD()).toContain("Q");
    expect(new RoutedPath(PathKind.POLYLINE, []).svgD()).toBe("");
    expect(new RoutedPath(PathKind.POLYLINE, []).labelAnchor()).toEqual([0, 0]);
    const two = new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(100, 0)]);
    expect(two.labelAnchor()).toEqual([50, 0]);
    const long = new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(10, 0), new Point(10, 100)], 5);
    expect(long.labelAnchor()).toEqual([10, 50]);
    expect(new RoutedPath(PathKind.BEZIER_CHAIN, [new Point(0, 0), new Point(1, 1), new Point(2, 2)]).segments()).toEqual([]);
  });
});
