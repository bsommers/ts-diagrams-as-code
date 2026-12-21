/** Ports of tests/test_layout_layered.py, test_layout_graph.py, test_layout_pipeline.py, test_lanes.py,
 * test_badge_placement.py, test_fit_canvas.py and test_layout_sidecar.py that need no Diagram API. */
import { describe, expect, it } from "vitest";
import { Edge, Routing, EdgeStyle, mayShareALine, linkKey } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { ValueError } from "../../src/errors.js";
import { PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import { edgeBadgeRect } from "../../src/labels.js";
import { placeBadges } from "../../src/layout/badges.js";
import { LayoutEdge, LayoutGraph, LayoutNode, LayoutWarning, setLayoutWarningHandler } from "../../src/layout/base.js";
import { LABEL_BELOW_EXTRA, buildScopeGraph, lift, nodeSize, pinnedIds, scopeChildren } from "../../src/layout/graph.js";
import { PITCH, separateLanes } from "../../src/layout/lanes.js";
import { LayeredLayout } from "../../src/layout/layered.js";
import { FIT_MARGIN_MIN, FRAME_X, FRAME_Y, resolveEdgeStyle } from "../../src/layout/pipeline.js";
import { applyEntries, elementKey, layoutText, parseLayoutText } from "../../src/layout/sidecar.js";
import { FakeDiagram } from "./scene.js";
import type { Json } from "./scene.js";

const graph = (nodes: Array<[string, number, number]>, edges: Array<[string, string]>): LayoutGraph =>
  new LayoutGraph(
    nodes.map(([n, w, h], i) => new LayoutNode(n, w, h, i)),
    edges.map(([s, t]) => new LayoutEdge(s, t)),
  );
const xy = (p: Point): [number, number] => [p.x, p.y];

function warnings<T>(fn: () => T): { result: T; messages: string[] } {
  const messages: string[] = [];
  const restore = setLayoutWarningHandler((w) => messages.push(w.message));
  try {
    return { result: fn(), messages };
  } finally {
    restore();
  }
}

describe("LayeredLayout (test_layout_layered.py)", () => {
  it("empty graph", () => expect(new LayeredLayout().arrange(new LayoutGraph([], [])).size).toBe(0));

  it("chain left to right", () => {
    const g = graph([["a", 100, 50], ["b", 100, 50], ["c", 100, 50]], [["a", "b"], ["b", "c"]]);
    const pos = new LayeredLayout({ rankGap: 80 }).arrange(g);
    expect(["a", "b", "c"].map((n) => xy(pos.get(n)!))).toEqual([[0, 0], [180, 0], [360, 0]]);
  });

  it("chain top to bottom", () => {
    const g = graph([["a", 100, 50], ["b", 100, 50]], [["a", "b"]]);
    const pos = new LayeredLayout({ direction: "TB", rankGap: 80 }).arrange(g);
    expect([pos.get("a")!.x, pos.get("a")!.y, pos.get("b")!.x, pos.get("b")!.y]).toEqual([0, 0, 0, 130]);
  });

  it("diamond stacks the middle rank and centers the ends", () => {
    const g = graph(["a", "b", "c", "d"].map((n) => [n, 100, 50] as [string, number, number]), [["a", "b"], ["a", "c"], ["b", "d"], ["c", "d"]]);
    const pos = new LayeredLayout({ nodeGap: 40 }).arrange(g);
    expect(pos.get("b")!.x).toBe(180);
    expect(pos.get("c")!.x).toBe(180);
    expect(pos.get("c")!.y - pos.get("b")!.y).toBe(90);
    expect(pos.get("a")!.y).toBe(45);
    expect(pos.get("d")!.y).toBe(45);
  });

  it("ordering removes an avoidable crossing", () => {
    const g = graph(["a", "b", "c", "d"].map((n) => [n, 50, 50] as [string, number, number]), [["a", "d"], ["b", "c"]]);
    const pos = new LayeredLayout().arrange(g);
    expect(pos.get("d")!.y).toBeLessThan(pos.get("c")!.y);
  });

  it("cycle is ranked in declaration order", () => {
    const pos = new LayeredLayout().arrange(graph([["a", 50, 50], ["b", 50, 50]], [["a", "b"], ["b", "a"]]));
    expect(pos.get("a")!.x).toBeLessThan(pos.get("b")!.x);
  });

  it("self loops and unknown endpoints are ignored", () => {
    const pos = new LayeredLayout().arrange(graph([["a", 50, 50]], [["a", "a"], ["a", "ghost"]]));
    expect([...pos.keys()]).toEqual(["a"]);
  });

  const messy = (): LayoutGraph => {
    const names = Array.from({ length: 12 }, (_, i) => `n${i}`);
    const sizes = names.map((n, i) => [n, 60 + 10 * (i % 4), 40 + 15 * (i % 3)] as [string, number, number]);
    const edges = names.map((n, i) => [n, names[(i * 7 + 3) % 12]!] as [string, string]);
    return graph(sizes, edges);
  };

  for (const direction of ["LR", "TB"]) {
    it(`no two nodes overlap (${direction})`, () => {
      const g = messy();
      const pos = new LayeredLayout({ direction }).arrange(g);
      const r = new Map(g.nodes.map((n) => [n.id, new Rect(pos.get(n.id)!.x, pos.get(n.id)!.y, n.width, n.height)]));
      const ids = [...r.keys()].sort();
      ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => expect(r.get(a)!.intersects(r.get(b)!)).toBe(false)));
    });

    it(`rank order respected for forward edges (${direction})`, () => {
      const g = messy();
      const idx = new Map(g.nodes.map((n) => [n.id, n.index]));
      const fwd = g.edges.filter((e) => idx.get(e.source)! < idx.get(e.target)!);
      const pos = new LayeredLayout({ direction }).arrange(new LayoutGraph(g.nodes, fwd.map((e) => new LayoutEdge(e.source, e.target))));
      const axis = direction === "LR" ? "x" : "y";
      for (const e of fwd) expect(pos.get(e.source)![axis]).toBeLessThan(pos.get(e.target)![axis]);
    });
  }

  it("is deterministic", () => {
    expect([...new LayeredLayout().arrange(messy())]).toEqual([...new LayeredLayout().arrange(messy())]);
  });

  it("invalid arguments", () => {
    expect(() => new LayeredLayout({ direction: "RL" })).toThrow(ValueError);
    expect(() => new LayeredLayout({ direction: "RL" })).toThrow(/direction/);
    expect(() => new LayeredLayout({ rankGap: -1 })).toThrow(/non-negative/);
  });

  it("multi-rank edges are handled in ordering", () => {
    const g = graph(["a", "b", "c", "d", "e"].map((n) => [n, 50, 50] as [string, number, number]),
      [["a", "c"], ["c", "e"], ["b", "e"], ["a", "e"], ["d", "e"]]);
    const pos = new LayeredLayout().arrange(g);
    expect(pos.size).toBe(5);
    expect(pos.get("a")!.x).toBe(0);
    expect(pos.get("e")!.x).toBeGreaterThan(pos.get("a")!.x);
  });
});

