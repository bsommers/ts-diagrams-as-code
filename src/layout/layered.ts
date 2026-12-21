/**
 * Layered (Sugiyama-style) placement for one scope of a diagram.
 *
 * Ranks follow edge direction, each rank is ordered to reduce crossings, and
 * ranks are spaced evenly. Everything is deterministic: ties break by the
 * node's declaration index, and no unordered set is ever iterated.
 * Only edges between adjacent ranks inform ordering; longer edges still set
 * ranks but get no dummy nodes (v1).
 */
import { ValueError } from "../errors.js";
import { Point, pyStrRepr } from "../geometry.js";
import { pyInt, pySum } from "../py/format.js";
import { LayoutGraph, LayoutNode } from "./base.js";
import type { LayoutEngine } from "./base.js";

export const DIRECTIONS = ["LR", "TB"] as const;

/** Merged edge weights keyed by `(source, target)`, in insertion order. */
type Edges = Map<string, [string, string, number]>;
const ekey = (s: string, t: string): string => `${s}\u0000${t}`;

/** Options of {@link LayeredLayout}. */
export interface LayeredOptions {
  direction?: string;
  rankGap?: number;
  nodeGap?: number;
  sweeps?: number;
}

/** Rank nodes by edge direction and space the ranks along one axis. */
export class LayeredLayout implements LayoutEngine {
  direction: string;
  rankGap: number;
  nodeGap: number;
  sweeps: number;

  constructor(options: LayeredOptions = {}) {
    const direction = options.direction ?? "LR";
    const rankGap = options.rankGap ?? 80.0;
    const nodeGap = options.nodeGap ?? 40.0;
    if (!(DIRECTIONS as readonly string[]).includes(direction)) {
      throw new ValueError(
        `direction must be one of (${DIRECTIONS.map(pyStrRepr).join(", ")}), got ${pyStrRepr(direction)}`,
      );
    }
    if (rankGap < 0 || nodeGap < 0) throw new ValueError("rank_gap and node_gap must be non-negative");
    this.direction = direction;
    this.rankGap = Number(rankGap);
    this.nodeGap = Number(nodeGap);
    this.sweeps = pyInt(options.sweeps ?? 4);
  }

  /** Return the top-left corner of every node in `graph`. */
  arrange(graph: LayoutGraph): Map<string, Point> {
    if (graph.nodes.length === 0) return new Map();
    const index = new Map<string, number>();
    for (const n of graph.nodes) index.set(n.id, n.index);
    const dag = acyclicEdges(graph, index);
    const rank = ranks(dag, index);
    const layers = order(rank, dag, index, this.sweeps);
    const nodes = new Map<string, LayoutNode>();
    for (const n of graph.nodes) nodes.set(n.id, n);
    return this.coordinates(layers, nodes);
  }

  private coordinates(layers: string[][], nodes: Map<string, LayoutNode>): Map<string, Point> {
    const lr = this.direction === "LR";
    const along = (n: LayoutNode): number => (lr ? n.width : n.height);
    const across = (n: LayoutNode): number => (lr ? n.height : n.width);

    const extents = layers.map((layer) => Math.max(...layer.map((i) => along(nodes.get(i)!))));
    const spans = layers.map(
      (layer) => pySum(layer.map((i) => across(nodes.get(i)!))) + this.nodeGap * (layer.length - 1),
    );
    const widest = Math.max(...spans);
    const out = new Map<string, Point>();
    let offset = 0.0;
    layers.forEach((layer, li) => {
      const extent = extents[li]!;
      const span = spans[li]!;
      let cursor = (widest - span) / 2.0;
      for (const nid of layer) {
        const n = nodes.get(nid)!;
        const a = offset + (extent - along(n)) / 2.0;
        out.set(nid, lr ? new Point(a, cursor) : new Point(cursor, a));
        cursor += across(n) + this.nodeGap;
      }
      offset += extent + this.rankGap;
    });
    return out;
  }
}

