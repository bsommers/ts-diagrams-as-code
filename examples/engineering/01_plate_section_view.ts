/**
 * A dimensioned plate with a through hole and its half-section A-A.
 *
 * Plan view and section view are scaled from the same millimetre dimensions
 * (2.5 px per mm). The section cuts through the hole centre, so the hatched
 * metal is split by the 30 mm bore; hatching is clipped to the cut faces.
 */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const K = 2.5; // px per mm
const [W, H, T, D] = [120.0, 80.0, 20.0, 30.0]; // plate width, height, thickness, bore diameter (mm)

export function diagram(): Diagram {
  const [x0, y0] = [120.0, 130.0]; // plan view top-left
  const [pw, ph] = [W * K, H * K];
  const [cx, cy] = [x0 + pw / 2, y0 + ph / 2];
  const r = (D * K) / 2;
  const plan: Pt[] = [[x0, y0], [x0 + pw, y0], [x0 + pw, y0 + ph], [x0, y0 + ph]];
  const sx = 640.0; // section view left edge
  const sw = T * K;
  const top: Pt[] = [[sx, y0], [sx + sw, y0], [sx + sw, cy - r], [sx, cy - r]];
  const bot: Pt[] = [[sx, cy + r], [sx + sw, cy + r], [sx + sw, y0 + ph], [sx, y0 + ph]];

  return Diagram.run("Plate with bore, section A-A", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 13 });
    // Plan view.
    k.outline(plan);
    const n = 48;
    const circle: Pt[] = [];
    for (let i = 0; i < n; i++) circle.push([cx + r * pyCos((2 * Math.PI * i) / n), cy + r * pySin((2 * Math.PI * i) / n)]);
    k.outline(circle, { width: 2.0 });
    k.centerline([cx, y0 - 14], [cx, y0 + ph + 14]);
    k.centerline([x0 - 14, cy], [x0 + pw + 14, cy]);
    k.sectionArrows([cx + 50, y0 - 26], [cx + 50, y0 + ph + 26], "A", { direction: 1, length: 26 });
    k.dimension([x0, y0 + ph], [x0 + pw, y0 + ph], "$120$", { offset: 56 });
    k.dimension([x0, y0 + ph], [x0, y0], "$80$", { offset: 46, side: -1 });
    k.radiusDim([cx, cy], r, 135, { text: "$\\emptyset 30$", diameter: true, overshoot: 38 });

    // Section A-A.
    for (const poly of [top, bot]) {
      k.outline(poly);
      k.hatch(poly, { angle: 45, gap: 7 });
    }
    k.centerline([sx - 14, cy], [sx + sw + 14, cy]);
    k.dimension([sx, y0 + ph], [sx + sw, y0 + ph], "$20$", { offset: 56 });
    k.dimension([sx + sw, cy - r], [sx + sw, cy + r], "", { offset: 50, side: -1 });
    diag.text("$\\emptyset 30$", { size: 13 }).at(sx + sw + 58, cy, "left_center");
    diag.text("**SECTION A-A**", { size: 15 }).at(sx + sw / 2, y0 - 66, "center");
    diag.text("**PLAN VIEW**", { size: 15 }).at(cx, y0 - 66, "center");
    diag.text("Dimensions in mm. Material: mild steel plate, 20 mm thick.", { size: 12 }).at(x0, y0 + ph + 96, "left_center");
    diag.caption("**Figure 1:** Dimensioned plate with a through bore and hatched half-section A-A", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
