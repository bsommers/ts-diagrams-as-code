/**
 * A reduced ordered binary decision diagram built from a truth table.
 *
 * The function $f = x_1 x_2 + x_3$ is given only as its truth table. The script
 * builds the full decision tree in the order $x_1 < x_2 < x_3$ and reduces it by
 * the two standard rules: a node whose two branches lead to the same place is
 * removed, and nodes with identical variable and branches are shared. A dashed
 * edge is the low branch ($x_i = 0$), a solid edge the high branch ($x_i = 1$).
 * The result is checked against the table on all eight assignments.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const VARS = ["x1", "x2", "x3"];

function f(x1: number, x2: number, x3: number): number {
  return (x1 & x2) | x3;
}

type Node = [level: number, low: number, high: number];

/** Return (nodes, root, tree_size); nodes maps id -> (level, low, high), terminals are ids 0 and 1. */
function buildRobdd(table: Map<string, number>): [Map<number, Node>, number, number] {
  const n = VARS.length;
  const nodes = new Map<number, Node>();
  const unique = new Map<string, number>();
  let treeSize = 0;

  const mk = (level: number, prefix: number[]): number => {
    if (level === n) return table.get(prefix.join(","))!;
    treeSize += 1;
    const low = mk(level + 1, [...prefix, 0]);
    const high = mk(level + 1, [...prefix, 1]);
    if (low === high) return low; // rule 1: redundant test
    const key = `${level},${low},${high}`;
    if (!unique.has(key)) {
      // rule 2: share identical nodes
      unique.set(key, nodes.size + 2);
      nodes.set(unique.get(key)!, [level, low, high]);
    }
    return unique.get(key)!;
  };

  const root = mk(0, []);
  return [nodes, root, treeSize];
}

function evaluate(nodes: Map<number, Node>, root: number, bits: number[]): number {
  let node = root;
  while (node > 1) {
    const [level, low, high] = nodes.get(node)!;
    node = bits[level]! ? high : low;
  }
  return node;
}