/** Merge parallel edges, drop self-loops, reverse DFS back edges. */
export function acyclicEdges(graph: LayoutGraph, index: Map<string, number>): Edges {
  const weights: Edges = new Map();
  for (const e of graph.edges) {
    if (e.source === e.target || !index.has(e.source) || !index.has(e.target)) continue;
    const key = ekey(e.source, e.target);
    const hit = weights.get(key);
    if (hit === undefined) weights.set(key, [e.source, e.target, e.weight]);
    else hit[2] += e.weight;
  }

  const succ = new Map<string, string[]>();
  for (const n of index.keys()) succ.set(n, []);
  for (const [s, t] of weights.values()) succ.get(s)!.push(t);
  for (const targets of succ.values()) targets.sort((a, b) => index.get(a)! - index.get(b)!);

  const state = new Map<string, number>(); // 1 = on the DFS stack, 2 = finished
  const back = new Set<string>();
  const roots = [...index.keys()].sort((a, b) => index.get(a)! - index.get(b)!);
  for (const root of roots) {
    if (state.has(root)) continue;
    state.set(root, 1);
    const stack: Array<[string, number]> = [[root, 0]];
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const node = top[0];
      const list = succ.get(node)!;
      const nxt = top[1] < list.length ? list[top[1]++]! : null;
      if (nxt === null) {
        state.set(node, 2);
        stack.pop();
      } else if (state.get(nxt) === 1) {
        back.add(ekey(node, nxt));
      } else if (!state.has(nxt)) {
        state.set(nxt, 1);
        stack.push([nxt, 0]);
      }
    }
  }

  const dag: Edges = new Map();
  for (const [key, [s0, t0, w]] of weights) {
    let s = s0;
    let t = t0;
    if (back.has(key)) [s, t] = [t, s];
    const k = ekey(s, t);
    const hit = dag.get(k);
    if (hit === undefined) dag.set(k, [s, t, w]);
    else hit[2] += w;
  }
  return dag;
}

/** Min-heap of `[index, id]` ordered like Python tuple comparison. */
class Heap {
  private a: Array<[number, string]> = [];

  private static less(x: [number, string], y: [number, string]): boolean {
    return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  }

  get length(): number {
    return this.a.length;
  }

  push(item: [number, string]): void {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!Heap.less(a[i]!, a[p]!)) break;
      [a[i], a[p]] = [a[p]!, a[i]!];
      i = p;
    }
  }

  pop(): [number, string] {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && Heap.less(a[l]!, a[m]!)) m = l;
        if (r < a.length && Heap.less(a[r]!, a[m]!)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m]!, a[i]!];
        i = m;
      }
    }
    return top;
  }
}

/** Longest-path ranking; sources and isolated nodes get rank 0. */
export function ranks(dag: Edges, index: Map<string, number>): Map<string, number> {
  const preds = new Map<string, string[]>();
  const succ = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const n of index.keys()) {
    preds.set(n, []);
    succ.set(n, []);
    indeg.set(n, 0);
  }
  for (const [s, t] of dag.values()) {
    succ.get(s)!.push(t);
    preds.get(t)!.push(s);
    indeg.set(t, indeg.get(t)! + 1);
  }
  const heap = new Heap();
  for (const n of index.keys()) if (indeg.get(n) === 0) heap.push([index.get(n)!, n]);
  const rank = new Map<string, number>();
  while (heap.length > 0) {
    const [, n] = heap.pop();
    let r = 0;
    for (const p of preds.get(n)!) r = Math.max(r, rank.get(p)! + 1);
    rank.set(n, r);
    for (const t of succ.get(n)!) {
      const d = indeg.get(t)! - 1;
      indeg.set(t, d);
      if (d === 0) heap.push([index.get(t)!, t]);
    }
  }
  return rank;
}

type Adj = Array<[string, string, number]>;

