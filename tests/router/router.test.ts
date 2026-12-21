import { describe, expect, it } from "vitest";
import { Edge, EdgeStyle, Port, Routing } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { CubicBezier, PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import { Group } from "../../src/groups.js";
import {
  CurveRouter,
  EdgeRouter,
  OrthogonalRouter,
  PORT_NORMALS,
  RoutingScene,
  routeAll,
  segmentIntersectsRect,
} from "../../src/router.js";

const shape = (id: string, w: number, h: number, x: number, y: number): Shape => new Shape(id, id, w, h).at(x, y);
const P = (x: number, y: number): Point => new Point(x, y);
const pts = (p: RoutedPath): number[][] => p.points.map((q) => [q.x, q.y]);

describe("segmentIntersectsRect", () => {
  const r = new Rect(100, 100, 100, 100);
  it("crosses the interior", () => {
    expect(segmentIntersectsRect(P(50, 150), P(250, 150), r)).toBe(true);
    expect(segmentIntersectsRect(P(250, 150), P(50, 150), r)).toBe(true);
    expect(segmentIntersectsRect(P(150, 50), P(150, 250), r)).toBe(true);
    expect(segmentIntersectsRect(P(150, 250), P(150, 50), r)).toBe(true);
  });
  it("misses outside and boundary-only", () => {
    expect(segmentIntersectsRect(P(50, 50), P(250, 50), r)).toBe(false);
    expect(segmentIntersectsRect(P(50, 50), P(50, 250), r)).toBe(false);
    expect(segmentIntersectsRect(P(50, 100), P(250, 100), r)).toBe(false);
    expect(segmentIntersectsRect(P(100, 50), P(100, 250), r)).toBe(false);
  });
  it("handles diagonal segments (slab method)", () => {
    expect(segmentIntersectsRect(P(50, 50), P(250, 250), r)).toBe(true);
    expect(segmentIntersectsRect(P(0, 0), P(90, 90), r)).toBe(false);
  });
});

describe("OrthogonalRouter", () => {
  const router = new OrthogonalRouter();

  it("resolves ports", () => {
    const a = shape("s1", 100, 50, 0, 0);
    expect(router.resolvePorts(new Edge(a, shape("s2", 100, 50, 300, 0)))).toEqual([Port.EAST, Port.WEST]);
    expect(router.resolvePorts(new Edge(shape("s3", 100, 50, 200, 0), shape("s4", 100, 50, 0, 0)))).toEqual([
      Port.WEST,
      Port.EAST,
    ]);
    expect(router.resolvePorts(new Edge(a, shape("s5", 100, 50, 0, 200)))).toEqual([Port.SOUTH, Port.NORTH]);
    expect(router.resolvePorts(new Edge(a, shape("s6", 100, 50, 300, 100)))).toEqual([Port.EAST, Port.WEST]);
    expect(router.resolvePorts(new Edge(a, shape("s7", 100, 50, 100, 300)))).toEqual([Port.SOUTH, Port.NORTH]);
    expect(router.resolvePorts(new Edge(a, shape("s8", 100, 50, 200, 200)))).toEqual([Port.EAST, Port.WEST]);
  });

  it("honours explicit ports", () => {
    const s1 = shape("s1", 100, 50, 0, 0);
    const s2 = shape("s2", 100, 50, 300, 0);
    expect(router.resolvePorts(new Edge(s1, s2, { sourcePort: Port.NORTH, targetPort: Port.SOUTH }))).toEqual([
      Port.NORTH,
      Port.SOUTH,
    ]);
    expect(router.resolvePorts(new Edge(s1, s2, { sourcePort: Port.NORTH }))).toEqual([Port.NORTH, Port.WEST]);
    expect(router.resolvePorts(new Edge(s1, s2, { targetPort: Port.SOUTH }))).toEqual([Port.EAST, Port.SOUTH]);
  });

  it("builds Manhattan waypoints", () => {
    const s1 = shape("s1", 100, 50, 0, 0);
    expect(pts(router.route(new Edge(s1, shape("s2", 100, 50, 200, 100))))).toEqual([
      [100, 25],
      [150, 25],
      [150, 125],
      [200, 125],
    ]);
    expect(pts(router.route(new Edge(s1, shape("s3", 100, 50, 100, 200))))).toEqual([
      [50, 50],
      [50, 125],
      [150, 125],
      [150, 200],
    ]);
    const s2 = shape("s2", 100, 50, 200, 100);
    expect(pts(router.route(new Edge(s1, s2, { sourcePort: Port.EAST, targetPort: Port.NORTH })))).toEqual([
      [100, 25],
      [250, 25],
      [250, 100],
    ]);
    expect(pts(router.route(new Edge(s1, s2, { sourcePort: Port.SOUTH, targetPort: Port.WEST })))).toEqual([
      [50, 50],
      [50, 125],
      [200, 125],
    ]);
  });

  it("routes DIRECT as a straight line and collapses aligned shapes", () => {
    const s1 = shape("s1", 100, 50, 0, 0);
    const direct = router.route(new Edge(s1, shape("s2", 100, 50, 200, 100), { routing: Routing.DIRECT }));
    expect(pts(direct)).toEqual([
      [100, 25],
      [200, 125],
    ]);
    expect(pts(router.route(new Edge(s1, shape("s3", 100, 50, 300, 0))))).toEqual([
      [100, 25],
      [300, 25],
    ]);
    expect(pts(router.route(new Edge(s1, shape("s4", 100, 50, 0, 300))))).toEqual([
      [50, 50],
      [50, 300],
    ]);
  });

  it("works with groups", () => {
    const g1 = new Group("g1", "Plant Group", { padding: 20.0 }).at(0, 0);
    g1.bounds = new Rect(0, -15, 140, 125);
    const s2 = shape("s2", 100, 50, 400, 0);
    const edge = new Edge(g1, s2, { label: "OPC UA" });
    expect(router.resolvePorts(edge)).toEqual([Port.EAST, Port.WEST]);
    expect(router.route(edge).points.length).toBe(4);
  });

  it("detours around obstacles with right-angle segments", () => {
    const s1 = shape("s1", 100, 50, 0, 100);
    const s2 = shape("s2", 100, 50, 400, 100);
    const obs = shape("obs", 100, 100, 200, 75);
    const edge = new Edge(s1, s2, { sourcePort: Port.EAST, targetPort: Port.WEST });
    expect(router.route(edge).points.length).toBe(2);
    const detour = router.route(edge, null, null, [obs], 15.0);
    expect(detour.points.length).toBeGreaterThan(2);
    expect(detour.points[0]!.equals(P(100, 125))).toBe(true);
    expect(detour.points[detour.points.length - 1]!.equals(P(400, 125))).toBe(true);
    for (let i = 0; i < detour.points.length - 1; i++) {
      const a = detour.points[i]!;
      const b = detour.points[i + 1]!;
      expect(segmentIntersectsRect(a, b, obs.bounds)).toBe(false);
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
  });

  it("is unchanged by null or empty obstacles", () => {
    const edge = new Edge(shape("s1", 100, 50, 0, 0), shape("s2", 100, 50, 200, 100));
    const base = router.route(edge);
    expect(router.route(edge, null, null, null).equals(base)).toBe(true);
    expect(router.route(edge, null, null, []).equals(base)).toBe(true);
  });
});

describe("CurveRouter", () => {
  const router = new CurveRouter();

  it("aligns handles with the port normals for all 16 port pairs", () => {
    const ports: Port[] = [Port.EAST, Port.WEST, Port.NORTH, Port.SOUTH];
    for (const sp of ports) {
      for (const tp of ports) {
        const s1 = shape("s1", 100, 60, 50, 50);
        const s2 = shape("s2", 100, 60, 400, 350);
        const p = router.route(new Edge(s1, s2, { sourcePort: sp, targetPort: tp, routing: Routing.CURVE }));
        expect(p.points.length).toBe(4);
        const [p0, c1, c2, p3] = p.points as [Point, Point, Point, Point];
        const nS = PORT_NORMALS[sp];
        const nT = PORT_NORMALS[tp];
        const exit = c1.sub(p0);
        expect(Math.abs(exit.x * nS.y - exit.y * nS.x)).toBeLessThan(1e-6);
        expect(exit.x * nS.x + exit.y * nS.y).toBeGreaterThan(0);
        const entry = p3.sub(c2);
        expect(Math.abs(entry.x * nT.y - entry.y * nT.x)).toBeLessThan(1e-6);
        expect(entry.x * nT.x + entry.y * nT.y).toBeLessThan(0);
        expect(p0.distanceTo(c1)).toBeGreaterThanOrEqual(20);
        expect(p3.distanceTo(c2)).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("scales handles (D-01 to D-07, D-15)", () => {
    const o = { routing: Routing.CURVE };
    const s1 = shape("s1", 100, 50, 0, 0);
    const [p0, c1, c2, p3] = router.route(
      new Edge(s1, shape("s2", 100, 50, 300, 0), { sourcePort: Port.EAST, targetPort: Port.WEST, ...o }),
    ).points as [Point, Point, Point, Point];
    expect([p0, c1, c2, p3].map((p) => [p.x, p.y])).toEqual([
      [100, 25],
      [200, 25],
      [200, 25],
      [300, 25],
    ]);
    const lat = router.route(
      new Edge(s1, shape("s4", 100, 50, 110, 200), { sourcePort: Port.EAST, targetPort: Port.WEST, ...o }),
    ).points as [Point, Point, Point, Point];
    expect(lat[0].distanceTo(lat[1])).toBeCloseTo(50, 9);
    const back = router.route(
      new Edge(shape("s7", 100, 50, 200, 0), shape("s8", 100, 50, 0, 0), {
        sourcePort: Port.EAST,
        targetPort: Port.WEST,
        ...o,
      }),
    ).points as [Point, Point, Point, Point];
    expect(back[1].equals(P(330, 25))).toBe(true);
    expect(back[2].equals(P(-30, 25))).toBe(true);
  });

  it("resolves reverse-flow ports", () => {
    const f = (a: Shape, b: Shape, obstacles?: unknown[]): [Port, Port] =>
      router.resolvePorts(new Edge(a, b), obstacles);
    expect(f(shape("a", 100, 50, 0, 100), shape("b", 100, 50, 300, 100))).toEqual([Port.EAST, Port.WEST]);
    const r1 = shape("r1", 100, 50, 400, 100);
    const r2 = shape("r2", 100, 50, 100, 100);
    expect(f(r1, r2)).toEqual([Port.NORTH, Port.NORTH]);
    expect(f(shape("t1", 100, 50, 400, 20), shape("t2", 100, 50, 100, 20))).toEqual([Port.SOUTH, Port.SOUTH]);
    expect(f(r1, r2, [new Rect(200, 80, 100, 15)])).toEqual([Port.SOUTH, Port.SOUTH]);
    const v1 = shape("vr1", 100, 50, 100, 300);
    const v2 = shape("vr2", 100, 50, 100, 100);
    expect(f(v1, v2)).toEqual([Port.EAST, Port.EAST]);
    expect(f(v1, v2, [new Rect(205, 150, 40, 100)])).toEqual([Port.WEST, Port.WEST]);
  });

  it("escapes explicit reverse flow through a corridor of 10 points", () => {
    const s1 = shape("s1", 100, 50, 400, 100);
    const s2 = shape("s2", 100, 50, 100, 100);
    const edge = new Edge(s1, s2, { sourcePort: Port.EAST, targetPort: Port.WEST, routing: Routing.CURVE });
    const p = router.route(edge, null, null, [s1, s2]).points;
    expect(p.length).toBe(10);
    expect(p[0]!.equals(P(500, 125))).toBe(true);
    expect(p[9]!.equals(P(100, 125))).toBe(true);
    expect(p[3]!.y).toBeLessThanOrEqual(70);
    const roof = new Rect(200, 40, 100, 30);
    expect(router.route(edge, null, null, [s1, s2, roof]).points[3]!.y).toBeLessThanOrEqual(roof.top - 30);
    const same = shape("same", 100, 50, 100, 100);
    const loop = new Edge(same, same, { sourcePort: Port.EAST, targetPort: Port.WEST, routing: Routing.CURVE });
    for (const q of router.route(loop, null, null, [same]).points) expect(Number.isFinite(q.x + q.y)).toBe(true);
  });

  it("deflects around obstacles (compact: 7 points, wide: 10 points)", () => {
    const s1 = shape("s1", 100, 50, 100, 100);
    const s2 = shape("s2", 100, 50, 500, 100);
    const edge = new Edge(s1, s2, { routing: Routing.CURVE });
    const compact = router.route(edge, null, null, [s1, s2, shape("o", 20, 50, 300, 100)]).points;
    expect(compact.length).toBe(7);
    expect(compact[3]!.x).toBe(310);
    expect(edge.resolvedPath).toBeNull();
    const wide = router.route(edge, null, null, [s1, s2, shape("o", 100, 50, 250, 100)]).points;
    expect(wide.length).toBe(10);
    expect(wide[3]!.y).toBe(wide[6]!.y);
    // secondary obstacle: the roof pushes the route below.
    const mid = shape("m", 100, 50, 250, 100);
    const below = router.route(edge, null, null, [s1, s2, mid, new Rect(250, 40, 100, 45)]).points;
    expect(below[3]!.y).toBeGreaterThanOrEqual(165);
    const exp = router.route(edge, null, null, [s1, s2, mid, new Rect(250, 40, 100, 45), new Rect(250, 155, 100, 40)]).points;
    expect(exp[3]!.y <= 25 || exp[3]!.y >= 210).toBe(true);
  });

  it("detects collisions and filters obstacles", () => {
    const curve = new CubicBezier(P(0, 0), P(50, 0), P(100, 0), P(150, 0));
    const hit = new Rect(60, -5, 30, 10);
    const far = new Rect(60, 40, 30, 10);
    expect(router.detectCollisions(curve, [hit, far], 15)).toEqual([hit]);
    expect(router.detectCollisions(curve, [hit, far], 45)).toEqual([hit, far]);
    const a = shape("a", 50, 50, 0, 0);
    const b = shape("b", 50, 50, 200, 0);
    const edge = new Edge(a, b);
    const inner = new Rect(-10, -10, 100, 100);
    const norm = router.normalizeObstacles(edge, [a, b, inner, hit, new Rect(300, 300, 10, 10), shape("c", 10, 10, 100, 100)], P(50, 25), P(200, 25));
    expect(norm.length).toBe(3);
    expect(router.normalizeObstacles(edge, null, P(0, 0), P(1, 1))).toEqual([]);
  });
});

describe("RoutingScene", () => {
  it("excludes endpoints and ancestors", () => {
    const g = new Group("g1", "Group");
    const s1 = new Shape("s1", "S1");
    const s2 = new Shape("s2", "S2");
    const obs = new Shape("obs", "Obstacle");
    g.add(s1);
    s1.bounds = new Rect(0, 0, 50, 50);
    s2.bounds = new Rect(200, 0, 50, 50);
    obs.bounds = new Rect(100, 0, 50, 50);
    g.bounds = new Rect(-10, -10, 80, 80);
    const scene = RoutingScene.build([g, s1, s2, obs], new Rect(0, 0, 400, 300));
    const blocked = scene.obstaclesFor(new Edge(s1, s2), 5.0);
    expect(blocked.length).toBe(1);
    expect(blocked[0]!.equals(obs.bounds.expand(5.0))).toBe(true);
  });

  it("defaults the canvas, nests ancestors and is frozen", () => {
    const outer = new Group("outer", "Outer");
    const inner = new Group("inner", "Inner");
    const s1 = new Shape("s1", "S1");
    const s2 = new Shape("s2", "S2");
    const target = new Group("target", "T");
    const obs = new Shape("obs", "Obs");
    outer.add(inner);
    inner.add(s1);
    target.add(s2);
    const scene = RoutingScene.build([outer, inner, s1, target, s2, obs]);
    expect(scene.canvas.equals(new Rect(0, 0, 1200, 800))).toBe(true);
    expect([...scene.ancestors.get(s1)!].sort((a, b) => a.id.localeCompare(b.id))).toEqual([inner, outer].sort((a, b) => a.id.localeCompare(b.id)));
    expect(scene.ancestors.get(s2)!.size).toBe(1);
    const blocked = scene.obstaclesFor(new Edge(s1, s2), 0.0);
    expect(blocked).toEqual([obs.bounds]);
    expect(() => {
      (scene as { canvas: Rect }).canvas = new Rect(0, 0, 10, 10);
    }).toThrow();
  });
});

describe("EdgeRouter", () => {
  it("is pure and repeatable, with a clamped fillet", () => {
    const s1 = new Shape("s1", "1");
    const s2 = new Shape("s2", "2");
    s1.bounds = new Rect(0, 0, 50, 50);
    s2.bounds = new Rect(200, 100, 50, 50);
    const e = new Edge(s1, s2, { cornerRadius: 15.0 });
    const scene = RoutingScene.build([s1, s2]);
    const st = new EdgeStyle(Routing.ORTHOGONAL, 15.0, 15.0);
    const er = new EdgeRouter();
    const p1 = er.route(e, scene, st);
    expect(e.resolvedPath).toBeNull();
    expect(p1.equals(er.route(e, scene, st))).toBe(true);
  });

  it("clamps the fillet against an inside-corner obstacle at route time", () => {
    const s1 = new Shape("s1", "S1");
    const s2 = new Shape("s2", "S2");
    const obs = new Shape("obs", "Obs");
    s1.bounds = new Rect(0, 75, 50, 50);
    s2.bounds = new Rect(75, 175, 50, 50);
    obs.bounds = new Rect(0, 105, 95, 50);
    const e = new Edge(s1, s2, { sourcePort: Port.EAST, targetPort: Port.NORTH });
    const st = new EdgeStyle(Routing.ORTHOGONAL, 20.0, 15.0);
    const er = new EdgeRouter();
    expect(er.route(e, RoutingScene.build([s1, s2]), st).cornerRadius).toBe(20.0);
    const clamped = er.route(e, RoutingScene.build([s1, s2, obs]), st).cornerRadius;
    expect(clamped).toBeLessThanOrEqual(4.0);
    expect(clamped).toBeGreaterThanOrEqual(2.0);
  });

  it("dispatches DIRECT, ORTHOGONAL and CURVE", () => {
    const s1 = new Shape("s1", "1");
    const s2 = new Shape("s2", "2");
    s1.bounds = new Rect(0, 0, 100, 50);
    s2.bounds = new Rect(300, 100, 100, 50);
    const er = new EdgeRouter();
    const e = new Edge(s1, s2);
    const direct = er.route(e, null, new EdgeStyle(Routing.DIRECT, 0.0, 15.0));
    expect([direct.kind, direct.points.length]).toEqual([PathKind.POLYLINE, 2]);
    const ortho = er.route(e, null, new EdgeStyle(Routing.ORTHOGONAL, 10.0, 15.0));
    expect(ortho.kind).toBe(PathKind.POLYLINE);
    expect(ortho.points.length).toBeGreaterThanOrEqual(3);
    expect(ortho.cornerRadius).toBe(10.0);
    const curve = er.route(e, null, new EdgeStyle(Routing.CURVE, 0.0, 15.0));
    expect([curve.kind, curve.points.length]).toEqual([PathKind.BEZIER_CHAIN, 4]);
  });

  it("routes a curve edge to the same path through CurveRouter, EdgeRouter and by string", () => {
    const s1 = shape("s1", 100, 50, 0, 0);
    const s2 = shape("s2", 100, 50, 300, 0);
    for (const routing of [Routing.CURVE, "curve"]) {
      const e = new Edge(s1, s2, { routing });
      const curve = new CurveRouter().route(e);
      expect(curve.points.length).toBe(4);
      expect(new OrthogonalRouter().route(e).kind).toBe(PathKind.POLYLINE);
      expect(new EdgeRouter().route(e).equals(curve)).toBe(true);
    }
  });
});

describe("routeAll", () => {
  it("routes every edge, keeping manual waypoints", () => {
    const [s1, s2, s3] = ["1", "2", "3"].map((id, i) => {
      const s = new Shape(`s${id}`, id);
      s.bounds = new Rect(i * 200, 0, 50, 50);
      return s;
    }) as [Shape, Shape, Shape];
    const e1 = new Edge(s1, s2, { routing: Routing.ORTHOGONAL });
    const e2 = new Edge(s2, s3, { routing: Routing.CURVE });
    const e3 = new Edge(s1, s3, { manualWaypoints: [P(0, 0), P(50, 50), P(100, 100)] });
    const routes = routeAll([e1, e2, e3], [s1, s2, s3]);
    expect(routes.size).toBe(3);
    expect(routes.get(e1)!.kind).toBe(PathKind.POLYLINE);
    expect(routes.get(e2)!.kind).toBe(PathKind.BEZIER_CHAIN);
    expect(routes.get(e3)!.kind).toBe(PathKind.POLYLINE);
    expect(routes.get(e3)!.points.length).toBe(3);
  });
});

describe("route() argument normalisation", () => {
  const mk = () => {
    const a = shape("A", 50, 50, 50, 100);
    const b = shape("B", 50, 50, 250, 100);
    const edge = new Edge(a, b);
    const scene = RoutingScene.build([a, b]);
    const style = new EdgeStyle(Routing.ORTHOGONAL, 0.0, 15.0);
    return { edge, scene, style, blocker: shape("X", 40, 40, 140, 90) };
  };
  for (const [name, router] of [
    ["EdgeRouter", new EdgeRouter()],
    ["CurveRouter", new CurveRouter()],
    ["OrthogonalRouter", new OrthogonalRouter()],
  ] as const) {
    describe(name, () => {
      it("accepts scene and style in either order", () => {
        const { edge, scene, style } = mk();
        expect(router.route(edge, scene, style).equals(router.route(edge, style, scene))).toBe(true);
      });
      it("accepts a positional numeric clearance", () => {
        const { edge, scene } = mk();
        expect(router.route(edge, scene, 12.0).equals(router.route(edge, scene, null, null, 12.0))).toBe(true);
      });
      it("accepts obstacles in place of the scene, before or after the style", () => {
        const { edge, style, blocker } = mk();
        expect(router.route(edge, [blocker]).equals(router.route(edge, null, null, [blocker]))).toBe(true);
        expect(router.route(edge, style, [blocker]).equals(router.route(edge, style, null, [blocker]))).toBe(true);
      });
      it("rejects a bool clearance and duplicated roles", () => {
        const { edge, scene, style } = mk();
        expect(() => router.route(edge, scene, true)).toThrow(/not bool/);
        expect(() => router.route(edge, [], null, [])).toThrow(/obstacles both/);
        expect(() => router.route(edge, scene, 5.0, null, 6.0)).toThrow(/clearance both/);
        expect(() => router.route(edge, scene, scene)).toThrow(/more than one RoutingScene/);
        expect(() => router.route(edge, style, style)).toThrow(/more than one EdgeStyle/);
      });
    });
  }
});