describe("scope graphs (test_layout_graph.py)", () => {
  const nested = (): { d: FakeDiagram; e: Record<string, any> } => {
    const d = new FakeDiagram();
    let inner: any, a: any, b: any;
    const outer = d.group("Outer", {}, undefined, () => {
      inner = d.group("Inner", {}, undefined, () => {
        a = d.shape("A", 130, 60);
      });
      b = d.shape("B", 130, 60);
    });
    const c = d.shape("C", 130, 60);
    d.connect(a, c);
    d.connect(a, c);
    d.connect(b, a);
    return { d, e: { outer, inner, a, b, c } };
  };

  it("scope children in declaration order", () => {
    const { d, e } = nested();
    expect(scopeChildren(d, null).map((x) => x.label)).toEqual(["Outer", "C"]);
    expect(scopeChildren(d, e.outer).map((x) => x.label)).toEqual(["Inner", "B"]);
  });

  it("lift finds the direct child of the scope", () => {
    const { e } = nested();
    expect(lift(e.a, null)).toBe(e.outer);
    expect(lift(e.a, e.outer)).toBe(e.inner);
    expect(lift(e.c, e.outer)).toBeNull();
  });

  it("edges are lifted and parallel edges merge", () => {
    const { d, e } = nested();
    expect(buildScopeGraph(d, null, new Set()).edges.map((x) => [x.source, x.target, x.weight])).toEqual([[e.outer.id, e.c.id, 2]]);
    expect(buildScopeGraph(d, e.outer, new Set()).edges.map((x) => [x.source, x.target, x.weight])).toEqual([[e.b.id, e.inner.id, 1]]);
  });

  it("pinned nodes and their edges are excluded", () => {
    const { d, e } = nested();
    const g = buildScopeGraph(d, null, new Set([e.c.id]));
    expect(g.nodes.map((n) => n.id)).toEqual([e.outer.id]);
    expect(g.edges).toEqual([]);
  });

  it("pinned ids cover user constraints and absolute descendants", () => {
    const d = new FakeDiagram();
    let a: any, b: any;
    const g = d.group("G", {}, undefined, () => {
      a = d.shape("A", 130, 60).at(10, 10);
      b = d.shape("B", 130, 60);
    });
    const c = d.shape("C", 130, 60).rightOf(b);
    expect(pinnedIds(d.solver.allElements())).toEqual(new Set([a.id, g.id, c.id]));
  });

  it("node size reserves room for labels below", () => {
    const d = new FakeDiagram();
    const inside = d.shape("In", 100, 50);
    const icon = d.shape("Icon", 48, 48, { kind: "icon" });
    const below = d.shape("Below", 100, 50, { labelPosition: "bottom" });
    expect(nodeSize(inside)).toEqual([100, 50]);
    expect(nodeSize(icon)).toEqual([48, 48 + LABEL_BELOW_EXTRA]);
    expect(nodeSize(below)).toEqual([100, 50 + LABEL_BELOW_EXTRA]);
  });

  it("a group with a child anchored outside it is pinned", () => {
    const d = new FakeDiagram();
    const outside = d.shape("Outside", 130, 60);
    let inside: any;
    const g = d.group("G", {}, undefined, () => {
      inside = d.shape("Inside", 130, 60);
      d.shape("Free", 130, 60);
    });
    inside.rightOf(outside);
    expect(pinnedIds(d.solver.allElements())).toEqual(new Set([inside.id, g.id]));
  });

  it("a group whose relatives all point inside stays auto-placeable", () => {
    const d = new FakeDiagram();
    let b: any;
    const g = d.group("G", {}, undefined, () => {
      const a = d.shape("A", 130, 60);
      b = d.shape("B", 130, 60).rightOf(a);
    });
    const ids = pinnedIds(d.solver.allElements());
    expect(ids).toEqual(new Set([b.id]));
    expect(ids.has(g.id)).toBe(false);
  });
});

