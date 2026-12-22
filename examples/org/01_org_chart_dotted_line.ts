/**
 * Example: Org chart with solid-line and dotted-line reports (ORGANISATION domain).
 *
 * Solid lines are the formal reporting line (who writes your review); dashed lines
 * are dotted-line relationships (who sets your professional standards or budget).
 * Positions come from a small leaf-slot tree layout (each management level is one row).
 */
import { Port } from "../../src/connections.js";
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const EXEC = new Style({ fill: "#D9E3F5", stroke: "#2F4B86" });
const VP = new Style({ fill: "#E4F1E8", stroke: "#3C8D53" });
const IC = new Style({ fill: "#FFFFFF", stroke: "#6B7280" });
const DOTTED = "#B8860B";

type Tree = [key: string, label: string, style: Style, children: Tree[]];

/** (key, label, style, children); the tree is laid out by counting leaf slots. */
const TREE: [string, Style, Tree[]] = ["CEO", EXEC, [
  ["CTO", "CTO", EXEC, [
    ["sec", "Head of Security", VP, [["seceng", "Security Engineer", IC, []]]],
    ["eng", "VP Engineering", VP, [
      ["be", "Backend Lead", IC, []],
      ["fe", "Frontend Lead", IC, []],
    ]],
  ]],
  ["CPO", "Chief Product Officer", EXEC, [
    ["pm", "Group Product Manager", VP, []],
    ["design", "Head of Design", VP, [["ux", "UX Researcher", IC, []]]],
  ]],
  ["CFO", "CFO", EXEC, [
    ["fin", "Finance Controller", VP, [["analyst", "FP&A Analyst", IC, []]]],
  ]],
]];
const [SLOT_W, BOX_W, BOX_H, ROW_H] = [168.0, 148.0, 50.0, 110.0];
const [X0, Y0] = [60.0, 90.0];

export function diagram(): Diagram {
  return Diagram.run("Org chart with dotted-line reports", { theme: "paper" }, (diag) => {
    const nodes: Record<string, Shape> = {};
    const edges: [string, string][] = [];
    const nextSlot = [0];

    /** Lay out a subtree; return its centre x. Leaves take consecutive slots. */
    const place = (key: string, label: string, style: Style, kids: Tree[], depth: number): number => {
      let cx: number;
      if (kids.length) {
        const xs = kids.map((k) => place(k[0], k[1], k[2], k[3], depth + 1));
        cx = (xs[0]! + xs[xs.length - 1]!) / 2;
        for (const k of kids) edges.push([key, k[0]]);
      } else {
        cx = X0 + (nextSlot[0]! + 0.5) * SLOT_W;
        nextSlot[0]! += 1;
      }
      nodes[key] = diag.shape(label, { width: BOX_W, height: BOX_H, style }).at(cx - BOX_W / 2, Y0 + depth * ROW_H);
      return cx;
    };

    place("ceo", "CEO", TREE[1], TREE[2], 0);

    for (const [parent, child] of edges) {
      diag.edge({ sourcePort: Port.SOUTH, targetPort: Port.NORTH, arrowHead: false }).connect(nodes[parent], nodes[child]);
    }

    // Dotted-line relationships run sideways between neighbours on one row.
    diag
      .edge("delivery priorities", { style: "dashed", color: DOTTED, sourcePort: Port.EAST, targetPort: Port.WEST, arrowHead: false })
      .connect(nodes["eng"], nodes["pm"]);
    diag
      .edge("craft standards", { style: "dashed", color: DOTTED, sourcePort: Port.EAST, targetPort: Port.WEST, arrowHead: false })
      .connect(nodes["fe"], nodes["ux"]);
    diag.text("Solid line: formal reporting.  Dashed line: dotted-line (functional) relationship.", { size: 12 }).at(X0, 40);
  });
}

runIfMain(import.meta.url, diagram);
