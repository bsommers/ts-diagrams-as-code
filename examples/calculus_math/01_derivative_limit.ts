/**
 * The derivative as the limit of secant slopes.
 *
 * Secants through (a, f(a)) and (a + h, f(a + h)) are drawn for shrinking h. Their
 * slopes are computed from f and listed beside the plot; they approach the slope
 * of the tangent, which Plot.tangent measures numerically.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { fmtG } from "./_fmt.js";

const A = 1.5;
const STEPS: [number, string][] = [[2.0, "#7F99C4"], [1.0, "#5A7DB4"], [0.5, "#2F5799"]];

function f(x: number): number {
  return 0.2 * pyPow(x, 2) + 0.5;
}

export function diagram(): Diagram {
  return Diagram.run("Derivative as a limit of secant slopes", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 5], y: [0, 5], origin: [70, 330], size: [400, 280] });
    p.grid({ xstep: 1, ystep: 1 });
    p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1 });
    p.function(f, { stroke: "#1F2F57", width: 2.2 });
    for (const [h, colour] of STEPS) {
      const m = (f(A + h) - f(A)) / h;
      p.line([A - 1.2, f(A) - 1.2 * m], [A + h + 1.0, f(A + h) + 1.0 * m], { stroke: colour, width: 1.4 });
      p.dot(A + h, f(A + h), { radius: 3.0 });
    }
    const slope = p.tangent(f, A, { half: 2.6, width: 1.8 });
    p.dot(A, f(A), { radius: 4.0 });
    p.label(A, 0, "$a$", { size: 13, anchor: "top_center", dy: 20 });
    p.label(A, f(A), "$(a, f(a))$", { size: 12, anchor: "bottom_right", dx: -8, dy: -6 });
    p.label(3.6, f(3.6), "$y = f(x)$", { size: 13, anchor: "bottom_right", dx: -8, dy: -10 });
    p.label(A + 2.6, f(A) + slope * 2.6, "tangent", { size: 12, color: "#8A5A00", anchor: "left_center", dx: 8 });

    diag.text("**Secant slopes**", { size: 13 }).at(540, 110, "left_center");
    diag.text("$m(h) = (f(a+h) - f(a)) / h$", { size: 12 }).at(540, 134, "left_center");
    let y = 170;
    for (const [h, colour] of STEPS) {
      const m = (f(A + h) - f(A)) / h;
      diag.text(`$h = ${fmtG(h)}$:  $m = ${pyFormatFixed(m, 3)}$`, { size: 13, color: colour }).at(540, y, "left_center");
      y += 28;
    }
    diag.text(`$h \\to 0$:  $f'(a) = ${pyFormatFixed(slope, 3)}$`, { size: 13, color: "#8A5A00" }).at(540, y, "left_center");
    diag.text("$f'(a) = \\lim_{h \\to 0} (f(a+h) - f(a)) / h$", { size: 12 }).at(540, y + 44, "left_center");
    diag.text(`with $f(x) = 0.2x^2 + 0.5$, $a = ${fmtG(A)}$`, { size: 12 }).at(540, y + 80, "left_center");
    diag.caption(
      "**Figure 1:** Secant lines tilt toward the tangent as the step shrinks; " +
        "their computed slopes converge to the derivative",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
