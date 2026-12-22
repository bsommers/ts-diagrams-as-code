/**
 * Left, right and midpoint Riemann sums beside the exact area.
 *
 * Each panel draws n rectangles for one sampling rule (Plot.bars returns the
 * sum). The exact area comes from Simpson's rule on many subintervals, and the
 * error of every sum is computed against it.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pySum } from "../../src/py/format.js";
import { pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { fmtG, fmtSigned } from "./_fmt.js";

const [LO, HI, N] = [0.0, 3.0, 6];
const SIZE: [number, number] = [250.0, 140.0];
const CELLS: [string, string, [number, number]][] = [
  // panel title, rule, origin
  ["Left sum", "left", [70.0, 190.0]],
  ["Right sum", "right", [400.0, 190.0]],
  ["Midpoint sum", "mid", [70.0, 410.0]],
  ["Exact area", "exact", [400.0, 410.0]],
];

function f(x: number): number {
  return 1.6 + pySin(1.4 * x) * 0.9 - 0.15 * x;
}

function simpson(g: (x: number) => number, a: number, b: number, n = 2000): number {
  const h = (b - a) / n;
  const terms: number[] = [];
  for (let i = 1; i < n; i++) terms.push((i % 2 ? 4 : 2) * g(a + i * h));
  const s = g(a) + g(b) + pySum(terms);
  return (s * h) / 3;
}

export function diagram(): Diagram {
  const exact = simpson(f, LO, HI);
  return Diagram.run("Riemann sums", { theme: "paper" }, (diag) => {
    for (const [title, rule, origin] of CELLS) {
      const p = new Plot(diag, { x: [0, 3.4], y: [0, 3], origin, size: SIZE });
      p.grid({ xstep: 1, ystep: 1 });
      p.axes({ xstep: 1, ystep: 1, size: 10 });
      let text: string;
      if (rule === "exact") {
        p.area(f, LO, HI, { fill: "#DCE6F2" });
        text = `area $= ${pyFormatFixed(exact, 4)}$`;
      } else {
        const total = p.bars(LO, HI, f, N, { rule });
        text = `sum $= ${pyFormatFixed(total, 4)}$,  error $= ${fmtSigned(total - exact, 4, pyFormatFixed)}$`.replaceAll("-", "\u2212");
      }
      p.function(f, { stroke: "#1F2F57", width: 2.0, lo: LO, hi: HI });
      diag.text(`**${title}**`, { size: 13 }).at(origin[0], origin[1] - SIZE[1] - 24, "left_center");
      diag.text(text, { size: 12 }).at(origin[0], origin[1] + 32, "left_center");
    }
    diag
      .text(`$n = ${N}$ rectangles of width $\\Delta x = ${fmtG((HI - LO) / N)}$ on $[${fmtG(LO)}, ${fmtG(HI)}]$`, { size: 12 })
      .at(70, 478, "left_center");
    diag.caption(
      "**Figure 2:** Left, right and midpoint rectangle sums for the same curve; " +
        "the midpoint rule lands closest to the exact area",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
