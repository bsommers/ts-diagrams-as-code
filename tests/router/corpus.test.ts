import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Edge, EdgeStyle, Port, Routing } from "../../src/connections.js";
import { Element, Shape } from "../../src/elements.js";
import { Point, Rect, RoutedPath } from "../../src/geometry.js";
import { Group } from "../../src/groups.js";
import {
  CurveRouter,
  EdgeRouter,
  OrthogonalRouter,
  RoutingScene,
  pathCollides,
  portFacing,
  portPoint,
  routeAll,
  segmentIntersectsRect,
  smoothChain,
} from "../../src/router.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/router.json", import.meta.url), "utf8"));

const F = (s: string): number => Number(s);
const rectOf = (r: string[]): Rect => new Rect(F(r[0]!), F(r[1]!), F(r[2]!), F(r[3]!));
const ptOf = (p: string[]): Point => new Point(F(p[0]!), F(p[1]!));
const rectOut = (r: Rect): string[] => [r.x, r.y, r.width, r.height].map(String);

/** Compare two floats exactly, telling -0 from 0. */
function same(actual: number, expected: string, where: string): void {
  if (!Object.is(actual, F(expected))) throw new Error(`${where}: got ${actual}, expected ${expected}`);
}

function checkPath(p: RoutedPath, out: any, where: string): void {
  if (p.kind !== out.kind) throw new Error(`${where}: kind ${p.kind} != ${out.kind}`);
  if (p.points.length !== out.points.length) {
    throw new Error(`${where}: ${p.points.length} points != ${out.points.length}`);
  }
  p.points.forEach((q, i) => {
    same(q.x, out.points[i][0], `${where} point ${i}.x`);
    same(q.y, out.points[i][1], `${where} point ${i}.y`);
  });
  same(p.cornerRadius, out.corner_radius, `${where} corner_radius`);
}

function build(sc: any): { els: Element[]; edges: Edge[] } {
  const els: Element[] = sc.elements.map((e: any) => {
    const [x, y, w, h] = e.bounds.map(F) as [number, number, number, number];
    const el: Element = e.kind === "group" ? new Group(e.id, e.id) : new Shape(e.id, e.id, w, h);
    el.bounds = new Rect(x, y, w, h);
    el.width = w;
    el.height = h;
    if (e.obstacle === false) el.obstacle = false;
    return el;
  });
  sc.elements.forEach((e: any, i: number) => {
    if (e.parent !== null) (els[e.parent] as Group).add(els[i]!);
  });
  const edges = sc.edges.map((ed: any) => {
    const o = ed.opts;
    const opts: Record<string, unknown> = {};
    if (o.source_port !== undefined) opts["sourcePort"] = o.source_port;
    if (o.target_port !== undefined) opts["targetPort"] = o.target_port;
    if (o.routing !== undefined) opts["routing"] = o.routing;
    if (o.corner_radius !== undefined) opts["cornerRadius"] = F(o.corner_radius);
    if (o.clearance !== undefined) opts["clearance"] = F(o.clearance);
    if (o.trunk !== undefined) opts["trunk"] = F(o.trunk);
    if (o.via !== undefined) opts["via"] = o.via.map(ptOf);
    if (o.manual_waypoints !== undefined) opts["manualWaypoints"] = o.manual_waypoints.map(ptOf);
    return new Edge(els[ed.s]!, els[ed.t]!, opts);
  });
  return { els, edges };
}

const routers = { edge: new EdgeRouter(), orthogonal: new OrthogonalRouter(), curve: new CurveRouter() };

function styleOf(s: any): EdgeStyle | null {
  return s ? new EdgeStyle(s.routing, F(s.corner_radius), F(s.clearance)) : null;
}

