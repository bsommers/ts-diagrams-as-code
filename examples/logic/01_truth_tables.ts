/**
 * Truth tables of four two-input Boolean functions.
 *
 * Every output column is computed by the script from the function itself, so the
 * tables cannot disagree with the formulas printed above them. Rows with output 1
 * are shaded, which makes the shape of each function visible at a glance: AND has
 * one such row, NAND is its complement, OR has three and XOR has the two rows in
 * which the inputs differ.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CELL_W, CELL_H] = [46.0, 30.0];
const GAP = 46.0;
const TOP = 90.0;
const LEFT = 40.0;
const FUNCTIONS: [string, string, (a: number, b: number) => number][] = [
  ["AND", "$A \\land B$", (a, b) => a & b],
  ["OR", "$A \\lor B$", (a, b) => a | b],
  ["XOR", "$A \\oplus B$", (a, b) => a ^ b],
  ["NAND", "$\\neg(A \\land B)$", (a, b) => 1 - (a & b)],
];
const HEAD = new Style({ fill: "#D9DCE3", strokeWidth: 1.4, fontSize: 14 });
const ZERO = new Style({ fill: "#FFFFFF", strokeWidth: 1.0, fontSize: 14 });
const ONE = new Style({ fill: "#BFD3EC", strokeWidth: 1.0, fontSize: 14, textColor: "#000000" });
const OUT_HEAD = new Style({ fill: "#B9BDC9", strokeWidth: 1.4, fontSize: 14 });

function rect(x: number, y: number, w: number, h: number): [number, number][] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

export function diagram(): Diagram {
  const rows: [number, number][] = [[0, 0], [0, 1], [1, 0], [1, 1]];
  const tableW = 3 * CELL_W;
  return Diagram.run("Truth tables", { theme: "paper" }, (diag) => {
    FUNCTIONS.forEach(([name, formula, fn], k) => {
      const x0 = LEFT + k * (tableW + GAP);
      diag.text(`**${name}**`, { size: 16, align: "center" }).at(x0 + tableW / 2, TOP - 50, "center");
      diag.text(formula, { size: 14, align: "center" }).at(x0 + tableW / 2, TOP - 28, "center");
      ["$A$", "$B$", "$Y$"].forEach((head, j) => {
        diag.polygon(rect(x0 + j * CELL_W, TOP, CELL_W, CELL_H), head, { style: j === 2 ? OUT_HEAD : HEAD });
      });
      rows.forEach(([a, b], i) => {
        const y = fn(a, b);
        const y0 = TOP + CELL_H * (i + 1);
        [a, b, y].forEach((value, j) => {
          const style = y && j === 2 ? ONE : ZERO;
          diag.polygon(rect(x0 + j * CELL_W, y0, CELL_W, CELL_H), String(value), { style });
        });
      });
      const ones = rows.reduce((acc, [a, b]) => acc + fn(a, b), 0);
      diag
        .text(`${ones} of 4 rows are 1`, { size: 11, font: "serif", italic: true, align: "center" })
        .at(x0 + tableW / 2, TOP + CELL_H * 5 + 12, "top_center");
    });
    const bottom = TOP + CELL_H * 5 + 40;
    diag
      .text(
        "Inputs $A$ and $B$ run through all four combinations in binary order. " +
          "NAND is the output column of AND inverted; XOR is 1 exactly when the inputs differ.",
        { size: 12, font: "serif", italic: true, maxWidth: 4 * tableW + 3 * GAP, align: "center" },
      )
      .at(LEFT, bottom);
    diag.caption(
      "**Figure 1:** Truth tables of AND, OR, XOR and NAND, with the rows whose output is 1 shaded",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
