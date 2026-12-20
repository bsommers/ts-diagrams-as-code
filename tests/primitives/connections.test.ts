import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Edge, EdgeStyle, Port, Routing, linkKey, mayShareALine, portToAnchor } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { PathKind, Point, RoutedPath } from "../../src/geometry.js";
import { pyRepr } from "../../src/py/format.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/connections.json", import.meta.url), "utf8"));

/** Encode like the corpus: a number is an int where the expected value holds a number, else a float repr. */
function like(v: any, exp: any): any {
  if (typeof v === "number") return typeof exp === "number" ? v : pyRepr(v);
  if (v instanceof Point) return { Point: [pyRepr(v.x), pyRepr(v.y)] };
  if (Array.isArray(v)) return v.map((x, i) => like(x, Array.isArray(exp) ? exp[i] : undefined));
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, like(x, exp && typeof exp === "object" ? exp[k] : undefined)]));
  }
  return v;
}

/** Python 3.13 appends a spelling suggestion to unexpected-keyword errors; the port does not. */
const plain = (m: string): string => m.replace(/\. Did you mean '[^']*'\?$/, "");

function expectCall(label: string, fn: () => unknown, expected: any): void {
  let got: any;
  try {
    got = { out: like(fn(), expected.out) };
  } catch (e: any) {
    got = { error: e.name, message: e.message };
  }
  if (expected.message) expected = { ...expected, message: plain(expected.message) };
  expect(got, label).toEqual(expected);
}

const FLOATS: Record<string, number> = { nan: Number.NaN, inf: Infinity, "-inf": -Infinity };
const special = (v: any): any =>
  v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && "f" in v ? FLOATS[v.f] : v;

const shapes: Record<string, () => Shape> = {
  a: () => new Shape("a", "A", 100, 40).at(60, 60),
  b: () => new Shape("b", "B", 100, 40).at(400, 60),
  c: () => new Shape("c", "C", 80, 30).at(200, 200),
};

function end(spec: any, pool: Record<string, Shape>): unknown {
  if ("shape" in spec) return pool[spec.shape];
  if ("anchor" in spec) return pool[spec.anchor[0]]!.anchor(spec.anchor[1], spec.anchor[2]);
  if ("point" in spec) return spec.point;
  if ("pointobj" in spec) return new Point(spec.pointobj[0], spec.pointobj[1]);
  return special(spec.raw);
}

function optsOf(opts: any): any {
  const out: any = {};
  for (const [k, v0] of Object.entries(opts) as [string, any][]) {
    let v = special(v0);
    if (k === "manualWaypoints") v = v.map((p: number[]) => new Point(p[0]!, p[1]!));
    else if (k === "via") v = v.map((p: any) => (p && !Array.isArray(p) && p.pointobj ? new Point(p.pointobj[0], p.pointobj[1]) : p));
    out[k] = v;
  }
  return out;
}

function describeEdge(e: Edge): any {
  return {
    source: [e.source.id, e.source.constructor.name, [e.source.bounds.x, e.source.bounds.y]],
    target: [e.target.id, e.target.constructor.name, [e.target.bounds.x, e.target.bounds.y]],
    label: e.label,
    color: e.color,
    style: e.style,
    source_port: e.sourcePort,
    target_port: e.targetPort,
    source_anchor: e.sourceAnchor,
    target_anchor: e.targetAnchor,
    width: e.width,
    head: e.head,
    tail: e.tail,
    arrow_size: e.arrowSize,
    via: e.via,
    trunk: e.trunk,
    ellipsis: e.ellipsis,
    z: e.z,
    routing: e.routing,
    corner_radius: e.cornerRadius,
    arc_radius: e.arcRadius,
    clearance: e.clearance,
    arrow_head: e.arrowHead,
    arrow_tail: e.arrowTail,
    metadata: [...e.metadata.entries()],
    manual_waypoints: e.manualWaypoints,
    waypoints: e.waypoints,
    custom_arrows: e.customArrows,
    fixed_route: e.fixedRoute,
  };
}

describe("Edge construction", () => {
  for (const c of corpus.edges) {
    it(c.name, () => {
      const pool = Object.fromEntries(Object.entries(shapes).map(([k, f]) => [k, f()]));
      let e: Edge | null = null;
      let err: any = null;
      try {
        e = new Edge(end(c.spec.source, pool), end(c.spec.target, pool), optsOf(c.spec.opts));
      } catch (x: any) {
        err = { error: x.name, message: x.message };
      }
      if (c.error) {
        expect(err, c.name).toEqual({ error: c.error, message: plain(c.message) });
        return;
      }
      expect(err, c.name).toBeNull();
      expect(like(describeEdge(e!), c.state), c.name).toEqual(c.state);
      if (c.after) mutate(e!, c.after);
    });
  }
});