describe("pipeline (test_layout_pipeline.py)", () => {
  const bounds = (d: FakeDiagram): unknown => d.allElements().map((e) => [e.id, e.bounds.x, e.bounds.y, e.bounds.width, e.bounds.height]);

  it("manual is the default and leaves unplaced shapes alone", () => {
    const d = new FakeDiagram();
    const a = d.shape("A", 130, 60);
    d.solve();
    expect(d.layout).toBe("manual");
    expect([a.bounds.x, a.bounds.y]).toEqual([0, 0]);
  });

  it("auto chain flows left to right from the frame margin", () => {
    const d = new FakeDiagram({ layout: "auto" });
    const [a, b, c] = ["A", "B", "C"].map((l) => d.shape(l, 130, 60));
    d.connect(a, b);
    d.connect(b, c);
    d.solve();
    expect([a!.bounds.x, a!.bounds.y]).toEqual([60, 80]);
    expect(a!.bounds.right).toBeLessThan(b!.bounds.x);
    expect(b!.bounds.right).toBeLessThan(c!.bounds.x);
    expect(a!.bounds.y).toBe(b!.bounds.y);
    expect(b!.bounds.y).toBe(c!.bounds.y);
  });

  it("auto top to bottom", () => {
    const d = new FakeDiagram({ layout: "auto", direction: "TB" });
    const a = d.shape("A", 130, 60);
    const b = d.shape("B", 130, 60);
    d.connect(a, b);
    d.solve();
    expect(a.bounds.x).toBe(b.bounds.x);
    expect(a.bounds.bottom).toBeLessThan(b.bounds.y);
  });

  it("groups are laid out inside then placed as blocks", () => {
    const d = new FakeDiagram({ layout: "auto" });
    let a1: any, a2: any, b1: any;
    const left = d.group("Left", {}, undefined, () => {
      a1 = d.shape("A1", 130, 60);
      a2 = d.shape("A2", 130, 60);
      d.connect(a1, a2);
    });
    const right = d.group("Right", {}, undefined, () => {
      b1 = d.shape("B1", 130, 60);
    });
    d.connect(a2, b1);
    d.solve();
    expect(left.bounds.right).toBeLessThan(right.bounds.x);
    for (const c of [a1, a2]) {
      expect(left.bounds.x).toBeLessThan(c.bounds.x);
      expect(c.bounds.right).toBeLessThan(left.bounds.right);
    }
    expect(a1.bounds.y).toBeGreaterThan(left.bounds.y + left.headerHeight);
  });

  it("pinned shapes stay put and can anchor to auto ones", () => {
    const d = new FakeDiagram({ layout: "auto" });
    const a = d.shape("A", 130, 60);
    const b = d.shape("B", 130, 60);
    const p = d.shape("P", 130, 60).at(900, 600);
    const c = d.shape("C", 130, 60).below(b, 30, "left");
    d.connect(a, b);
    d.solve();
    expect([p.bounds.x, p.bounds.y]).toEqual([900, 600]);
    expect([c.bounds.x, c.bounds.y]).toEqual([b.bounds.x, b.bounds.bottom + 30]);
  });

  it("overlap between pinned and auto is warned", () => {
    const d = new FakeDiagram({ layout: "auto" });
    d.shape("A", 130, 60);
    d.shape("P", 130, 60).at(70, 90);
    const { messages } = warnings(() => d.solve());
    expect(messages.some((m) => /'P'.*'A'/.test(m))).toBe(true);
  });

  it("no warning when nothing overlaps; solve is idempotent", () => {
    const d = new FakeDiagram({ layout: "auto" });
    let b: any;
    d.group("G", {}, undefined, () => {
      const a = d.shape("A", 130, 60);
      b = d.shape("B", 130, 60);
      d.connect(a, b);
    });
    d.shape("C", 130, 60).rightOf(b, 40);
    const { messages } = warnings(() => d.solve());
    expect(messages).toEqual([]);
    const first = bounds(d);
    expect(warnings(() => d.solve()).messages).toEqual([]);
    expect(bounds(d)).toEqual(first);
  });

  it("canvas grows to fit but never shrinks", () => {
    const d = new FakeDiagram({ layout: "auto", width: 400, height: 300 });
    const shapes = Array.from({ length: 8 }, (_, i) => d.shape(`S${i}`, 130, 60));
    shapes.slice(1).forEach((t, i) => d.connect(shapes[i], t));
    d.solve();
    expect(d.width).toBe(shapes[7]!.bounds.right + 60);
    expect(d.height).toBe(300);
  });

  it("manual and auto widths persist across a re-solve", () => {
    const d = new FakeDiagram();
    d.shape("A", 130, 60);
    d.solve();
    d.width = 2000;
    d.solve();
    expect(d.width).toBe(2000);
    const e = new FakeDiagram({ layout: "auto" });
    e.connect(e.shape("A", 130, 60), e.shape("B", 130, 60));
    e.solve();
    e.width = 5000;
    e.solve();
    expect(e.width).toBe(5000);
  });

  it("a layout file grows the canvas in manual mode", () => {
    const auto = new FakeDiagram({ layout: "auto", width: 400, height: 300 });
    const [a, b, c] = ["A", "B", "C"].map((l) => auto.shape(l, 130, 60));
    auto.connect(a, b);
    auto.connect(b, c);
    auto.solve();
    const entries = parseLayoutText(layoutText(auto.allElements()));
    const replay = new FakeDiagram({ width: 400, height: 300 });
    const [x, y, z] = ["A", "B", "C"].map((l) => replay.shape(l, 130, 60));
    replay.connect(x, y);
    replay.connect(y, z);
    replay.layoutEntries = entries;
    replay.solve();
    expect([z!.bounds.x, z!.bounds.y]).toEqual([c!.bounds.x, c!.bounds.y]);
    expect([replay.width, replay.height]).toEqual([auto.width, auto.height]);
    expect(z!.bounds.right).toBeLessThanOrEqual(replay.width);
  });

  it("manual canvas grows to fit content placed past it; a fitting canvas is left alone", () => {
    const d = new FakeDiagram({ width: 400, height: 300 });
    const a = d.shape("A", 130, 60).at(900, 700);
    d.solve();
    expect(d.width).toBe(a.bounds.right + 60);
    expect(d.height).toBe(a.bounds.bottom + 80);
    const e = new FakeDiagram({ width: 400, height: 300 });
    e.shape("A", 130, 60).at(60, 80);
    e.solve();
    expect([e.width, e.height]).toEqual([400, 300]);
  });

  it("a group keeps a child anchored to a shape outside it", () => {
    const d = new FakeDiagram({ layout: "auto", width: 900, height: 500 });
    const anchor = d.shape("Anchor", 130, 60).at(700, 400);
    let inside: any, other: any;
    const g = d.group("G", {}, undefined, () => {
      inside = d.shape("Inside", 130, 60).rightOf(anchor, 10);
      other = d.shape("Other", 130, 60);
    });
    d.connect(inside, other);
    const { messages } = warnings(() => d.solve());
    expect(messages).toEqual([]);
    expect([inside.bounds.x, inside.bounds.y]).toEqual([anchor.bounds.right + 10, anchor.bounds.y]);
    expect(g.bounds.intersects(inside.bounds)).toBe(true);
  });

  it("resolveEdgeStyle precedence and fallbacks", () => {
    const d = new FakeDiagram({ routing: "curve", corner_radius: 12.0, clearance: 25.0 });
    const s1 = d.shape("A", 130, 60);
    const s2 = d.shape("B", 130, 60);
    const e1 = new Edge(s1, s2);
    expect(resolveEdgeStyle(e1, d)).toEqual(new EdgeStyle(Routing.CURVE, 12, 25));
    const e2 = new Edge(s1, s2, { routing: "orthogonal", cornerRadius: 0.0 });
    expect(resolveEdgeStyle(e2, d)).toEqual(new EdgeStyle(Routing.ORTHOGONAL, 0, 25));
    expect(resolveEdgeStyle(e1, new FakeDiagram())).toEqual(new EdgeStyle(Routing.ORTHOGONAL, 0, 15));
  });

  it("routes are keyed by the edge and recorded on it", () => {
    const d = new FakeDiagram({ width: 500, height: 300 });
    const s1 = d.shape("A", 50, 50).at(50, 50);
    const s2 = d.shape("B", 50, 50).at(400, 50);
    const e = d.connect(s1, s2);
    d.solve();
    const path = d.routes.get(e)!;
    expect(path).toBeInstanceOf(RoutedPath);
    expect(e.resolvedPath).toBe(path);
    expect(path.points[0]!.x).toBeCloseTo(s1.bounds.right);
    expect(path.points[path.points.length - 1]!.x).toBeCloseTo(s2.bounds.x);
  });

  const two = (kw: Json, wp: number[][] | null, curve = false): { d: FakeDiagram; s1: Shape; s2: Shape; e: Edge } => {
    const d = new FakeDiagram(kw);
    const s1 = d.shape("A", 50, 50).at(50, 50);
    const s2 = d.shape("B", 50, 50).at(150, 50);
    const e = d.connect(s1, s2, curve ? { routing: "curve" } : {});
    if (wp !== null) e.manualWaypoints = wp.map(([x, y]) => new Point(x!, y!));
    d.solve();
    return { d, s1, s2, e };
  };

  it("manual waypoints are used as given; the pipeline is repeatable and does not mutate them", () => {
    const wp = [[100, 75], [-40, 150], [150, 75]];
    const { d, e, s1, s2 } = two({ layout: "manual", width: 300, height: 300 }, wp);
    expect(e.manualWaypoints!.map(xy)).toEqual(wp);
    // negative x shifts everything right by 60 - (-40) = 100
    expect(s1.bounds.x).toBe(150);
    expect(s2.bounds.x).toBe(250);
    expect(d.routes.get(e)!.bbox().x).toBe(60);
    const first = d.routes.get(e)!;
    d.solve();
    expect(d.routes.get(e)!.equals(first)).toBe(true);
  });

  it("canvas grows for edge extrema beyond elements", () => {
    const { d } = two({ width: 300, height: 300 }, [[100, 75], [350, 320], [150, 75]]);
    expect([d.width, d.height]).toEqual([410, 400]);
  });

  it("extrema on both axes shift and grow together", () => {
    const { d, e, s1 } = two({ width: 300, height: 300 }, [[100, 75], [-20, -30], [350, 320]]);
    expect([s1.bounds.x, s1.bounds.y]).toEqual([130, 160]);
    const box = d.routes.get(e)!.bbox();
    expect([box.x, box.y]).toEqual([60, 80]);
    expect(d.width).toBe(350 + 80 + 60);
    expect(d.height).toBe(320 + 110 + 80);
  });

  it("a canvas that is large enough does not grow or shift", () => {
    const d = new FakeDiagram({ width: 800, height: 600 });
    const s1 = d.shape("A", 50, 50).at(100, 100);
    d.connect(s1, d.shape("B", 50, 50).at(300, 100));
    d.solve();
    expect([d.width, d.height]).toEqual([800, 600]);
    expect([s1.bounds.x, s1.bounds.y]).toEqual([100, 100]);
  });

  it("canvas grows for a curve beside an obstacle", () => {
    const d = new FakeDiagram({ width: 300, height: 300, routing: "curve" });
    const s1 = d.shape("A", 50, 50).at(50, 90);
    const s2 = d.shape("B", 50, 50).at(200, 90);
    d.shape("Obs", 60, 60).at(120, 80);
    d.connect(s1, s2);
    d.solve();
    expect([d.width, d.height]).toEqual([310, 300]);
  });

  it("frame translates for negative edge extrema", () => {
    const d = new FakeDiagram({ width: 300, height: 300, routing: "curve" });
    const s1 = d.shape("A", 50, 50).at(50, 15);
    const s2 = d.shape("B", 50, 50).at(200, 15);
    const obs = d.shape("Obs", 60, 60).at(120, 10);
    const e = d.connect(s1, s2);
    d.solve();
    expect(d.routes.get(e)!.bbox().y).toBeGreaterThanOrEqual(80);
    expect(s1.bounds.y).toBe(100);
    expect(obs.bounds.y).toBe(95);
    expect(e.resolvedPath!.bbox().y).toBeGreaterThanOrEqual(80);
  });
});

