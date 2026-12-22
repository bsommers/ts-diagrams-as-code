/**
 * Dijkstra's algorithm on a weighted digraph, with its run laid out as a table.
 *
 * The graph has six vertices and nine weighted arcs. Heavy arcs form the
 * shortest-path tree from $s$; each vertex shows its final distance $d(v)$.
 * The table beside it is the distance vector after each vertex is taken from
 * the priority queue; the shaded cell is the vertex settled at that step. The
 * distances and the table are computed by running the algorithm in the script.
 */
import { Diagram } from "../../src/diagram.js";
import { pyHypot } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyFormatG } from "../../src/py/format.js";

const VERTICES: Record<string, [number, number]> = {
  s: [90, 220], a: [290, 100], b: [290, 340], c: [510, 100], d: [510, 340], t: [710, 220],
};
const ARCS: [string, string, number][] = [
  ["s", "a", 7], ["s", "b", 2], ["b", "a", 3], ["a", "c", 2], ["b", "c", 8],
  ["b", "d", 5], ["c", "d", 1], ["c", "t", 6], ["d", "t", 2],
];
const D = 62.0;
const NODE = new Style({ radius: D / 2, fontSize: 13 });
const SOURCE = new Style({ radius: D / 2, fontSize: 13, double: 4 });
const TREE = { routing: "direct", width: 2.6, arrowSize: 0.9 };
const OTHER = { routing: "direct", width: 0.9, color: "#888888", style: "dashed", arrowSize: 0.9 };
const [CELL_W, CELL_H] = [42.0, 28.0];
const HEAD = new Style({ fill: "#E4E4E8", fontSize: 12 });
const PLAIN = new Style({ fill: "#FFFFFF", fontSize: 12 });
const SETTLED = new Style({ fill: "#9FA6B8", fontSize: 12 });

/** Final distances, predecessors and the distance vector after each extraction. */
function dijkstra(source: string): [Map<string, number>, Map<string, string>, [string, Map<string, number>][]] {
  const inf = Infinity;
  const dist = new Map<string, number>(Object.keys(VERTICES).map((v) => [v, inf]));
  const pred = new Map<string, string>();
  dist.set(source, 0);
  const heap: [number, string][] = [[0, source]];
  const done = new Set<string>();
  const trace: [string, Map<string, number>][] = [];
  while (heap.length) {
    // heapq.heappop: the smallest (distance, vertex) pair
    let best = 0;
    for (let i = 1; i < heap.length; i++) {
      const [a, b] = [heap[i]!, heap[best]!];
      if (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])) best = i;
    }
    const [du, u] = heap.splice(best, 1)[0]!;
    if (done.has(u)) continue;
    done.add(u);
    for (const [x, y, w] of ARCS) {
      if (x === u && du + w < dist.get(y)!) {
        dist.set(y, du + w);
        pred.set(y, u);
        heap.push([dist.get(y)!, y]);
      }
    }
    trace.push([u, new Map(dist)]);
  }
  return [dist, pred, trace];
}

export function diagram(): Diagram {
  const [dist, pred, trace] = dijkstra("s");
  return Diagram.run("Dijkstra shortest paths on a weighted digraph", { theme: "paper" }, (diag) => {
    const nodes: Record<string, ReturnType<typeof diag.shape>> = {};
    for (const [name, [x, y]] of Object.entries(VERTICES)) {
      const label = `$\\mathbf{${name}}$\n$d = ${pyFormatG(dist.get(name)!)}$`;
      nodes[name] = diag.shape(label, { width: D, height: D, style: name === "s" ? SOURCE : NODE }).at(x, y, "center");
    }

    for (const [u, v, w] of ARCS) {
      const inTree = pred.get(v) === u;
      // Circles are boxes to the router, so end the arcs on the circles by hand.
      const [[x1, y1], [x2, y2]] = [VERTICES[u]!, VERTICES[v]!];
      const length = pyHypot(x2 - x1, y2 - y1);
      const [ux, uy, r] = [(x2 - x1) / length, (y2 - y1) / length, D / 2 + 1];
      diag.connect([x1 + ux * r, y1 + uy * r], [x2 - ux * r, y2 - uy * r], { label: `${w}`, ...(inTree ? TREE : OTHER) });
    }

    // The run, one row per extraction from the queue.
    const [x0, y0] = [820.0, 80.0];
    const order = Object.keys(VERTICES);
    diag.text("**Distance vector after each step**", { size: 13 }).at(x0, y0 - 10, "bottom_left");
    const header = ["step", ...order];
    header.forEach((title, col) => {
      const text = col === 0 ? title : `$d(${title})$`;
      diag
        .shape(text, { width: CELL_W + (col === 0 ? 14 : 0), height: CELL_H, style: HEAD, fitLabel: false })
        .at(x0 + col * CELL_W + (col ? 14 : 0), y0);
    });
    trace.forEach(([settled, vector], i) => {
      const row = i + 1;
      const y = y0 + row * CELL_H;
      diag.shape(`${row}: $${settled}$`, { width: CELL_W + 14, height: CELL_H, style: PLAIN, fitLabel: false }).at(x0, y);
      order.forEach((name, c) => {
        const col = c + 1;
        const value = vector.get(name) === Infinity ? "$\\infty$" : pyFormatG(vector.get(name)!);
        diag
          .shape(value, { width: CELL_W, height: CELL_H, style: name === settled ? SETTLED : PLAIN, fitLabel: false })
          .at(x0 + col * CELL_W + 14, y);
      });
    });

    const bottom = y0 + (trace.length + 1) * CELL_H;
    diag
      .text(
        "**Relaxation** of arc $(u, v)$ with weight $w$:\n" +
          "$d(v) \\leftarrow \\min(d(v),\\; d(u) + w(u, v))$\n\n" +
          "**Cost** with a binary heap: $O((V + E) \\log V)$\n" +
          "with a Fibonacci heap: $O(E + V \\log V)$\n" +
          "Correct only for weights $w \\geq 0$.",
        { size: 12 },
      )
      .at(x0, bottom + 24);
    diag
      .text("heavy: shortest-path tree\ndashed: arcs outside the tree", { size: 11, font: "serif", italic: true, color: "#555555" })
      .at(60, 400);
    diag.caption("**Figure 4:** Single-source shortest paths from $s$; $d(t) = 9$ along " + "$s \\to b \\to d \\to t$", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