function runScene(sc: any): void {
  const { els, edges } = build(sc);
  const canvas = sc.canvas ? rectOf(sc.canvas) : null;
  const makeScene = (offsets?: Record<string, string[]>): RoutingScene => {
    let scene = RoutingScene.build(els, canvas);
    if (offsets) {
      const m = new Map<unknown, [number, number]>();
      for (const [k, v] of Object.entries(offsets)) m.set(edges[Number(k)], [F(v[0]!), F(v[1]!)]);
      scene = scene.withAnchorOffsets(m);
    }
    return scene;
  };
  const obstaclesOf = (items: any[] | null | undefined): unknown[] | null =>
    items ? items.map((i: any) => ("el" in i ? els[i.el] : rectOf(i.rect))) : null;

  sc.ops.forEach((op: any, n: number) => {
    const where = `${sc.name} op ${n} (${op.op}${op.router ? " " + op.router : ""}${op.edge !== undefined ? " edge " + op.edge : ""})`;
    let result: unknown;
    let thrown: unknown = null;
    let scene: RoutingScene | null = null;
    try {
      switch (op.op) {
        case "route": {
          scene = op.scene ? makeScene(op.offsets) : null;
          const vals: Record<string, unknown> = {
            scene,
            style: styleOf(op.style),
            obstacles: obstaclesOf(op.obstacles),
            clearance: op.clearance == null ? null : F(op.clearance),
          };
          if (op.bool_clearance) vals["clearance"] = true;
          const pos: string[] = op.pos ?? ["scene", "style"];
          const slots: unknown[] = [null, null];
          pos.forEach((name, i) => (slots[i] = vals[name]));
          const kw = (name: string): unknown => (pos.includes(name) ? null : vals[name]);
          result = routers[op.router as keyof typeof routers].route(
            edges[op.edge]!,
            slots[0],
            slots[1],
            kw("obstacles"),
            kw("clearance"),
          );
          break;
        }
        case "resolve_ports": {
          const edge = edges[op.edge]!;
          const sceneObs = op.obstacles === "scene" ? makeScene().obstaclesFor(edge, 0.0) : obstaclesOf(op.obstacles);
          const r = routers[op.router as keyof typeof routers];
          result = r instanceof EdgeRouter ? r.resolvePorts(edge, sceneObs, styleOf(op.style)) : r.resolvePorts(edge, sceneObs);
          break;
        }
        case "obstacles_for":
          result = makeScene().obstaclesFor(edges[op.edge]!, F(op.clearance));
          break;
        case "scene_rects": {
          const s = makeScene();
          result = {
            rects: [...s.rects].map(([e, r]) => [e.id, rectOut(r)]),
            ancestors: [...s.ancestors].map(([e, a]) => [e.id, [...a].map((g) => g.id).sort()]),
            canvas: rectOut(s.canvas),
          };
          break;
        }
        case "route_all":
          result = routeAll(
            op.edges.map((i: number) => edges[i]!),
            op.elements.map((i: number) => els[i]!),
            op.groups.map((i: number) => els[i] as Group),
            canvas,
          );
          break;
        case "seg_rect":
          result = segmentIntersectsRect(ptOf(op.p1), ptOf(op.p2), rectOf(op.rect));
          break;
        case "port_point":
          result = portPoint(rectOf(op.bounds), op.port as Port, F(op.offset));
          break;
        case "port_facing":
          result = portFacing(rectOf(op.bounds), ptOf(op.toward));
          break;
        case "smooth_chain":
          result = smoothChain(op.points.map(ptOf));
          break;
        default:
          throw new Error(`unknown op ${op.op}`);
      }
    } catch (e) {
      thrown = e;
    }
    if (op.error !== undefined) {
      if (thrown === null) throw new Error(`${where}: expected ${op.error}: ${op.message}`);
      const name = (thrown as Error).name === "TypeError" ? "TypeError" : (thrown as Error).name;
      if (name !== op.error) throw new Error(`${where}: threw ${name}, expected ${op.error}`);
      if ((thrown as Error).message !== op.message) {
        throw new Error(`${where}: message ${(thrown as Error).message} != ${op.message}`);
      }
      return;
    }
    if (thrown !== null) throw new Error(`${where}: threw ${(thrown as Error).message}`);

    switch (op.op) {
      case "route":
        checkPath(result as RoutedPath, op.out, where);
        if (scene !== null && pathCollides(edges[op.edge]!, result as RoutedPath, scene) !== op.collides) {
          throw new Error(`${where}: collides mismatch`);
        }
        break;
      case "resolve_ports":
        expect(result, where).toEqual(op.out);
        break;
      case "obstacles_for": {
        const got = (result as Rect[]).map(rectOut);
        expect(got.length, where).toBe(op.out.length);
        got.forEach((r, i) => expect(r, where).toEqual(op.out[i].map((s: string) => String(F(s)))));
        break;
      }
      case "scene_rects": {
        const r = result as any;
        expect(r.rects.map(([id]: [string]) => id), where).toEqual(op.out.rects.map(([id]: [string]) => id));
        expect(r.ancestors, where).toEqual(op.out.ancestors);
        expect(r.canvas, where).toEqual(op.out.canvas.map((s: string) => String(F(s))));
        break;
      }
      case "route_all": {
        const m = result as Map<Edge, RoutedPath>;
        op.edges.forEach((ei: number, i: number) => checkPath(m.get(edges[ei]!)!, op.out[i], `${where} #${i}`));
        break;
      }
      case "seg_rect":
        expect(result, where).toBe(op.out);
        break;
      case "port_point":
        same((result as Point).x, op.out[0], `${where}.x`);
        same((result as Point).y, op.out[1], `${where}.y`);
        break;
      case "port_facing":
        expect(result, where).toBe(op.out);
        break;
      case "smooth_chain": {
        const pts = result as Point[];
        expect(pts.length, where).toBe(op.out.length);
        pts.forEach((p, i) => {
          same(p.x, op.out[i][0], where);
          same(p.y, op.out[i][1], where);
        });
        break;
      }
    }
  });
}

describe("router conformance corpus", () => {
  it("has at least 150 scenes", () => {
    expect(corpus.scenes.length).toBeGreaterThanOrEqual(150);
  });
  for (const sc of corpus.scenes) {
    it(`scene ${sc.name}`, () => runScene(sc));
  }
});
// Keep the enum imports alive for readers of the corpus format.
void Routing;