describe("fitted canvas (test_fit_canvas.py)", () => {
  const twoBoxes = (kw: Json = {}): FakeDiagram => {
    const d = new FakeDiagram(kw);
    const a = d.shape("A", 100, 50).at(60, 80);
    const b = d.shape("B", 100, 50).at(300, 80);
    d.connect(a, b);
    d.solve();
    return d;
  };
  it("unsized canvas fits content with a mirrored margin", () => {
    const d = twoBoxes();
    expect([d.width, d.height]).toEqual([400 + FRAME_X, 130 + FRAME_Y]);
  });
  it("explicit size is kept; axes are fitted independently; a size that clips grows", () => {
    expect([twoBoxes({ width: 1200, height: 800 }).width, twoBoxes({ width: 1200, height: 800 }).height]).toEqual([1200, 800]);
    const d = twoBoxes({ width: 900 });
    expect([d.width, d.height]).toEqual([900, 130 + FRAME_Y]);
    const e = twoBoxes({ width: 200, height: 100 });
    expect([e.width, e.height]).toEqual([400 + FRAME_X, 130 + FRAME_Y]);
  });
  it("content near the origin keeps a minimum margin", () => {
    const d = new FakeDiagram();
    d.shape("A", 100, 50).at(4, 4);
    d.solve();
    expect([d.width, d.height]).toEqual([104 + FIT_MARGIN_MIN, 54 + FIT_MARGIN_MIN]);
  });
  it("is stable across re-solves and tracks new content", () => {
    const d = twoBoxes();
    const first = [d.width, d.height];
    d.solve();
    expect([d.width, d.height]).toEqual(first);
    d.shape("C", 100, 50).at(600, 300);
    d.solve();
    expect([d.width, d.height]).toEqual([700 + FRAME_X, 350 + FRAME_Y]);
  });
  it("setting width after a solve pins that axis", () => {
    const d = twoBoxes();
    d.width = 1000;
    d.solve();
    expect([d.width, d.height]).toEqual([1000, 130 + FRAME_Y]);
  });
  it("an edge badge is inside the fitted canvas", () => {
    const d = new FakeDiagram();
    const a = d.shape("A", 60, 40).at(60, 80);
    const b = d.shape("B", 60, 40).at(60, 300);
    const e = d.connect(a, b, { label: "a rather long edge label here" });
    d.solve();
    const badge = edgeBadgeRect(e, d.routes.get(e)!)!;
    expect(badge.right).toBeLessThanOrEqual(d.width);
    expect(d.width).toBeGreaterThan(120 + FIT_MARGIN_MIN);
  });
});

