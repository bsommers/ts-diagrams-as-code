/**
 * A stepped shaft with two geometric tolerance (GD&T) feature-control frames.
 *
 * Datum A is the 20 mm journal axis. Frame 1 holds the 30 mm bearing seat to a
 * circular runout of 0.02 mm relative to A; frame 2 holds the shoulder face to
 * a perpendicularity of 0.05 mm relative to A. Axial positions and diameters are
 * drawn at 3 px per mm in the axial direction and 2.4 px per mm radially.
 */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [KX, KR] = [3.0, 2.4];
const STEPS: [number, number][] = [[60.0, 40.0], [90.0, 30.0], [50.0, 20.0]]; // (length mm, diameter mm), left to right

export function diagram(): Diagram {
  const [x0, cy] = [90.0, 300.0];
  const top: Pt[] = [];
  const bot: Pt[] = [];
  let x = x0;
  const xs = [x0];
  for (const [length, dia] of STEPS) {
    const r = (dia * KR) / 2;
    top.push([x, cy - r], [x + length * KX, cy - r]);
    bot.push([x, cy + r], [x + length * KX, cy + r]);
    x += length * KX;
    xs.push(x);
  }
  const outline = [...top, ...[...bot].reverse()];
  const [r1, r2, r3] = STEPS.map((s) => (s[1] * KR) / 2) as [number, number, number];
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  const last = xs[xs.length - 1]!;

  return Diagram.run("Stepped shaft with GD&T", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 13 });
    k.outline(outline, { fill: "#EEF0F4" });
    // Shoulder edges drawn on top of the fill.
    k.centerline([x0 - 20, cy], [last + 20, cy]);

    // Diameter dimensions above, lengths below.
    k.dimension([xs[0]!, cy - r1], [xs[0]!, cy + r1], "", { offset: 34, side: 1 });
    diag.text("$\\emptyset 40$", { size: 13 }).at(xs[0]! - 42, cy, "right_center");
    k.dimension([last, cy - r3], [last, cy + r3], "", { offset: 34, side: -1 });
    diag.text("$\\emptyset 20$", { size: 13 }).at(last + 42, cy, "left_center");
    STEPS.forEach(([length], i) => {
      // `:g` of these whole-number floats prints without a fraction.
      k.dimension([xs[i]!, cy + r1], [xs[i + 1]!, cy + r1], `$${String(length)}$`, { offset: 36 + 22 * (i % 2) + 40 });
    });
    k.dimension([xs[0]!, cy + r1], [last, cy + r1], "$200$", { offset: 150 });

    // Datum A on the journal diameter (below the shaft, triangle + box).
    const ax = xs[2]! + 0.5 * STEPS[2]![0] * KX;
    const tri: Pt[] = [[ax, cy + r3], [ax - 8, cy + r3 + 14], [ax + 8, cy + r3 + 14]];
    diag.polygon(tri, { style: new Style({ fill: "#1F2F57", stroke: "#1F2F57", strokeWidth: 1.0 }), z: 1 });
    diag.path(`M ${f1(ax)} ${f1(cy + r3 + 14)} L ${f1(ax)} ${f1(cy + r3 + 28)}`, { style: new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 1.0 }) });
    k.gdtFrame([ax - 12, cy + r3 + 28], ["A"], { height: 24, cellW: 24 });

    // Frame 1: circular runout of the 30 mm seat relative to A.
    const mid2 = (xs[1]! + xs[2]!) / 2;
    const seat: Pt = [mid2 + 10, cy - r2];
    const [fx, fy] = [mid2 - 20, cy - r1 - 140];
    k.d.path(`M ${f1(seat[0])} ${f1(seat[1])} L ${f1(fx + 60)} ${f1(fy + 24)}`, { style: new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 0.9 }) });
    k.gdtFrame([fx, fy], ["↗", "0.02", "A"], { height: 24, widths: [30, 52, 30] });
    diag.text("circular runout", { size: 12 }).at(fx + 56, fy - 8, "bottom_center");

    // Frame 2: perpendicularity of the 40/30 shoulder face relative to A.
    const sh: Pt = [xs[1]!, cy - (r1 + r2) / 2];
    const [gx, gy] = [xs[0]! - 10, cy - r1 - 140];
    k.d.path(`M ${f1(sh[0])} ${f1(sh[1])} L ${f1(gx + 60)} ${f1(gy + 24)}`, { style: new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 0.9 }) });
    k.gdtFrame([gx, gy], ["⊥", "0.05", "A"], { height: 24, widths: [30, 52, 30] });
    diag.text("perpendicularity", { size: 12 }).at(gx + 56, gy - 8, "bottom_center");

    diag.text("Dimensions in mm. Frames read: symbol, tolerance zone, datum.", { size: 12 }).at(x0, cy + 240, "left_center");
    diag.caption("**Figure 2:** Stepped shaft with two feature-control frames referenced to datum A", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