/** Barycenter sweeps; a sweep is kept only if it lowers crossings. */
export function order(rank: Map<string, number>, dag: Edges, index: Map<string, number>, sweeps: number): string[][] {
  let maxRank = -Infinity;
  for (const r of rank.values()) maxRank = Math.max(maxRank, r);
  const layers: string[][] = [];
  for (let i = 0; i < maxRank + 1; i++) layers.push([]);
  const byIndex = [...rank.keys()].sort((a, b) => index.get(a)! - index.get(b)!);
  for (const n of byIndex) layers[rank.get(n)!]!.push(n);

  // Augmented edges and virtual nodes for multi-rank edges (Sugiyama dummy vertices)
  const augAdjacent: Adj = [];
  for (const [s, t, w] of dag.values()) if (rank.get(t)! - rank.get(s)! === 1) augAdjacent.push([s, t, w]);
  const virtualNodes = new Set<string>();
  const items = [...dag.values()].sort((a, b) => {
    const ka = index.get(a[0]) ?? 0;
    const kb = index.get(b[0]) ?? 0;
    if (ka !== kb) return ka - kb;
    return (index.get(a[1]) ?? 0) - (index.get(b[1]) ?? 0);
  });
  for (const [s, t, w] of items) {
    const span = rank.get(t)! - rank.get(s)!;
    if (span > 1) {
      let prev = s;
      for (let r = rank.get(s)! + 1; r < rank.get(t)!; r++) {
        const vNid = `__v_${s}_${t}_${r}`;
        virtualNodes.add(vNid);
        layers[r]!.push(vNid);
        augAdjacent.push([prev, vNid, w]);
        prev = vNid;
      }
      augAdjacent.push([prev, t, w]);
    }
  }

  let best = layers.map((l) => [...l]);
  let bestCross = crossings(best, augAdjacent);
  let current = best.map((l) => [...l]);
  for (let i = 0; i < sweeps; i++) {
    sweep(current, augAdjacent, i % 2 === 0);
    const c = crossings(current, augAdjacent);
    if (c < bestCross) {
      best = current.map((l) => [...l]);
      bestCross = c;
    } else {
      current = best.map((l) => [...l]);
    }
  }

  if (virtualNodes.size > 0) return best.map((layer) => layer.filter((nid) => !virtualNodes.has(nid)));
  return best;
}

function sweep(layers: string[][], adjacent: Adj, downward: boolean): void {
  const rs: number[] = [];
  if (downward) for (let r = 1; r < layers.length; r++) rs.push(r);
  else for (let r = layers.length - 2; r >= 0; r--) rs.push(r);
  for (const r of rs) {
    const ref = downward ? layers[r - 1]! : layers[r + 1]!;
    const refPos = new Map<string, number>();
    ref.forEach((n, i) => refPos.set(n, i));
    const mine = layers[r]!;
    const minePos = new Map<string, number>();
    mine.forEach((n, i) => minePos.set(n, i));
    const acc = new Map<string, [number, number]>();
    for (const [s, t, w] of adjacent) {
      const [node, other] = downward ? [t, s] : [s, t];
      if (minePos.has(node) && refPos.has(other)) {
        let a = acc.get(node);
        if (a === undefined) {
          a = [0.0, 0.0];
          acc.set(node, a);
        }
        a[0] += refPos.get(other)! * w;
        a[1] += w;
      }
    }
    const key = (n: string): [number, number] => {
      const a = acc.get(n);
      return [a ? a[0] / a[1] : minePos.get(n)!, minePos.get(n)!];
    };
    layers[r] = [...mine].sort((x, y) => {
      const kx = key(x);
      const ky = key(y);
      if (kx[0] !== ky[0]) return kx[0] < ky[0] ? -1 : 1;
      return kx[1] - ky[1];
    });
  }
}

/** Weighted count of crossing edge pairs between adjacent layers. */
export function crossings(layers: string[][], edges: Array<[string, string, number]>): number {
  const pos = new Map<string, number>();
  const layerOf = new Map<string, number>();
  layers.forEach((layer, r) => {
    layer.forEach((n, i) => {
      pos.set(n, i);
      layerOf.set(n, r);
    });
  });
  let total = 0;
  for (let r = 0; r < layers.length - 1; r++) {
    const spans: Array<[number, number, number]> = [];
    for (const [s, t, w] of edges) if (layerOf.get(s) === r) spans.push([pos.get(s)!, pos.get(t)!, w]);
    for (let i = 0; i < spans.length; i++) {
      const a = spans[i]!;
      for (let j = i + 1; j < spans.length; j++) {
        const b = spans[j]!;
        if ((a[0] - b[0]) * (a[1] - b[1]) < 0) total += a[2] * b[2];
      }
    }
  }
  return total;
}
