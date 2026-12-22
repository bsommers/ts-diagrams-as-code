/** Fits and tolerances (CAD domain): ISO hole-basis fits at 25 mm, clearance through interference. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyRepr as r } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const NOMINAL = 25.0; // mm
const HOLE: [string, number, number] = ["H7", 0, 21]; // lower, upper deviations in um
const FITS: [string, string, [string, number, number], string, string][] = [
  ["Clearance", "H7/g6", ["g6", -20, -7], "#2E6B3F", "#DDEBDF"],
  ["Transition", "H7/k6", ["k6", 2, 15], "#9A6A12", "#F3E8CF"],
  ["Interference", "H7/p6", ["p6", 22, 35], "#9C2F2F", "#F1D9D9"],
];
const UM = 5.0; // px per micrometre
const Y0 = 295.0; // zero line
const INK = "#1F2F57";

/** Python `f"{x:+d}"`. */
const sgn = (n: number): string => (n >= 0 ? `+${n}` : String(n));

const y = (um: number): number => Y0 - um * UM;

function box(x0: number, y0: number, x1: number, y1: number): Pt[] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

export function diagram(): Diagram {
  return Diagram.run("Fits and tolerances", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    FITS.forEach(([kind, name, shaft, col, tint], i) => {
      const cx = 140.0 + i * 330.0;
      const [sname, slo, shi] = shaft;
      const [hl, hu] = [HOLE[1], HOLE[2]];
      // Panel frame, zero line, and the two tolerance zones.
      diag.polygon(box(cx - 140, 40, cx + 150, 490), { style: new Style({ fill: "none", stroke: "#C5CBD8", strokeWidth: 0.8 }), z: -5 });
      diag.text(`${kind} fit  ${name}`, { size: 15, color: col }).at(cx, 66, "center");
      k.d.path(`M ${r(cx - 120)} ${r(Y0)} L ${r(cx + 130)} ${r(Y0)}`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.2 }) });
      diag.text("$0$ = basic size $\\emptyset25$", { size: 11 }).at(cx - 120, Y0 + 14, "left_center");
      diag.polygon(box(cx - 78, y(hu), cx - 18, y(hl)), { style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.8 }) });
      diag.polygon(box(cx + 18, y(shi), cx + 78, y(slo)), { style: new Style({ fill: tint, stroke: col, strokeWidth: 1.8 }) });
      diag.text(`hole ${HOLE[0]}`, { size: 12 }).at(cx - 48, y(hu) - 14, "center");
      diag.text(`shaft ${sname}`, { size: 12, color: col }).at(cx + 48, y(shi) - 14, "center");
      // Limit labels outside the zones.
      diag.text(`$${sgn(hu)}\\,\\mu$m`, { size: 11 }).at(cx - 84, y(hu), "right_center");
      diag.text(`$${sgn(hl)}\\,\\mu$m`.replace("+0", "0"), { size: 11 }).at(cx - 84, y(hl) - 9, "right_center");
      diag.text(`$${sgn(shi)}\\,\\mu$m`, { size: 11, color: col }).at(cx + 84, y(shi), "left_center");
      diag.text(`$${sgn(slo)}\\,\\mu$m`, { size: 11, color: col }).at(cx + 84, y(slo), "left_center");
      // Limits of size, computed.
      const [hMax, hMin] = [NOMINAL + hu / 1000, NOMINAL + hl / 1000];
      const [sMax, sMin] = [NOMINAL + shi / 1000, NOMINAL + slo / 1000];
      const [loosest, tightest] = [hu - slo, hl - shi];
      let result: string;
      if (tightest >= 0) result = `clearance ${tightest} to ${loosest} $\\mu$m`;
      else if (loosest <= 0) result = `interference ${-loosest} to ${-tightest} $\\mu$m`;
      else result = `${loosest} $\\mu$m clearance to ${-tightest} $\\mu$m interference`;
      diag
        .text(`Hole ${ff(hMin, 3)} to ${ff(hMax, 3)} mm\nShaft ${ff(sMin, 3)} to ${ff(sMax, 3)} mm\n${result}`, { size: 12 })
        .at(cx, 450, "center");
    });
    diag.caption(
      "**Figure 4:** ISO hole-basis fits at $\\emptyset25$ mm; the hole zone H7 stays fixed while the shaft zone moves from clearance (g6) through transition (k6) to interference (p6)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
