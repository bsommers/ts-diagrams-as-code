/**
 * Slope field of y' = x - y with Runge-Kutta solution curves.
 *
 * Every short segment has the slope the equation assigns to its point, so the
 * solution curves, integrated here with RK4, run tangent to the field. The exact
 * solution through (0, y0) is y = x - 1 + (y0 + 1) e^(-x), so every curve
 * approaches the straight solution y = x - 1; the script checks the RK4 end
 * values against that formula.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyExp } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { pyAssert } from "./_phase.js";

function f(x: number, y: number): number {
  return x - y;
}

export function diagram(): Diagram {
  return Diagram.run("Slope field of y' = x - y", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-1, 4], y: [-2, 4], origin: [90, 400], size: [560, 336] });
    p.slopeField(f, { nx: 20, ny: 14, length: 17 });
    p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1 });
    // The straight solution y = x - 1 that all others approach.
    p.line([-1, -2], [4, 3], { stroke: "#8A5A00", width: 1.2, dash: "6,4" });
    const colours = ["#1F2F57", "#2E6F9E", "#1F2F57", "#2E6F9E", "#1F2F57"];
    const starts = [3.0, 1.5, -0.5, -1.5, -2.0];
    starts.forEach((y0, idx) => {
      const colour = colours[idx]!;
      const pts = p.solveOde(f, 0.0, y0, { x1: 4.0, steps: 400, stroke: colour, width: 1.9 });
      // Backwards in x as well, to fill the left half of the window.
      const h = -1.0 / 200;
      let [x, y] = [0.0, y0];
      const back: Pt[] = [[x, y]];
      for (let s = 0; s < 200; s++) {
        const k1 = f(x, y);
        const k2 = f(x + h / 2, y + (h / 2) * k1);
        const k3 = f(x + h / 2, y + (h / 2) * k2);
        const k4 = f(x + h, y + h * k3);
        y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        x += h;
        back.push([x, y]);
      }
      p.polyline(back, { stroke: colour, width: 1.9 });
      p.dot(0, y0, { radius: 3 });
      pyAssert(Math.abs(pts[pts.length - 1]![1] - (4 - 1 + (y0 + 1) * pyExp(-4))) < 1e-6);
    });
    p.label(4.0, 3.0, "$y = x - 1$", { size: 12, color: "#8A5A00", anchor: "left_center", dx: 24 });
    diag.caption(
      "**Figure 1:** Slope field of $y' = x - y$ with RK4 solution curves through " +
        "$(0, y_0)$; all curves approach the line $y = x - 1$",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
