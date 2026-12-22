/** Dose-response curves (Hill equation) (medical domain). */
import { Diagram } from "../../src/diagram.js";
import { pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const AMBER = "#8A5A00";
const CURVES: [string, number, number, string][] = [
  // name, EC50 (nM), Hill n, colour
  ["A: $\\mathrm{EC}_{50} = 10$ nM, $n = 1$", 10.0, 1.0, "#B03A3A"],
  ["B: $\\mathrm{EC}_{50} = 100$ nM, $n = 1$", 100.0, 1.0, "#2F5FA8"],
  ["C: $\\mathrm{EC}_{50} = 100$ nM, $n = 2$", 100.0, 2.0, "#2E6B3F"],
];

function hill(c: number, ec50: number, n: number): number {
  return (100.0 * pyPow(c, n)) / (pyPow(ec50, n) + pyPow(c, n));
}

export function diagram(): Diagram {
  return Diagram.run("Dose-response curves (Hill equation)", { theme: "paper" }, (diag) => {
    const pl = new Plot(diag, { x: [0.1, 10000], y: [-6, 104], origin: [110, 420], size: [560, 330], xscale: "log" });
    pl.grid({ ystep: 25 });
    for (const dec of [1, 10, 100, 1000]) pl.vline(dec, { stroke: "#E3E6EE", dash: "", width: 0.8 });
    pl.axes({ xlabel: "[Drug] (nM)", ylabel: "Effect (% of $E_{\\max}$)", ystep: 25, throughZero: false, arrows: false });
    pl.hline(50, { stroke: AMBER });
    for (const [, ec50, n, colour] of CURVES) {
      pl.function((c) => hill(c, ec50, n), { lo: 0.1, hi: 10000, stroke: colour, width: 2.4 });
    }
    for (const ec50 of [10.0, 100.0]) {
      pl.vline(ec50, { stroke: AMBER });
      pl.dot(ec50, 50, { radius: 4.0 });
    }
    pl.label(10, 0, "$\\mathrm{EC}_{50}$", { size: 12, anchor: "bottom_right", dx: -5, dy: -4, color: AMBER });
    pl.label(100, 0, "$\\mathrm{EC}_{50}$", { size: 12, anchor: "bottom_left", dx: 5, dy: -4, color: AMBER });
    pl.label(0.1, 50, "50 %", { size: 12, anchor: "bottom_left", dx: 6, dy: -4, color: AMBER });
    pl.legend(CURVES.map(([name, , , colour]) => [name, colour, ""] as const), [130, 125], { size: 12 });
    diag
      .text(
        "$E = E_{\\max}\\, C^{n} / (\\mathrm{EC}_{50}^{\\,n} + C^{n})$\n" +
          "Curve A is ten times more potent than B\n" +
          "(same $E_{\\max}$, $\\mathrm{EC}_{50}$ lower).\n" +
          "Going from 10 % to 90 % effect needs a\n" +
          "concentration ratio of 81 for $n = 1$ and 9 for $n = 2$.",
        { size: 12 },
      )
      .at(700, 140, "top_left");
    diag.caption(
      "**Figure 5:** Dose-response (Hill) curves on a log concentration axis. $\\mathrm{EC}_{50}$ sets potency (left-right position);\n" +
        "the Hill coefficient $n$ sets steepness",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