describe("lanes (test_lanes.py)", () => {
  const node = (): Shape => new Shape("n", "n", 10, 10);
  const edge = (s?: Shape, t?: Shape): Edge => new Edge(s ?? node(), t ?? node());
  const line = (...pts: Array<[number, number]>): RoutedPath => new RoutedPath(PathKind.POLYLINE, pts.map(([x, y]) => new Point(x, y)));
  const ys = (p: RoutedPath): number[] => p.points.map((q) => q.y);

  it("overlapping detours are moved to separate lanes", () => {
    const a = edge();
    const b = edge();
    const routes = new Map<Edge, RoutedPath>([
      [a, line([0, 0], [20, 0], [20, 100], [300, 100], [300, 0], [320, 0])],
      [b, line([200, 0], [220, 0], [220, 100], [500, 100], [500, 0], [520, 0])],
    ]);
    separateLanes([a, b], routes, []);
    const lanes = new Set([ys(routes.get(a)!)[2], ys(routes.get(b)!)[2]]);
    expect(lanes.size).toBe(2);
    expect(Math.abs(Math.max(...lanes) - Math.min(...lanes))).toBe(PITCH);
    expect(routes.get(a)!.points[0]!.equals(new Point(0, 0))).toBe(true);
    expect(routes.get(a)!.points.at(-1)!.equals(new Point(320, 0))).toBe(true);
    expect(routes.get(b)!.points[0]!.equals(new Point(200, 0))).toBe(true);
    expect(routes.get(b)!.points.at(-1)!.equals(new Point(520, 0))).toBe(true);
    expect(a.resolvedPath === routes.get(a) || b.resolvedPath === routes.get(b)).toBe(true);
  });

  it("a fan-out trunk is left alone", () => {
    const src = node();
    const a = edge(src);
    const b = edge(src);
    const before = [
      line([0, 0], [20, 0], [20, 100], [300, 100], [300, 0], [320, 0]),
      line([0, 0], [20, 0], [20, 100], [500, 100], [500, 0], [520, 0]),
    ];
    const routes = new Map<Edge, RoutedPath>([[a, before[0]!], [b, before[1]!]]);
    separateLanes([a, b], routes, []);
    expect(routes.get(a)).toBe(before[0]);
    expect(routes.get(b)).toBe(before[1]);
  });

  it("a lane inside a node is not used", () => {
    const a = edge();
    const b = edge();
    const routes = new Map<Edge, RoutedPath>([
      [a, line([0, 0], [20, 0], [20, 100], [300, 100], [300, 0], [320, 0])],
      [b, line([200, 0], [220, 0], [220, 100], [500, 100], [500, 0], [520, 0])],
    ]);
    separateLanes([a, b], routes, [new Rect(0, 104, 600, 40)]);
    const moved = [a, b].filter((e) => ys(routes.get(e)!)[2] !== 100);
    expect(moved.length).toBe(1);
    expect(ys(routes.get(moved[0]!)!)[2]).toBe(100 - PITCH);
  });

  it("an exact bus may share a line but a partial one may not", () => {
    const [s1, s2, t1, t2] = [node(), node(), node(), node()];
    const e1 = edge(s1, t1);
    const e2 = edge(s2, t2);
    const full = new Set([linkKey(s1, t1), linkKey(s2, t2), linkKey(s1, t2), linkKey(s2, t1)]);
    const partial = new Set([linkKey(s1, t1), linkKey(s2, t2)]);
    expect(mayShareALine(e1, e2, full)).toBe(true);
    expect(mayShareALine(e1, e2, partial)).toBe(false);
  });

  it("opposite edges between one pair are two straight lines", () => {
    const d = new FakeDiagram();
    const a = d.shape("A", 120, 60).at(60, 80);
    const b = d.shape("B", 120, 60).at(310, 80);
    const c = d.shape("C", 120, 60).at(560, 80);
    d.connect(a, b, { label: "Request" });
    d.connect(b, a, { label: "Accept" });
    d.connect(b, c);
    d.solve();
    const there = d.routes.get(d.edges[0]!)!;
    const back = d.routes.get(d.edges[1]!)!;
    expect(there.points.length).toBe(2);
    expect(back.points.length).toBe(2);
    expect(there.points[0]!.y).toBe(there.points[1]!.y);
    expect(there.points[0]!.y).not.toBe(back.points[0]!.y);
  });

  it("facing end segments keep their ends on the node sides", () => {
    const d = new FakeDiagram();
    const a = d.shape("A", 120, 60).at(60, 80);
    const b = d.shape("B", 120, 60).at(310, 80);
    const up = d.shape("Up", 120, 60).at(310, 240);
    const far = d.shape("Far", 120, 60).at(60, 400);
    d.connect(a, up);
    d.connect(b, far);
    d.solve();
    for (const e of d.edges) {
      const p = d.routes.get(e)!;
      const sb = e.source.bounds;
      const tb = e.target.bounds;
      const f = p.points[0]!;
      const l = p.points.at(-1)!;
      expect(sb.left <= f.x && f.x <= sb.right && sb.top <= f.y && f.y <= sb.bottom).toBe(true);
      expect(tb.left <= l.x && l.x <= tb.right && tb.top <= l.y && l.y <= tb.bottom).toBe(true);
    }
  });
});