/** The same mutation sequence as the corpus exporter, step for step. */
function mutate(e: Edge, log: any[]): void {
  const got: any[] = [];
  const step = (fn: () => unknown, i: number): void => {
    let r: any;
    try {
      r = { out: like(fn(), log[i].result.out) };
    } catch (x: any) {
      r = { error: x.name, message: x.message };
    }
    got.push({ step: log[i].step, result: r });
  };
  let i = 0;
  for (const val of ["direct", "curve", "SPLINE", "bogus", null, 4] as any[]) {
    step(() => {
      e.routing = val;
      return e.routing;
    }, i++);
  }
  e.routing = null;
  e.resolvedStyle = new EdgeStyle(Routing.CURVE, 5.0, 20.0);
  step(() => e.routing, i++);
  e.resolvedStyle = null;
  e.resolvedPath = new RoutedPath(PathKind.BEZIER_CHAIN, [new Point(0, 0), new Point(1, 1.5), new Point(2, 2), new Point(3, 3)], 7.0);
  step(() => e.routing, i++);
  step(() => e.cornerRadius, i++);
  step(() => e.waypoints, i++);
  e.cornerRadius = 2.0;
  step(() => e.cornerRadius, i++);
  e.cornerRadius = null;
  e.resolvedPath = new RoutedPath(PathKind.POLYLINE, [new Point(0, 0), new Point(5, 0)], 0.0);
  step(() => e.routing, i++);
  for (const val of [-3, 4, "x", true, Number.NaN, null] as any[]) {
    step(() => {
      e.cornerRadius = val;
      return e.cornerRadius;
    }, i++);
  }
  step(() => {
    e.arcRadius = 11;
    return [e.arcRadius, e.cornerRadius];
  }, i++);
  for (const val of [-3, 4, "x", null, 0] as any[]) {
    step(() => {
      e.clearance = val;
      return e.clearance;
    }, i++);
  }
  step(() => {
    e.waypoints = [new Point(1, 2), new Point(3, 4)];
    return [e.waypoints, e.resolvedPath === null];
  }, i++);
  step(() => {
    e.waypoints = null;
    return e.waypoints;
  }, i++);
  expect(got.map((g) => ({ ...g, result: g.result.message ? { ...g.result } : g.result }))).toEqual(
    log.map((l) => ({ step: l.step, result: l.result })),
  );
}

describe("enums", () => {
  it("match Port, Routing and Port.to_anchor", () => {
    expect(Port).toEqual(Object.fromEntries(Object.entries(corpus.enums.port).map(([k, v]) => [k, v])));
    expect(Routing).toEqual(corpus.enums.routing);
    for (const [port, anchor] of Object.entries(corpus.enums.port_anchor)) expect(portToAnchor(port as Port)).toBe(anchor);
  });
});

describe("mayShareALine", () => {
  it("matches the Python decisions", () => {
    for (const c of corpus.share) {
      const objs: Record<string, Shape> = {};
      const get = (k: string): Shape => (objs[k] ??= new Shape(k, k.toUpperCase()));
      const es = c.edges.map(([s, t]: string[]) => new Edge(get(s!), get(t!)));
      const links = new Set<string>(es.map((e: Edge) => linkKey(e.source, e.target)));
      const got = [];
      for (let i = 0; i < es.length; i++) for (let j = 0; j < es.length; j++) got.push([i, j, mayShareALine(es[i], es[j], links)]);
      expect(got, JSON.stringify(c.edges)).toEqual(c.result);
    }
  });
});

describe("edge without a diagram", () => {
  it("accepts points and rejects junk (test_edge_options)", () => {
    const e = new Edge([10, 20], new Shape("b", "B"));
    expect(e.source.constructor.name).toBe("Junction");
    expect([e.source.bounds.x, e.source.bounds.y]).toEqual([10, 20]);
    for (const junk of ["a", 5, [1, 2, 3], null]) {
      expect(() => new Edge(junk, new Shape("b", "B"))).toThrow(/must be an Element instance/);
    }
  });
  it("via must be points", () => {
    expect(() => new Edge(new Shape("a", "A"), new Shape("b", "B"), { via: ["x"] })).toThrow(/via must be a sequence of points/);
  });
  it("bad edge options are rejected", () => {
    const a = new Shape("a", "A");
    const b = new Shape("b", "B");
    for (const o of [{ head: "fancy" }, { tail: "x" }, { width: 0 }, { width: Number.NaN }, { arrowSize: -1 }]) {
      expect(() => new Edge(a, b, o as any), JSON.stringify(o)).toThrow(/./);
    }
  });
  it("anchor point and compass names (test_edge_options)", () => {
    for (const [side, fraction, [x, y]] of [
      ["right", 0.25, [200, 110]],
      ["left", 0.75, [100, 130]],
      ["top", 0.1, [110, 100]],
      ["bottom", 1.0, [200, 140]],
    ] as any[]) {
      const ref = new Shape("b", "B", 100, 40).at(100, 100).anchor(side, fraction);
      expect([ref.point.x, ref.point.y]).toEqual([x, y]);
    }
    const box = new Shape("b", "B");
    expect(box.anchor("east").side).toBe("east");
    expect(box.anchor("right").side).toBe("east");
    expect(() => box.anchor("middle")).toThrow();
    expect(() => box.anchor("left", 1.5)).toThrow();
  });
});
