/**
 * Rebuilds the JSON scenes of tools/corpus/units_layout.py with a minimal diagram that
 * implements `LayoutDiagram` (the real Diagram class is not needed here), runs the
 * pipeline, and records the same output shape, so results compare with `toEqual`
 * (every float as a repr string of the float).
 */
import { Edge } from "../../src/connections.js";
import type { EdgeOptions } from "../../src/connections.js";
import { ConstraintSolver } from "../../src/constraints.js";
import { Element, Junction, Shape } from "../../src/elements.js";
import type { Constraint } from "../../src/elements.js";
import { PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import { Group } from "../../src/groups.js";
import { Caption } from "../../src/primitives.js";
import { pyRepr } from "../../src/py/format.js";
import { getTheme } from "../../src/theme.js";
import "../../src/layout/index.js"; // registers the group flow engines
import { setLayoutWarningHandler } from "../../src/layout/base.js";
import type { LayoutDiagram, LayoutState } from "../../src/layout/base.js";
import { buildScopeGraph, nodeSize, pinnedIds } from "../../src/layout/graph.js";
import { runLayout } from "../../src/layout/pipeline.js";
import { layoutText, parseLayoutText } from "../../src/layout/sidecar.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = any;

export const F = (x: number): string => pyRepr(Number(x));

/** The Python `Diagram` surface the scenes use, over the `LayoutDiagram` contract. */
export class FakeDiagram implements LayoutDiagram {
  solver = new ConstraintSolver();
  groups: Group[] = [];
  edges: Edge[] = [];
  shapes: Element[] = [];
  routes = new Map<Edge, RoutedPath>();
  width: number;
  height: number;
  layout: string;
  direction: string;
  rankGap: number;
  nodeGap: number;
  layoutEntries: ReadonlyMap<string, readonly [number, number]> | null = null;
  theme = getTheme("iiot_dark_gold");
  routing: string | null;
  cornerRadius: number | null;
  clearance: number | null;
  fitLabels: boolean;
  grid: number;
  pixelSnap: boolean;
  fitWidth: boolean;
  fitHeight: boolean;
  layoutState: LayoutState | null = null;
  private counter = 0;
  private active: Group | null = null;

  constructor(kw: Json = {}) {
    this.fitWidth = kw.width === undefined || kw.width === null;
    this.fitHeight = kw.height === undefined || kw.height === null;
    this.width = kw.width ?? 1200.0;
    this.height = kw.height ?? 800.0;
    this.layout = kw.layout ?? "manual";
    this.direction = kw.direction ?? "LR";
    this.rankGap = kw.rank_gap ?? 80.0;
    this.nodeGap = kw.node_gap ?? 40.0;
    this.routing = kw.routing ?? null;
    this.cornerRadius = kw.corner_radius ?? null;
    this.clearance = kw.clearance ?? null;
    this.fitLabels = kw.fit_labels ?? true;
    this.grid = kw.grid ?? 0.0;
    this.pixelSnap = kw.pixel_snap ?? false;
  }

  allElements(): Element[] {
    return this.solver.allElements();
  }

  isSolved = false;
  solve(): void {
    runLayout(this);
    this.isSolved = true;
  }

  private nextId(prefix: string, explicit: string | undefined, taken: (id: string) => boolean): string {
    this.counter += 1;
    let id = explicit ?? `${prefix}_${this.counter}`;
    while (taken(id)) {
      this.counter += 1;
      id = `${prefix}_${this.counter}`;
    }
    return id;
  }

  shape(label: string, w: number, h: number, opts: Json = {}, id?: string): Shape {
    const sid = this.nextId("shape", id, (x) => this.shapes.some((s) => s.id === x));
    const s = new Shape(sid, label, w, h, opts);
    s.diagram = this as never;
    s.explicitId = id !== undefined;
    this.shapes.push(s);
    this.solver.add(s);
    if (this.active !== null) this.active.add(s);
    return s;
  }

  group(label: string, kw: Json, id: string | undefined, body: (g: Group) => void): Group {
    const gid = this.nextId("group", id, (x) => this.groups.some((g) => g.id === x));
    const g = new Group(gid, label, kw.padding, kw.headerHeight);
    g.diagram = this as never;
    g.explicitId = id !== undefined;
    this.groups.push(g);
    this.solver.add(g);
    const prev = this.active;
    if (prev !== null) prev.add(g);
    this.active = g;
    try {
      body(g);
    } finally {
      this.active = prev;
      // Python's group context manager fits the group to its children on exit.
      if (g.isAutoSized && g.children.length > 0) g.calculateBounds();
    }
    return g;
  }

  caption(text: string, id?: string): Caption {
    const c = new Caption("_", text);
    this.adopt(c, id, "caption");
    return c;
  }

  private adopt(el: Element, id: string | undefined, prefix: string): void {
    el.id = this.nextId(prefix, id, (x) => this.shapes.some((s) => s.id === x));
    el.diagram = this as never;
    el.explicitId = id !== undefined;
    this.shapes.push(el);
    this.solver.add(el);
  }

  connect(source: unknown, target: unknown, options: EdgeOptions = {}): Edge {
    const e = new Edge(source, target, options);
    for (const end of [e.source, e.target]) {
      if (end instanceof Junction && end.diagram === null) this.adopt(end, undefined, "point");
    }
    this.edges.push(e);
    return e;
  }
}

const EDGE_KEYS: Record<string, string> = {
  source_port: "sourcePort",
  target_port: "targetPort",
  corner_radius: "cornerRadius",
  manual_waypoints: "manualWaypoints",
};

export function edgeOptions(spec: Json): EdgeOptions {
  const o: Json = {};
  for (const [k, v] of Object.entries(spec)) {
    if (k === "src" || k === "dst" || k === "points" || k === "kind" || k === "radius") continue;
    const key = EDGE_KEYS[k] ?? k;
    if (key === "manualWaypoints") o[key] = (v as number[][]).map((p) => new Point(p[0]!, p[1]!));
    else if (key === "metadata") o[key] = new Map(Object.entries(v as object));
    else o[key] = v;
  }
  return o;
}

const CAMEL: Record<string, string> = { right_of: "rightOf", left_of: "leftOf", below: "below", above: "above", align_with: "alignWith" };
const GROUP_OPS: Record<string, string> = { vertical_flow: "verticalFlow", horizontal_flow: "horizontalFlow", grid: "grid", flow: "flow" };

function camelKw(kw: Json): Json {
  const out: Json = {};
  for (const [k, v] of Object.entries(kw)) out[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
  return out;
}

export function build(sc: Json): { d: FakeDiagram; refs: Map<string, Element>; edges: Edge[] } {
  const d = new FakeDiagram(sc.diagram);
  const refs = new Map<string, Element>();
  const order: Array<[Json, Element]> = [];

  const add = (n: Json): void => {
    const id: string | undefined = n.id ? n.ref : undefined;
    if (n.type === "group") {
      d.group(n.label, camelKw({ padding: n.padding, header_height: n.header_height }), id, (g) => {
        refs.set(n.ref, g);
        order.push([n, g]);
        for (const ch of n.children) add(ch);
        for (const o of n.group_ops ?? []) {
          const kw = camelKw(o.kw ?? {});
          const method = GROUP_OPS[o.op]!;
          (g as any)[method](...(o.args ?? []), kw);
        }
      });
    } else if (n.type === "caption") {
      const el = d.caption(n.label, id);
      refs.set(n.ref, el);
      order.push([n, el]);
    } else {
      const opts: Json = {};
      if ("kind" in n) opts.kind = n.kind;
      if ("label_position" in n) opts.labelPosition = n.label_position;
      if ("fit_label" in n) opts.fitLabel = n.fit_label;
      const el = d.shape(n.label, n.w ?? 130.0, n.h ?? 60.0, opts, id);
      refs.set(n.ref, el);
      order.push([n, el]);
    }
  };
  for (const n of sc.nodes) add(n);
  for (const [n, el] of order) {
    for (const o of n.ops) {
      if (o.op === "at") (el as Shape).at(o.x, o.y, o.anchor);
      else (el as any)[CAMEL[o.op]!](refs.get(o.target), { margin: o.margin, align: o.align });
    }
  }
  const end = (e: Json): unknown => {
    if (typeof e === "string") return refs.get(e);
    if ("anchor" in e) return refs.get(e.ref)!.anchor(e.anchor[0], e.anchor[1]);
    return [e.point[0], e.point[1]];
  };
  const edges: Edge[] = [];
  for (const spec of sc.edges) edges.push(d.connect(end(spec.src), end(spec.dst), edgeOptions(spec)));
  if (sc.entries !== null && sc.entries !== undefined) {
    d.layoutEntries = parseLayoutText(JSON.stringify({ version: 1, positions: sc.entries }));
  }
  return { d, refs, edges };
}

function constraintDump(c: Constraint): Json {
  const t = c.getItem("type") as string;
  const out: Json[] = [t, c.get("_layout_source"), Boolean(c.get("_auto_layout"))];
  if (t === "absolute") out.push(F(c.getItem("x") as number), F(c.getItem("y") as number), c.getItem("anchor"));
  else if (t === "relative_dir") {
    out.push((c.getItem("target") as Element).id, c.getItem("direction"), F(c.getItem("margin") as number), c.getItem("align"));
  } else if (t === "align") out.push((c.getItem("target") as Element).id, c.getItem("align"), c.getItem("axis"));
  return out;
}

export function err(e: unknown): { error: string; message: string } {
  const x = e as Error;
  return { error: x.name, message: x.message };
}

export function badgeRows(edges: Edge[]): Json {
  return edges.map((ed) => [
    ed.labelAnchor === null ? null : [F(ed.labelAnchor.x), F(ed.labelAnchor.y)],
    ed.labelWrap === null ? null : F(ed.labelWrap),
    ed.labelOwner === null ? null : edges.indexOf(ed.labelOwner),
  ]);
}

export function record(d: FakeDiagram, edges: Edge[]): Json {
  const els = d.allElements();
  const rec: Json = {
    width: F(d.width),
    height: F(d.height),
    elements: els.map((e) => [e.id, F(e.bounds.x), F(e.bounds.y), F(e.bounds.width), F(e.bounds.height), F(e.width), F(e.height)]),
    constraints: els.map((e) => [e.id, e.constraints.map(constraintDump)]),
    routes: [],
    badges: badgeRows(edges),
  };
  for (const ed of edges) {
    const p = d.routes.get(ed)!;
    rec.routes.push([p.kind, F(p.cornerRadius), p.points.map((q) => [F(q.x), F(q.y)])]);
  }
  rec.styles = edges.map((ed) => [ed.resolvedStyle!.routing, F(ed.resolvedStyle!.cornerRadius), F(ed.resolvedStyle!.clearance)]);
  const pinned = pinnedIds(els);
  rec.pinned = [...pinned].sort();
  rec.sizes = els.map((e) => [e.id, ...nodeSize(e).map(F)]);
  rec.graphs = [null, ...d.groups].map((g) => {
    const gr = buildScopeGraph(d, g, pinned);
    return [
      g === null ? null : g.id,
      gr.nodes.map((n) => [n.id, F(n.width), F(n.height), n.index]),
      gr.edges.map((e) => [e.source, e.target, e.weight]),
    ];
  });
  try {
    rec.sidecar = layoutText(els);
  } catch (e) {
    rec.sidecar = err(e);
  }
  return rec;
}

export function runScene(sc: Json): Json {
  const out: Json = { name: sc.name, runs: [] };
  const caught: string[] = [];
  const restore = setLayoutWarningHandler((w) => caught.push(w.message));
  try {
    const { d, refs, edges } = build(sc);
    for (const step of [null, ...sc.then]) {
      if (step !== null) {
        for (const [k, v] of Object.entries(step.set ?? {})) (d as any)[k] = v;
        for (const [r, w, h] of step.resize ?? []) {
          const el = refs.get(r)!;
          el.width = w;
          el.height = h;
        }
      }
      d.solve();
      const run = record(d, edges);
      run.warnings = [...caught];
      caught.length = 0;
      out.runs.push(run);
    }
  } catch (e) {
    out.runs.push(err(e));
  } finally {
    restore();
  }
  return out;
}

/** Shapes at fixed boxes, edges with given routes: the direct lanes and badges scenes. */
export function mk(sc: Json): { nodes: Map<string, Shape>; edges: Edge[]; routes: Map<Edge, RoutedPath> } {
  const nodes = new Map<string, Shape>();
  for (const [ref, [x, y, w, h]] of Object.entries(sc.boxes) as Array<[string, number[]]>) {
    const s = new Shape(ref, ref, w, h);
    s.bounds = new Rect(x!, y!, w!, h!);
    nodes.set(ref, s);
  }
  const edges: Edge[] = [];
  const routes = new Map<Edge, RoutedPath>();
  for (const e of sc.edges) {
    const ed = new Edge(nodes.get(e.src), nodes.get(e.dst), edgeOptions(e as Json));
    edges.push(ed);
    if (e.points) {
      const kind = e.kind === "bezier_chain" ? PathKind.BEZIER_CHAIN : PathKind.POLYLINE;
      routes.set(ed, new RoutedPath(kind, (e.points as number[][]).map((p) => new Point(p[0]!, p[1]!)), e.radius ?? 0.0));
    }
  }
  return { nodes, edges, routes };
}