describe("badges (test_badge_placement.py)", () => {
  const edge = (label: string): Edge => new Edge(new Shape("a", "a", 10, 10), new Shape("b", "b", 10, 10), { label });
  const line = (...pts: Array<[number, number]>): RoutedPath => new RoutedPath(PathKind.POLYLINE, pts.map(([x, y]) => new Point(x, y)));

  it("a clear badge stays at the midpoint", () => {
    const e = edge("MQTT");
    placeBadges([e], new Map([[e, line([0, 0], [200, 0])]]), []);
    expect(e.labelAnchor!.equals(new Point(100, 0))).toBe(true);
    expect(e.labelWrap).toBeNull();
    expect(e.labelOwner).toBeNull();
  });

  it("slides off a node", () => {
    const e = edge("MQTT");
    const path = line([0, 0], [400, 0]);
    const node = new Rect(170, -30, 60, 60);
    placeBadges([e], new Map([[e, path]]), [node]);
    const r = edgeBadgeRect(e, path)!;
    expect(r.right <= node.left || r.left >= node.right).toBe(true);
    expect(e.labelAnchor!.y).toBe(0);
  });

  it("slides off a crossing line", () => {
    const e = edge("MQTT");
    const other = edge("");
    const path = line([0, 0], [400, 0]);
    placeBadges([e, other], new Map([[e, path], [other, line([200, -100], [200, 100])]]), []);
    const r = edgeBadgeRect(e, path)!;
    expect(r.left < 200 && 200 < r.right).toBe(false);
  });

  it("two badges do not overlap", () => {
    const a = edge("Alpha");
    const b = edge("Beta");
    const routes = new Map([[a, line([0, 0], [300, 0])], [b, line([0, 6], [300, 6])]]);
    placeBadges([a, b], routes, []);
    const ra = edgeBadgeRect(a, routes.get(a)!)!;
    const rb = edgeBadgeRect(b, routes.get(b)!)!;
    expect(ra.right <= rb.left || rb.right <= ra.left || ra.bottom <= rb.top || rb.bottom <= ra.top).toBe(true);
  });

  it("a long label in a short gap is wrapped", () => {
    const e = edge("Upload Police Report & Photos");
    const path = line([120, 30], [250, 30]);
    placeBadges([e], new Map([[e, path]]), [new Rect(0, 0, 120, 60), new Rect(250, 0, 120, 60)]);
    const r = edgeBadgeRect(e, path)!;
    expect(e.labelWrap).not.toBeNull();
    expect(r.left >= 120 && r.right <= 250).toBe(true);
  });

  it("the same label on a shared trunk gets one badge; different labels keep their own", () => {
    const a = edge("ECMP");
    const b = edge("ECMP");
    const routes = new Map([[a, line([0, 0], [200, 0])], [b, line([0, 0], [200, 0], [200, 80])]]);
    placeBadges([a, b], routes, []);
    expect(b.labelOwner).toBe(a);
    expect(edgeBadgeRect(b, routes.get(b)!)).toBeNull();
    expect(edgeBadgeRect(a, routes.get(a)!)).not.toBeNull();
    const c = edge("ECMP");
    const d = edge("BGP");
    placeBadges([c, d], new Map([[c, line([0, 0], [200, 0])], [d, line([0, 0], [200, 0], [200, 80])]]), []);
    expect(c.labelOwner).toBeNull();
    expect(d.labelOwner).toBeNull();
  });

  it("re-placing resets previous choices", () => {
    const e = edge("Upload Police Report & Photos");
    placeBadges([e], new Map([[e, line([120, 30], [250, 30])]]), [new Rect(0, 0, 120, 60), new Rect(250, 0, 120, 60)]);
    placeBadges([e], new Map([[e, line([0, 0], [600, 0])]]), []);
    expect(e.labelWrap).toBeNull();
    expect(e.labelAnchor!.equals(new Point(300, 0))).toBe(true);
  });

  it("a badge sits beside its line when the line is shared end to end", () => {
    const e = edge("Alpha");
    const other = edge("Beta");
    const path = line([0, 0], [120, 0]);
    placeBadges([other, e], new Map([[e, path], [other, line([0, 0], [120, 0])]]), []);
    const r = edgeBadgeRect(e, path)!;
    expect(r.bottom < 0 || r.top > 0).toBe(true);
  });
});

