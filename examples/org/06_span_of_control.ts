/**
 * Example: Span of control, flat versus tall (ORGANISATION domain).
 *
 * The same 31 people organised two ways: a flat hierarchy with a span of 5 (three
 * levels) and a tall one with a span of 2 (five levels). Wider spans cut the layers a
 * decision must cross but load each manager with more direct reports.
 */
import { Port } from "../../src/connections.js";
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [SLOT, BW, BH] = [36.0, 26.0, 20.0];
const X0 = 60.0;
const ROOT = new Style({ fill: "#2F4B86", stroke: "#2F4B86" });
const MANAGER = new Style({ fill: "#D9E3F5", stroke: "#2F4B86" });
const WORKER = new Style({ fill: "#FFFFFF", stroke: "#6B7280" });

function drawTree(diag: Diagram, span: number, depth: number, x0: number, y0: number, rowH: number, tag: string): void {
  const nextSlot = [0];
  const placed: [Shape, number][] = []; // (shape, level) in left-to-right order per level

  /** Place a subtree rooted at `level`; return the root's centre x. */
  const place = (level: number): number => {
    let cx: number;
    if (level === depth - 1) {
      cx = x0 + (nextSlot[0]! + 0.5) * SLOT;
      nextSlot[0]! += 1;
    } else {
      const kids = Array.from({ length: span }, () => place(level + 1));
      cx = (kids[0]! + kids[kids.length - 1]!) / 2;
    }
    const style = level === 0 ? ROOT : level === depth - 1 ? WORKER : MANAGER;
    const node = diag.shape("", { width: BW, height: BH, style, id: `${tag}_${placed.length}` }).at(cx - BW / 2, y0 + level * rowH);
    placed.push([node, level]);
    return cx;
  };

  place(0);
  // Edges: the k-th manager on a level owns the k-th block of `span` shapes on the next level.
  const byLevel = new Map<number, Shape[]>();
  for (const [node, level] of placed) {
    if (!byLevel.has(level)) byLevel.set(level, []);
    byLevel.get(level)!.push(node);
  }
  for (let level = 0; level < depth - 1; level++) {
    const children = byLevel.get(level + 1)!;
    byLevel.get(level)!.forEach((node, k) => {
      for (const child of children.slice(k * span, (k + 1) * span)) {
        diag.edge({ sourcePort: Port.SOUTH, targetPort: Port.NORTH, arrowHead: false, clearance: 4 }).connect(node, child);
      }
    });
  }
}

export function diagram(): Diagram {
  const flatW = 25 * SLOT;
  const tallW = 16 * SLOT;
  return Diagram.run("Span of control: flat versus tall", { theme: "paper" }, (diag) => {
    diag.text("**Flat: span of 5, 3 levels**", { size: 15 }).at(X0, 70);
    drawTree(diag, 5, 3, X0, 110, 70, "flat");
    const tallX = X0 + (flatW - tallW) / 2;
    diag.text("**Tall: span of 2, 5 levels**", { size: 15 }).at(X0, 330);
    drawTree(diag, 2, 5, tallX, 370, 62, "tall");

    const sx = X0 + flatW + 50;
    diag
      .text(
        "**Flat**\n31 people\nEvery manager has 5 reports\n" +
          "A decision crosses 2 levels\nManagers: 6 (19%)\nRisk: thin coaching, wide load",
        { size: 13 },
      )
      .at(sx, 110);
    diag
      .text(
        "**Tall**\n31 people\nEvery manager has 2 reports\n" +
          "A decision crosses 4 levels\nManagers: 15 (48%)\nRisk: slow, filtered communication",
        { size: 13 },
      )
      .at(sx, 370);
  });
}

runIfMain(import.meta.url, diagram);