export function diagram(): Diagram {
  const table = new Map<string, number>();
  const bitsOf = new Map<string, number[]>();
  for (const x1 of [0, 1]) {
    for (const x2 of [0, 1]) {
      for (const x3 of [0, 1]) {
        table.set([x1, x2, x3].join(","), f(x1, x2, x3));
        bitsOf.set([x1, x2, x3].join(","), [x1, x2, x3]);
      }
    }
  }
  const [nodes, root, treeSize] = buildRobdd(table);
  for (const [k, v] of table) {
    if (evaluate(nodes, root, bitsOf.get(k)!) !== v) throw new Error("assertion failed");
  }

  const [ox, top, dy, d] = [480.0, 80.0, 100.0, 90.0];
  const pos = new Map<number, [number, number]>([[root, [ox, top]]]);
  // Place level by level: a child sits to the lower left or upper right of its parent.
  const proposals = new Map<number, number[]>();
  for (let level = 0; level < VARS.length; level++) {
    for (const [nid, [lv, low, high]] of nodes) {
      if (lv !== level) continue;
      const x = pos.get(nid)![0];
      for (const [child, side] of [[low, -1], [high, 1]] as const) {
        if (!proposals.has(child)) proposals.set(child, []);
        proposals.get(child)!.push(x + side * d);
      }
    }
    for (const [child, xs] of proposals) {
      if (!pos.has(child)) {
        const lvl = child > 1 ? nodes.get(child)![0] : VARS.length;
        if (lvl === level + 1 || (child <= 1 && level === VARS.length - 1)) {
          pos.set(child, [xs.reduce((a, b) => a + b, 0) / xs.length, top + lvl * dy]);
        }
      }
    }
  }
  // Terminals reached early (like the 1 of x2) still hang on the bottom row.
  for (const t of [0, 1]) {
    if (proposals.has(t) && !pos.has(t)) {
      const xs = proposals.get(t)!;
      pos.set(t, [xs.reduce((a, b) => a + b, 0) / xs.length, top + VARS.length * dy]);
    }
  }

  return Diagram.run("Binary decision diagram", { theme: "paper" }, (diag) => {
    // Truth table on the left.
    const [tx, ty, cw, ch] = [40.0, 60.0, 46.0, 30.0];
    ["$x_1$", "$x_2$", "$x_3$", "$f$"].forEach((h, j) => {
      diag.polygon(rect(tx + j * cw, ty, cw, ch), h, {
        style: new Style({ fill: j < 3 ? "#D9DCE3" : "#B9BDC9", strokeWidth: 1.3, fontSize: 14 }),
      });
    });
    let i = 0;
    for (const [k, val] of table) {
      [...bitsOf.get(k)!, val].forEach((v, j) => {
        diag.polygon(rect(tx + j * cw, ty + (i + 1) * ch, cw, ch), String(v), {
          style: new Style({ fill: j === 3 && v ? "#BFD3EC" : "#FFFFFF", strokeWidth: 1.0, fontSize: 14 }),
        });
      });
      i += 1;
    }
    diag.text("$f = x_1 x_2 + x_3$", { size: 15 }).at(tx + 2 * cw, ty + 9 * ch + 20, "top_center");

    // Decision nodes and terminals.
    const shapes = new Map<number, Shape>();
    for (const [nid, [lv]] of nodes) {
      const [x, y] = pos.get(nid)!;
      shapes.set(
        nid,
        diag
          .shape(`$x_${lv + 1}$`, { width: 46, height: 46, style: new Style({ radius: 23, fontSize: 15, fill: "#F3F3F3", strokeWidth: 1.6 }) })
          .at(x, y, "center"),
      );
    }
    for (const t of [0, 1]) {
      const [x, y] = pos.get(t)!;
      shapes.set(
        t,
        diag
          .shape(String(t), { width: 40, height: 40, style: new Style({ fontSize: 16, strokeWidth: 1.8, fill: t ? "#BFD3EC" : "#FFFFFF" }) })
          .at(x, y, "center"),
      );
    }
    for (const [nid, [, low, high]] of nodes) {
      diag.connect(shapes.get(nid), shapes.get(low), { routing: "direct", style: "dashed", width: 1.3 });
      diag.connect(shapes.get(nid), shapes.get(high), { routing: "direct", width: 1.5 });
    }
    VARS.forEach((name, k) => {
      diag.text(`$${name[0]}_${name[1]}$`, { size: 14, color: "#666666" }).at(ox - 190, top + k * dy, "center");
    });
    diag.text("*terminals*", { size: 12, font: "serif", color: "#666666" }).at(ox - 190, top + VARS.length * dy, "center");

    // Legend.
    const ly = top + VARS.length * dy + 70;
    diag.polyline([[ox - 170, ly], [ox - 120, ly]], { style: new Style({ stroke: "#111111", strokeWidth: 1.5 }), obstacle: false });
    diag.text("high branch, $x_i = 1$", { size: 12 }).at(ox - 110, ly, "left_center");
    diag.polyline([[ox + 60, ly], [ox + 110, ly]], { style: new Style({ stroke: "#111111", strokeWidth: 1.3, dash: "6,4" }), obstacle: false });
    diag.text("low branch, $x_i = 0$", { size: 12 }).at(ox + 120, ly, "left_center");
    diag
      .text(
        `The full decision tree has ${treeSize} internal nodes; removing redundant tests and sharing ` +
          `identical sub-diagrams leaves ${nodes.size}.`,
        { size: 12, font: "serif", italic: true, maxWidth: 700 },
      )
      .at(tx, ly + 34);
    diag.caption("**Figure 7:** Reduced ordered BDD of $f = x_1 x_2 + x_3$, built from its truth table", { smallCaps: true });
  });
}

function rect(x: number, y: number, w: number, h: number): [number, number][] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

runIfMain(import.meta.url, diagram);
