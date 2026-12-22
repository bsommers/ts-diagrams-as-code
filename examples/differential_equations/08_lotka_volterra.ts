/**
 * Lotka-Volterra predator-prey: x' = x (a - b y), y' = y (-c + d x).
 *
 * Prey x and predators y. The nullclines (x' = 0 on x = 0 and y = a/b; y' = 0 on
 * y = 0 and x = c/d) cut the plane into four quadrants of different flow
 * direction and cross at the coexistence equilibrium (c/d, a/b). The orbits are
 * closed curves around it (RK4, each checked to close within a period-length run),
 * and the right panel shows the lagged oscillation of both populations.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyHypot } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { arrowOn, orbit, pyAssert } from "./_phase.js";

const [a, b, c, d] = [1.0, 0.5, 1.5, 0.5];
const EQ: Pt = [c / d, a / b]; // (3, 2)
const [INK, BLUE, RED] = ["#1F2F57", "#2E6F9E", "#9C2B2B"];

function field(x: number, y: number): Pt {
  return [x * (a - b * y), y * (-c + d * x)];
}

/** Time for the orbit from `start` to return to its starting point's ray, by sampling. */
function period(start: Pt, _dt = 0.002): number {
  // Second upward crossing of y = a/b.
  const crossings: number[] = [];
  const pts = orbit(field, start, 40.0, 40000);
  for (let i = 1; i < pts.length; i++) {
    if (pts[i - 1]![1] < EQ[1] && EQ[1] <= pts[i]![1] && pts[i]![0] > EQ[0] - 1e-9) {
      const f = (EQ[1] - pts[i - 1]![1]) / (pts[i]![1] - pts[i - 1]![1]);
      crossings.push(((i - 1 + f) * 40.0) / 40000);
    }
  }
  return crossings.length > 1 ? crossings[1]! - crossings[0]! : 0.0;
}

export function diagram(): Diagram {
  return Diagram.run("Lotka-Volterra phase plane", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 8], y: [0, 6], origin: [80, 470], size: [440, 330] });
    p.vectorField(field, { nx: 11, ny: 8, length: 13, stroke: "#B8C0D2", head: 3.0 });
    p.axes({ xlabel: "prey $x$", ylabel: "predators $y$", xstep: 1, ystep: 1 });
    // Nullclines: x' = 0 on y = a/b, y' = 0 on x = c/d.
    p.hline(EQ[1], { stroke: RED, dash: "6,4", width: 1.3 });
    p.vline(EQ[0], { stroke: BLUE, dash: "6,4", width: 1.3 });
    p.label(8, EQ[1], "$x' = 0$", { size: 12, color: RED, anchor: "bottom_right", dx: -6, dy: -4 });
    p.label(EQ[0], 6, "$y' = 0$", { size: 12, color: BLUE, anchor: "top_left", dx: 6, dy: 8 });
    for (const [start, colour] of [[[3.0, 1.2], BLUE], [[3.0, 0.8], INK], [[3.0, 0.5], BLUE]] as const) {
      const T = period([start[0], start[1]]);
      const pts = orbit(field, [start[0], start[1]], T, 4000, 1.0, 50.0);
      pyAssert(pyHypot(pts[pts.length - 1]![0] - start[0], pts[pts.length - 1]![1] - start[1]) < 2e-2);
      p.polyline(pts, { stroke: colour, width: 1.8 });
      arrowOn(p, pts, 0.1, colour);
      arrowOn(p, pts, 0.6, colour);
    }
    p.dot(EQ[0], EQ[1], { radius: 4.5 });
    p.label(EQ[0], EQ[1], "$E$", { size: 12, anchor: "bottom_right", dx: -5, dy: -4 });
    diag.text("Phase plane", { size: 14 }).at(300, 50, "bottom_center");

    // Populations against time for one orbit.
    const start: Pt = [3.0, 0.8];
    const T = period(start);
    const q = new Plot(diag, { x: [0, 2 * T], y: [0, 7], origin: [640, 470], size: [380, 330] });
    q.grid({ xstep: 2, ystep: 1 });
    q.axes({ xlabel: "$t$", ylabel: "$x, y$", xstep: 2, ystep: 1 });
    const n = 3000;
    const pts = orbit(field, start, 2 * T, n, 1.0, 50.0);
    const h = (2 * T) / n;
    q.polyline(pts.map((pt, i): Pt => [i * h, pt[0]]), { stroke: BLUE, width: 1.9 });
    q.polyline(pts.map((pt, i): Pt => [i * h, pt[1]]), { stroke: RED, width: 1.9 });
    q.label(2 * T, pts[pts.length - 1]![0], "prey", { size: 12, color: BLUE, anchor: "left_center", dx: 10, dy: -10 });
    q.label(2 * T, pts[pts.length - 1]![1], "predators", { size: 12, color: RED, anchor: "left_center", dx: 10, dy: 10 });
    diag.text("Populations", { size: 14 }).at(830, 50, "bottom_center");
    diag.caption(
      "**Figure 8:** Lotka-Volterra predator-prey model: nullclines divide the phase plane, orbits " +
        "circle the equilibrium $E = (c/d, a/b)$, and the predators lag the prey",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
