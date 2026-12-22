/** Normal, flat and inverted yield curves from a three-factor (Nelson-Siegel) shape. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyExp } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const MATURITIES = [0.25, 1, 2, 3, 5, 7, 10, 20, 30];
const TAU = 3.0;
// (name, level, slope, curvature, colour): y(t) = b0 + b1 * L(t) + b2 * (L(t) - e^{-t/tau}), L = (1 - e^{-t/tau}) / (t/tau)
const CURVES: Array<[string, number, number, number, string]> = [
  ["Normal", 5.6, -3.2, 1.5, "#2E8B57"],
  ["Flat", 4.1, 0.0, 0.0, "#4F6D9A"],
  ["Inverted", 3.0, 2.6, -1.0, "#C0392B"],
];

function curveYield(b0: number, b1: number, b2: number, t: number): number {
  const load = (1 - pyExp(-t / TAU)) / (t / TAU);
  return b0 + b1 * load + b2 * (load - pyExp(-t / TAU));
}

export function diagram(): Diagram {
  return Diagram.run("Yield curves", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 30], y: [2, 6.5], origin: [100, 340], size: [540, 280] });
    p.grid({ xstep: 5, ystep: 1 });
    p.axes({ xlabel: "Maturity (years)", ylabel: "Yield (%)", xstep: 5, ystep: 1, throughZero: false });
    for (const [name, b0, b1, b2, colour] of CURVES) {
      const f = (t: number): number => curveYield(b0, b1, b2, t);
      p.function(f, 0.05, 30, { stroke: colour, width: 2.2 });
      for (const m of MATURITIES) p.dot(m, f(m), { radius: 2.6 });
      p.label(30, f(30), name, { size: 13, dx: 8, color: colour });
    }
    diag.caption(
      "**Figure 4:** Three shapes of the yield curve (illustrative Nelson-Siegel curves, not market data).\n" +
        "Normal: long rates above short rates. Flat: no term premium. Inverted: short rates above long rates.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
