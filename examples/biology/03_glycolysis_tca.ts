/** Glycolysis and the TCA cycle (see the Python script for the narrative). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { pyCos, pyHypot, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [RED, BLUE, GREEN] = ["#B03A3A", "#2F5FA8", "#2E6B3F"];
const SUGAR = new Style({ fill: "#F4E9C8", stroke: INK, strokeWidth: 1.4, radius: 6 });
const ACID = new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.4, radius: 6 });
const HEAD = new Style({ fill: "#1F2F57", stroke: INK, strokeWidth: 1.0, textColor: "#FFFFFF" });
const CELL = new Style({ fill: "#FFFFFF", stroke: "#8A93A8", strokeWidth: 1.0 });
const TOTAL = new Style({ fill: "#E9F2E1", stroke: "#8A93A8", strokeWidth: 1.0 });

// (box label, enzyme, tally text, tally colour) for the arrow leaving each box.
const GLYCOLYSIS: [string, string, string, string][] = [
  ["Glucose", "hexokinase", "-1 ATP", RED],
  ["Glucose 6-phosphate", "phosphoglucose isomerase", "", RED],
  ["Fructose 6-phosphate", "phosphofructokinase-1", "-1 ATP", RED],
  ["Fructose 1,6-bisphosphate", "aldolase + triose-P isomerase", "", RED],
  ["2 x Glyceraldehyde 3-P", "GAPDH", "+2 NADH", BLUE],
  ["2 x 1,3-Bisphosphoglycerate", "phosphoglycerate kinase", "+2 ATP", RED],
  ["2 x 3-Phosphoglycerate", "phosphoglycerate mutase", "", RED],
  ["2 x 2-Phosphoglycerate", "enolase (loses H2O)", "", RED],
  ["2 x Phosphoenolpyruvate", "pyruvate kinase", "+2 ATP", RED],
  ["2 x Pyruvate", "pyruvate dehydrogenase", "+2 NADH, 2 CO2", BLUE],
];
const CYCLE = ["Citrate", "Isocitrate", "alpha-Ketoglutarate", "Succinyl-CoA", "Succinate", "Fumarate", "Malate", "Oxaloacetate"];
// Tally on the step leaving each intermediate: (text, colour).
const CYCLE_TALLY: Record<string, [string, string]> = {
  Isocitrate: ["NADH + CO2", BLUE],
  "alpha-Ketoglutarate": ["NADH + CO2", BLUE],
  "Succinyl-CoA": ["GTP (ATP)", RED],
  Succinate: ["FADH2", GREEN],
  Malate: ["NADH", BLUE],
};
const [GX, GY0, GDY] = [170.0, 92.0, 46.0];
const [CX, CY, RX, RY] = [900.0, 300.0, 230.0, 150.0];
const BH = 28.0;

export function diagram(): Diagram {
  return Diagram.run("Glycolysis and the TCA cycle", { theme: "paper" }, (diag) => {
    diag.text("**Glycolysis** (cytosol)", { size: 14 }).at(GX, GY0 - 38, "bottom_center");
    const boxes: Shape[] = [];
    GLYCOLYSIS.forEach(([name], i) => {
      const y = GY0 + i * GDY;
      const style = i < 4 ? SUGAR : ACID;
      boxes.push(diag.shape(name, { width: 190, height: BH, style, fitLabel: false }).at(GX, y, "center"));
    });
    GLYCOLYSIS.forEach(([, enz, tally, colour], i) => {
      const y = GY0 + i * GDY + GDY / 2;
      if (i + 1 < boxes.length) {
        diag.connect(boxes[i], boxes[i + 1], { routing: "direct", width: 1.8, color: INK, head: "stealth" });
      } else {
        return;
      }
      diag.text(enz, { size: 11, color: "#333333" }).at(GX + 108, y, "left_center");
      if (tally) {
        diag.text(`**${tally}**`, { size: 12, color: colour }).at(GX + 290, y, "left_center");
      }
    });
    // The last arrow: pyruvate -> acetyl-CoA.
    const yLast = GY0 + (GLYCOLYSIS.length - 1) * GDY;
    const acetyl = diag
      .shape("2 x Acetyl-CoA", { width: 190, height: BH, style: new Style({ fill: "#F0C4C4", stroke: INK, strokeWidth: 1.4, radius: 6 }), fitLabel: false })
      .at(GX, yLast + 56, "center");
    diag.connect(boxes[boxes.length - 1], acetyl, { routing: "direct", width: 1.8, color: INK, head: "stealth" });
    diag.text("pyruvate dehydrogenase", { size: 11, color: "#333333" }).at(GX + 108, yLast + 28, "left_center");
    diag.text("**+2 NADH, 2 CO2**", { size: 12, color: BLUE }).at(GX + 290, yLast + 28, "left_center");

    // TCA cycle: eight intermediates on an ellipse, clockwise from the upper left.
    diag.text("**TCA cycle** (mitochondrial matrix), runs twice per glucose", { size: 14 }).at(CX, CY - RY - 52, "bottom_center");
    const nodes = new Map<string, Shape>();
    const pos = new Map<string, [number, number, number]>();
    CYCLE.forEach((name, k) => {
      const ang = pyRadians(315 + 45 * k);
      const [x, y] = [CX + RX * pySin(ang), CY - RY * pyCos(ang)];
      pos.set(name, [x, y, ang]);
      nodes.set(name, diag.shape(name, { width: 124, height: BH, style: ACID, fitLabel: false }).at(x, y, "center"));
    });
    CYCLE.forEach((name, k) => {
      const nxt = CYCLE[(k + 1) % CYCLE.length]!;
      diag.connect(nodes.get(name), nodes.get(nxt), { routing: "direct", width: 1.8, color: INK, head: "stealth" });
      if (name in CYCLE_TALLY) {
        const [text, colour] = CYCLE_TALLY[name]!;
        const [x1, y1] = pos.get(name)!;
        const [x2, y2] = pos.get(nxt)!;
        const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
        // Push the tally outward from the middle of the ring.
        const [ux, uy] = [CX - mx, CY - my];
        const n = pyHypot(ux, uy);
        diag.text(`**${text}**`, { size: 12, color: colour }).at(mx - (ux / n) * 46, my - (uy / n) * 46, "center");
      }
    });
    diag.text("per turn:\n3 NADH, 1 FADH2\n1 GTP, 2 CO2", { size: 12, color: "#333333" }).at(CX, CY, "center");

    // Acetyl-CoA joins oxaloacetate at citrate synthase.
    const cit = pos.get("Citrate")!;
    diag.connect(acetyl.anchor("right", 0.5), nodes.get("Citrate")!.anchor("left", 0.25), { routing: "orthogonal", width: 1.8, color: INK, head: "stealth" });
    diag.text("citrate synthase\n(+ oxaloacetate)", { size: 11, color: "#333333" }).at(cit[0] - 66, cit[1] - 26, "bottom_center");

    // Tally table per glucose.
    const [tx0, ty0] = [690.0, 532.0];
    const widths = [210, 70, 70, 70, 70];
    const rows = [
      ["Per glucose", "ATP", "NADH", "FADH2", "CO2"],
      ["Glycolysis (net)", "2", "2", "0", "0"],
      ["Pyruvate to acetyl-CoA", "0", "2", "0", "2"],
      ["TCA cycle (2 turns)", "2", "6", "2", "4"],
      ["Total", "4", "10", "2", "6"],
    ];
    rows.forEach((row, r) => {
      let x = tx0;
      row.forEach((text, c) => {
        const w = widths[c]!;
        const style = r === 0 ? HEAD : r === rows.length - 1 ? TOTAL : CELL;
        const label = r === 0 || r === rows.length - 1 ? `**${text}**` : text;
        diag.shape(label, { width: w, height: 24, style, fitLabel: false }).at(x, ty0 + r * 24, "top_left");
        x += w;
      });
    });
    diag
      .text("Oxidative phosphorylation reoxidises 10 NADH and 2 FADH2: about 25 + 3 ATP, so roughly 32 ATP per glucose.", { size: 11, color: "#333333" })
      .at(tx0, ty0 + 5 * 24 + 8, "top_left");
    diag.caption(
      "**Figure 3:** Glucose to CO2. Glycolysis invests 2 ATP and returns 4, and the TCA cycle turns twice per glucose;\n" +
        "the table counts substrate-level ATP and the reduced carriers NADH and FADH2",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
