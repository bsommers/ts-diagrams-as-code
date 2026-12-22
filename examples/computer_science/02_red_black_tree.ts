/**
 * A red-black tree of ten keys, with its NIL leaves drawn.
 *
 * The keys are in binary-search-tree order (every left subtree smaller, every
 * right subtree larger), and the colouring satisfies the red-black invariants:
 * the root and the NIL leaves are black, no red node has a red child, and every
 * path from the root to a NIL leaf passes the same number of black nodes. One
 * such path is drawn heavy. The horizontal position of each node is its rank in
 * an in-order walk, so the picture reads left to right as the sorted sequence.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Nil = ["NIL", number | null, string | null];
type Item = number | Nil;

// key -> (colour, left child, right child); null is a NIL leaf.
const TREE: Record<number, [string, number | null, number | null]> = {
  13: ["B", 8, 17],
  8: ["R", 1, 11],
  17: ["R", 15, 25],
  1: ["B", null, 6],
  11: ["B", null, null],
  15: ["B", null, null],
  25: ["B", 22, 27],
  6: ["R", null, null],
  22: ["R", null, null],
  27: ["R", null, null],
};
const ROOT = 13;
const HIGHLIGHT = [13, 17, 25, 22]; // a root-to-NIL path; the NIL is 22's left leaf
const [X0, STEP, TOP, LEVEL] = [70.0, 42.0, 70.0, 82.0];
const D = 44.0; // node diameter
const RED = new Style({ radius: D / 2, fill: "#C62828", stroke: "#7F1414", textColor: "#FFFFFF", fontSize: 15 });
const BLACK = new Style({ radius: D / 2, fill: "#1A1A1A", stroke: "#000000", textColor: "#FFFFFF", fontSize: 15 });
const NIL = new Style({ fill: "#1A1A1A", stroke: "#000000", textColor: "#FFFFFF", fontSize: 9 });
const LINE = { routing: "direct", arrowHead: false, width: 1.0 };
const HEAVY = { routing: "direct", arrowHead: false, width: 3.0 };

const id = (item: Item | null): string => JSON.stringify(item);

/** (item, depth, parent) in in-order, NIL leaves included as ('NIL', parent, side). */
function inorderSlots(): [Item, number, number | null][] {
  const out: [Item, number, number | null][] = [];
  const walk = (key: number | null, depth: number, parent: number | null, side: string | null): void => {
    if (key === null) {
      out.push([["NIL", parent, side], depth, parent]);
      return;
    }
    const [, left, right] = TREE[key]!;
    walk(left, depth + 1, key, "L");
    out.push([key, depth, parent]);
    walk(right, depth + 1, key, "R");
  };
  walk(ROOT, 0, null, null);
  return out;
}

export function diagram(): Diagram {
  const slots = inorderSlots();
  const keys = slots.map(([item]) => item).filter((item): item is number => typeof item === "number");
  if (!keys.every((k, i) => i === 0 || keys[i - 1]! <= k)) throw new Error("the tree must be a valid BST");
  return Diagram.run("Red-black tree with NIL leaves", { theme: "paper" }, (diag) => {
    const nodes = new Map<string, Shape>();
    slots.forEach(([item, depth], index) => {
      const [x, y] = [X0 + index * STEP, TOP + depth * LEVEL];
      if (typeof item !== "number") {
        nodes.set(id(item), diag.shape("NIL", { width: 30, height: 18, style: NIL }).at(x, y - 10, "center") as Shape);
      } else {
        const colour = TREE[item]![0];
        nodes.set(id(item), diag.shape(String(item), { width: D, height: D, style: colour === "R" ? RED : BLACK }).at(x, y, "center") as Shape);
      }
    });

    const heavyPairs = new Set<string>();
    for (let i = 0; i + 1 < HIGHLIGHT.length; i++) heavyPairs.add(`${HIGHLIGHT[i]}|${id(HIGHLIGHT[i + 1]!)}`);
    heavyPairs.add(`22|${id(["NIL", 22, "L"])}`);
    for (const [item, , parent] of slots) {
      if (parent === null) continue;
      const child = nodes.get(id(item))!;
      const options = heavyPairs.has(`${parent}|${id(item)}`) ? HEAVY : LINE;
      diag.connect(nodes.get(id(parent))!.anchor("bottom", 0.5), child.anchor("top", 0.5), options);
    }

    const right = X0 + (slots.length - 1) * STEP;
    diag
      .text(
        "**Invariants**\n" +
          "1. Every node is red or black.\n" +
          "2. The root and every NIL leaf are black.\n" +
          "3. A red node has two black children.\n" +
          "4. All root-to-NIL paths pass the same\nnumber of black nodes: black-height\n" +
          "$bh(13) = 2$ (heavy path: 13, 17, 25, 22, NIL).",
        { size: 12 },
      )
      .at(right - 250, TOP - 30);
    diag
      .text(
        "With $n$ keys the height is at most $2\\,\\mathrm{log}_2 (n + 1)$, so\n" +
          "search, insert and delete run in $O(\\log n)$; insert needs\n" +
          "at most 2 rotations, delete at most 3.",
        { size: 12, font: "serif", italic: true },
      )
      .at(X0 - 20, TOP + 4 * LEVEL + 20);
    diag
      .text("in-order walk: $1 < 6 < 8 < 11 < 13 < 15 < 17 < 22 < 25 < 27$", { size: 12, color: "#555555" })
      .at(right + 20, TOP + 4 * LEVEL + 20, "top_right");
    diag.caption("**Figure 2:** A valid red-black tree; node positions follow the in-order rank of the keys", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
