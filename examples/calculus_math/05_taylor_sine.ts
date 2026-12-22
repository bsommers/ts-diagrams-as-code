/**
 * Taylor polynomials of sin x converging.
 *
 * Each polynomial T_n is built from the series sin x = x - x^3/3! + x^5/5! - ...
 * and plotted with sin x. The largest error on [-pi, pi] is measured on a fine
 * grid and listed beside the plot.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyMax, pySum } from "../../src/py/format.js";
import { pyPow, pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { fmtG } from "./_fmt.js";

const DEGREES = [1, 3, 5, 7, 9];
const COLOURS = ["#C0392B", "#D9822B", "#2E8B57", "#2F7FB5", "#6B4BA1"];

function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function taylor(n: number): (x: number) => number {
  return (x: number): number => {
    const terms: number[] = [];
    for (let k = 0; k < Math.floor((n + 1) / 2); k++) {
      terms.push(((k % 2 === 0 ? 1 : -1) * pyPow(x, 2 * k + 1)) / factorial(2 * k + 1));
    }
    return pySum(terms);
  };
}

function maxError(n: number): number {
  const t = taylor(n);
  const errs: number[] = [];
  for (let i = 0; i <= 2000; i++) {
    const x = -Math.PI + (2 * Math.PI * i) / 2000;
    errs.push(Math.abs(t(x) - pySin(x)));
  }
  return pyMax(...errs);
}

export function diagram(): Diagram {
  return Diagram.run("Taylor polynomials of sine", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-7, 7], y: [-2.5, 2.5], origin: [60, 300], size: [520, 260] });
    p.grid({ xstep: 2, ystep: 1 });
    p.axes({ xlabel: "$x$", xstep: 2, ystep: 1 });
    p.function(pySin, { stroke: "#1F2F57", width: 3.0, n: 600 });
    DEGREES.forEach((n, i) => p.function(taylor(n), { stroke: COLOURS[i]!, width: 1.5, n: 600 }));
    diag.text("**Polynomial**", { size: 13 }).at(660, 120, "left_center");
    diag.text("**Max error**", { size: 13 }).at(790, 120, "left_center");
    diag.text("on $[-\\pi, \\pi]$", { size: 11 }).at(790, 140, "left_center");
    diag.text("$\\sin x$", { size: 13, color: "#1F2F57" }).at(660, 176, "left_center");
    diag.text("exact", { size: 12, color: "#1F2F57" }).at(790, 176, "left_center");
    let y = 206;
    DEGREES.forEach((n, i) => {
      const colour = COLOURS[i]!;
      diag.text(`$T_{${n}}(x)$`, { size: 13, color: colour }).at(660, y, "left_center");
      diag.text(fmtG(maxError(n), 3), { size: 12, color: colour }).at(790, y, "left_center");
      y += 28;
    });
    diag.caption(
      "**Figure 5:** Taylor polynomials of the sine about zero hug the curve over a wider " + "interval with each added term",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
