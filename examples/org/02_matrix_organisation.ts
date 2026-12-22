/**
 * Example: Matrix organisation (ORGANISATION domain).
 *
 * Functions run down the rows and product lines across the columns. Each specialist
 * sits in a cell and has two bosses: a solid line to the functional head (craft,
 * career, pay) and a dashed line to the product lead (priorities, day-to-day work).
 */
import { Port } from "../../src/connections.js";
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const FUNCTIONS = ["Engineering", "Design", "Data Science", "Marketing"];
const PRODUCTS = ["Payments", "Lending", "Wealth"];
/** headcount per (function, product) cell. */
const HEADCOUNT = [
  [14, 9, 6],
  [4, 3, 2],
  [3, 5, 4],
  [2, 3, 3],
];
const HEAD = new Style({ fill: "#D9E3F5", stroke: "#2F4B86" });
const LEAD = new Style({ fill: "#F8E6C8", stroke: "#B8860B" });
const CELL = new Style({ fill: "#FFFFFF", stroke: "#6B7280" });
const FOCUS = new Style({ fill: "#E4F1E8", stroke: "#3C8D53", strokeWidth: 2.5 });
const [CW, CH, GX, GY] = [150.0, 62.0, 40.0, 22.0];
const [X0, Y0] = [60.0, 230.0];
const HGAP = 130.0; // room for the solid line's label
const HEAD_W = 150.0;

export function diagram(): Diagram {
  return Diagram.run("Matrix organisation", { theme: "paper" }, (diag) => {
    const gm = diag
      .shape("General Manager", { width: 180, height: 46, style: HEAD })
      .at(X0 + HEAD_W + HGAP + (3 * CW + 2 * GX) / 2 - 90, 40);
    const leads: Shape[] = [];
    PRODUCTS.forEach((name, j) => {
      const x = X0 + HEAD_W + HGAP + j * (CW + GX);
      const lead = diag.shape(`${name}\nProduct Lead`, { width: CW, height: 52, style: LEAD }).at(x, Y0 - 100);
      leads.push(lead);
      diag.edge({ sourcePort: Port.SOUTH, targetPort: Port.NORTH, arrowHead: false }).connect(gm, lead);
    });

    const heads: Shape[] = [];
    const cells = new Map<string, Shape>();
    FUNCTIONS.forEach((name, i) => {
      const y = Y0 + i * (CH + GY);
      heads.push(diag.shape(`Head of\n${name}`, { width: HEAD_W, height: CH, style: HEAD }).at(X0, y));
      for (let j = 0; j < PRODUCTS.length; j++) {
        const x = X0 + HEAD_W + HGAP + j * (CW + GX);
        const style = i === 0 && j === 0 ? FOCUS : CELL;
        cells.set(`${i},${j}`, diag.shape(`${name.split(/\s+/)[0]}\n${HEADCOUNT[i]![j]} people`, { width: CW, height: CH, style }).at(x, y));
      }
    });

    // One cell shows both bosses; its row and column neighbours are clear of the lines.
    const focus = cells.get("0,0")!;
    diag
      .edge("craft, career, pay", { arrowHead: false, sourcePort: Port.EAST, targetPort: Port.WEST })
      .connect(heads[0], focus);
    diag
      .edge("priorities", { style: "dashed", color: "#B8860B", arrowHead: false, sourcePort: Port.SOUTH, targetPort: Port.NORTH })
      .connect(leads[0], focus);

    diag
      .text(
        "Highlighted cell: an engineer on Payments reports to the Head of Engineering (solid) " +
          "and takes priorities from the Payments lead (dashed).",
        { size: 12 },
      )
      .at(X0, Y0 + 4 * (CH + GY) + 14);
  });
}

runIfMain(import.meta.url, diagram);
