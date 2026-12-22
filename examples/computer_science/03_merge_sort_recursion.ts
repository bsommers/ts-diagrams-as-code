/**
 * Merge sort on eight keys, drawn as its divide-and-merge recursion.
 *
 * The upper half splits the array in two until every piece holds one key; the
 * lower half merges sorted pieces back up, two at a time. Every merge level
 * touches all $n$ keys once, and there are $\log_2 n$ of them, which is where
 * $T(n) = 2T(n/2) + \Theta(n) = \Theta(n \log n)$ comes from. The rows are
 * computed by actually running the algorithm on the input.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DATA = [38, 27, 43, 3, 9, 82, 10, 5];
const [CELL_W, CELL_H] = [30.0, 28.0];
const [X0, SLOT, TOP, PITCH] = [150.0, 60.0, 80.0, 70.0];
const SPLIT = new Style({ fill: "#FFFFFF", fontSize: 13 });
const LEAF = new Style({ fill: "#E9E9EC", fontSize: 13 });
const MERGED = new Style({ fill: "#DCE6F2", fontSize: 13 });
const FRAME = new Style({ fill: "none", strokeWidth: 1.6 });
const DIVIDE = { routing: "direct", width: 0.9, color: "#777777", head: "open", arrowSize: 0.8 };
const MERGE = { routing: "direct", width: 1.3, arrowSize: 0.8 };

type Range = [number, number];

/** Index ranges [lo, hi) at each depth of the recursion, top-down. */
function splitRows(n: number): Range[][] {
  const rows: Range[][] = [];
  let current: Range[] = [[0, n]];
  for (;;) {
    rows.push(current);
    if (current.every(([lo, hi]) => hi - lo === 1)) return rows;
    const next: Range[] = [];
    for (const [lo, hi] of current) {
      if (hi - lo > 1) next.push([lo, Math.floor((lo + hi) / 2)], [Math.floor((lo + hi) / 2), hi]);
      else next.push([lo, hi]);
    }
    current = next;
  }
}

export function diagram(): Diagram {
  const n = DATA.length;
  const down = splitRows(n);
  const depth = down.length - 1; // log2 n
  return Diagram.run("Merge sort recursion on eight keys", { theme: "paper" }, (diag) => {
    const centre = (lo: number, hi: number): number => X0 + SLOT * ((lo + hi - 1) / 2);

    const array = (values: number[], lo: number, hi: number, y: number, style: Style): Shape => {
      const width = CELL_W * values.length;
      const frame = diag.shape("", { width, height: CELL_H, style: FRAME, fitLabel: false }).at(centre(lo, hi), y, "top_center") as Shape;
      values.forEach((value, k) => {
        diag.shape(String(value), { width: CELL_W, height: CELL_H, style, fitLabel: false }).inside(frame, "top_left", k * CELL_W, 0);
      });
      return frame;
    };

    const boxes = new Map<string, Shape>();
    const key = (row: number, lo: number, hi: number): string => `${row},${lo},${hi}`;
    down.forEach((ranges, row) => {
      const style = row === depth ? LEAF : SPLIT;
      for (const [lo, hi] of ranges) {
        boxes.set(key(row, lo, hi), array(DATA.slice(lo, hi), lo, hi, TOP + row * PITCH, style));
        if (row) {
          const parent = down[row - 1]!.find((r) => r[0] <= lo && hi <= r[1])!;
          diag.connect(boxes.get(key(row - 1, parent[0], parent[1]))!.anchor("bottom", 0.5), boxes.get(key(row, lo, hi))!.anchor("top", 0.5), DIVIDE);
        }
      }
    });

    // Merge back up: the same ranges in reverse, now sorted.
    [...down.slice(0, -1)].reverse().forEach((ranges, i) => {
      const step = i + 1;
      const row = depth + step;
      for (const [lo, hi] of ranges) {
        const box = array([...DATA.slice(lo, hi)].sort((a, b) => a - b), lo, hi, TOP + row * PITCH, MERGED);
        const mid = Math.floor((lo + hi) / 2);
        for (const part of [[lo, mid], [mid, hi]] as Range[]) {
          diag.connect(boxes.get(key(row - 1, part[0], part[1]))!.anchor("bottom", 0.5), box.anchor("top", 0.5), MERGE);
        }
        boxes.set(key(row, lo, hi), box);
      }
    });

    // Braces for the two phases, and the cost of each merge level.
    diag
      .bracket("**divide**\n$\\mathrm{log}_2 n$ levels\nof splitting", { side: "left" })
      .spanning(boxes.get(key(0, 0, n))!, boxes.get(key(depth - 1, 0, 2))!, 22);
    diag
      .bracket("**merge**\n$\\mathrm{log}_2 n$ levels\nof merging", { side: "left" })
      .spanning(boxes.get(key(depth + 1, 0, 2))!, boxes.get(key(2 * depth, 0, n))!, 22);
    const right = X0 + SLOT * (n - 1) + 40;
    diag.text("**work per level**", { size: 12 }).at(right, TOP + (depth + 1) * PITCH - 26, "bottom_left");
    for (let step = 1; step <= depth; step++) {
      const row = depth + step;
      const pieces = n >> step;
      diag.text(`$${pieces} \\times ${Math.floor(n / pieces)} = n$ keys moved`, { size: 12 }).at(right, TOP + row * PITCH + CELL_H / 2, "left_center");
    }
    diag
      .text("$T(n) = 2\\,T(n/2) + cn$\n" + "$= cn \\cdot \\mathrm{log}_2 n + n\\,T(1)$\n" + "$= \\Theta(n \\log n)$", { size: 14 })
      .at(right, TOP + PITCH * 0.3);
    diag.text("input", { size: 11, italic: true, color: "#555555" }).at(centre(0, n) + (CELL_W * n) / 2 + 10, TOP + CELL_H / 2, "left_center");
    diag
      .text("base case: $n = 1$", { size: 11, italic: true, color: "#555555" })
      .at(centre(0, n) + (SLOT * n) / 2 + 10, TOP + depth * PITCH + CELL_H / 2, "left_center");
    diag.caption(
      "**Figure 3:** Merge sort splits $n = 8$ keys over $\\mathrm{log}_2 n = 3$ levels and merges them back " + "in $\\Theta(n)$ per level",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
