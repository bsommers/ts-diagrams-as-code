/** Edge weights, arrowhead styles and two-way arrows (PRIM-05). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

const HEADS = ["triangle", "stealth", "open", "diamond", "circle", "bar"];

export function diagram(): Diagram {
  return Diagram.run("Edge weights and arrowheads", { theme: "paper" }, (diag) => {
    diag.text("**Arrowheads**").at(60, 40);
    HEADS.forEach((head, row) => {
      const y = 70 + row * 42;
      const a = diag.shape(head, { width: 90, height: 30 }).at(60, y);
      const b = diag.shape("", { width: 40, height: 30 }).at(300, y);
      diag.edge({ head }).connect(a, b);
    });

    diag.text("**Weights and sizes**").at(420, 40);
    const rows: [number, number, string][] = [[0.75, 1.0, "0.75 px"], [1.5, 1.0, "1.5 px"], [3.0, 1.0, "3 px spine"], [1.0, 2.0, "1 px, 2x head"]];
    rows.forEach(([width, size, note], row) => {
      const y = 70 + row * 42;
      const a = diag.shape(note, { width: 110, height: 30 }).at(420, y);
      const b = diag.shape("", { width: 40, height: 30 }).at(680, y);
      diag.edge({ width, arrowSize: size }).connect(a, b);
    });

    const left = diag.shape("request", { width: 110, height: 30 }).at(420, 248);
    const right = diag.shape("", { width: 40, height: 30 }).at(680, 248);
    diag.edge({ twoWay: true, head: "stealth", tail: "stealth", width: 1.5 }).connect(left, right);
    const more = diag.shape("stage 1", { width: 110, height: 30 }).at(420, 290);
    const last = diag.shape("n", { width: 40, height: 30 }).at(680, 290);
    diag.edge({ ellipsis: true, width: 1.0 }).connect(more, last);
    diag.caption("**Figure 5:** Line weights, arrowheads, a two-way arrow and an ellipsis", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
