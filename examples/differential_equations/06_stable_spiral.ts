/**
 * Phase portrait of a stable spiral: x' = -0.25 x + y, y' = -x - 0.25 y.
 *
 * Eigenvalues -0.25 +- i: every orbit winds around the origin while its radius
 * shrinks like e^{-0.25 t}. Left, five RK4 orbits in the phase plane; right, the
 * time series x(t) of one of them, decaying inside the envelope r0 e^{-0.25 t}.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyMax } from "../../src/py/format.js";
import { pyCos, pyExp } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { arrowOn, orbit, pyAssert } from "./_phase.js";

const SIGMA = 0.25;
const [INK, BLUE] = ["#1F2F57", "#2E6F9E"];

function field(x: number, y: number): Pt {
  return [-SIGMA * x + y, -x - SIGMA * y];
}

export function diagram(): Diagram {
  return Diagram.run("Stable spiral phase portrait", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-3, 3], y: [-3, 3], origin: [80, 470], size: [380, 380] });
    p.vectorField(field, { nx: 11, ny: 11, length: 13, stroke: "#B8C0D2", head: 3.0 });
    p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1 });
    for (const [start, colour] of [[[2.6, 0.0], INK], [[-2.0, 1.2], BLUE], [[0.0, -2.8], INK], [[-1.0, -0.8], BLUE]] as const) {
      const pts = orbit(field, [start[0], start[1]], 22.0, 2200);
      p.polyline(pts, { stroke: colour, width: 1.8 });
      arrowOn(p, pts, 0.12, colour);
      p.dot(start[0], start[1], { radius: 3 });
    }
    p.dot(0, 0, { radius: 4.5 });
    diag.text("Phase plane", { size: 14 }).at(270, 50, "bottom_center");

    // Time series of x for the orbit from (2.6, 0): r0 e^{-sigma t} cos t.
    const q = new Plot(diag, { x: [0, 16], y: [-3, 3], origin: [560, 470], size: [400, 380] });
    q.grid({ xstep: 4, ystep: 1 });
    q.axes({ xlabel: "$t$", ylabel: "$x$", xstep: 4, ystep: 1 });
    const pts = orbit(field, [2.6, 0.0], 16.0, 1600);
    const h = 16.0 / 1600;
    const series: Pt[] = pts.map((pt, i) => [i * h, pt[0]]);
    pyAssert(pyMax(...series.map(([t, x]) => Math.abs(x - 2.6 * pyExp(-SIGMA * t) * pyCos(t)))) < 1e-5);
    const env = (t: number): number => 2.6 * pyExp(-SIGMA * t);
    q.function(env, { stroke: "#7C8AA8", dash: "5,4", width: 1.1 });
    q.function((t) => -env(t), { stroke: "#7C8AA8", dash: "5,4", width: 1.1 });
    q.polyline(series, { stroke: INK, width: 1.9 });
    q.label(5.0, env(5.0), "$\\pm r_0 e^{-t/4}$", { size: 12, color: "#5A6A88", anchor: "bottom_left", dx: 4, dy: -6 });
    diag.text("Time series", { size: 14 }).at(760, 50, "bottom_center");
    diag.caption(
      "**Figure 6:** Stable spiral, eigenvalues $-0.25 \\pm i$: orbits wind inward to the origin " +
        "(left) and $x(t)$ is a decaying oscillation (right)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