describe("sidecar (test_layout_sidecar.py)", () => {
  const build = (entries: Map<string, [number, number]> | null = null): FakeDiagram => {
    const d = new FakeDiagram({ layout: "auto" });
    let broker: any;
    d.group("Cloud", {}, undefined, () => {
      broker = d.shape("Broker", 130, 60);
      const db = d.shape("DB", 130, 60, {}, "tsdb");
      d.connect(broker, db);
    });
    const edge = d.shape("Edge", 130, 60);
    d.connect(edge, broker);
    d.layoutEntries = entries;
    d.solve();
    return d;
  };
  const positions = (d: FakeDiagram): Map<string, [number, number]> =>
    new Map(d.allElements().map((e) => [elementKey(e), [e.bounds.x, e.bounds.y] as [number, number]]));

  it("keys are label paths unless the id was explicit", () => {
    expect([...positions(build()).keys()].sort()).toEqual(["Cloud", "Cloud/Broker", "Edge", "tsdb"]);
  });

  it("export format is stable and round-trips", () => {
    const d = build();
    const text = layoutText(d.allElements());
    const data = JSON.parse(text);
    expect(data.version).toBe(1);
    expect(Object.keys(data.positions)).toEqual([...Object.keys(data.positions)].sort());
    expect(text.endsWith("}\n") && text.includes('\n  "positions"')).toBe(true);
    expect(positions(build(parseLayoutText(text)))).toEqual(positions(d));
  });

  it("editing a shape entry moves that shape; a group entry moves the whole group", () => {
    const before = positions(build());
    const base = parseLayoutText(layoutText(build().allElements()));
    base.set("Edge", [700, 500]);
    expect(positions(build(base)).get("Edge")).toEqual([700, 500]);
    const g = parseLayoutText(layoutText(build().allElements()));
    const [gx, gy] = before.get("Cloud")!;
    g.set("Cloud", [gx + 100, gy + 50]);
    const after = positions(build(g));
    for (const k of ["Cloud", "Cloud/Broker", "tsdb"]) {
      expect(after.get(k)).toEqual([before.get(k)![0] + 100, before.get(k)![1] + 50]);
    }
    expect(after.get("Edge")).toEqual(before.get("Edge"));
  });

  it("a stale entry warns", () => {
    const { messages } = warnings(() => build(parseLayoutText(JSON.stringify({ version: 1, positions: { Gone: { x: 1, y: 2 } } }))));
    expect(messages).toEqual(["stale layout entry: 'Gone' matches no element"]);
  });

  it("malformed files name the problem", () => {
    expect(() => parseLayoutText("{not json", "f")).toThrow(/invalid JSON/);
    expect(() => parseLayoutText('{"version": 2, "positions": {}}', "f")).toThrow(/version/);
    expect(() => parseLayoutText('{"version": 1, "positions": {"Edge": {"x": "a", "y": 1}}}', "f")).toThrow(/Edge/);
  });

  it("duplicate keys block export; an ambiguous entry throws", () => {
    const d = new FakeDiagram({ layout: "auto" });
    d.shape("Server", 130, 60);
    d.shape("Server", 130, 60);
    d.solve();
    expect(() => layoutText(d.allElements())).toThrow(/'Server'.*id=/);
    expect(() => applyEntries(d.allElements(), new Map([["Server", [1, 2]]]))).toThrow(ValueError);
  });

  it("LayoutWarning is an Error subclass", () => {
    expect(new LayoutWarning("x")).toBeInstanceOf(Error);
  });
});
