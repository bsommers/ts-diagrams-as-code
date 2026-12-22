/**
 * Phase portrait of a saddle: x' = x + 2y, y' = 2x + y.
 *
 * The matrix has eigenvalues 3 and -1 with eigenvectors (1, 1) and (1, -1). Orbits
 * (RK4, integrated forward and backward in time) come in along the stable
 * direction, swerve at the origin and leave along the unstable one. Every orbit
 * but the stable line itself ends up escaping.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { runIfMain } from "../_run.js";
import { arrowOn, orbit } from "./_phase.js";

const A = [[1.0, 2.0], [2.0, 1.0]] as const;
const LIM = 3.0;
const [INK, BLUE, RED] = ["#1F2F57", "#2E6F9E", "#9C2B2B"];

function field(x: number, y: number): Pt {
  return [A[0][0] * x + A[0][1] * y, A[1][0] * x + A[1][1] * y];
}

export function diagram(): Diagram {
  return Diagram.run("Saddle point phase portrait", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-LIM, LIM], y: [-LIM, LIM], origin: [190, 440], size: [400, 400] });
    p.vectorField(field, { nx: 11, ny: 11, length: 13, stroke: "#B8C0D2", head: 3.0 });
    p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1 });
    // Eigen-directions: unstable along (1, 1), stable along (1, -1).
    p.line([-LIM, -LIM], [LIM, LIM], { stroke: RED, width: 1.6 });
    p.line([-LIM, LIM], [LIM, -LIM], { stroke: BLUE, width: 1.6 });
    // Orbits through points on the coordinate axes, followed both ways in time.
    const starts: Pt[] = [];
    for (const k of [0.6, 1.3, 2.0]) for (const sx of [1, -1]) starts.push([k * sx, 0.0]);
    for (const k of [0.6, 1.3, 2.0]) for (const sy of [1, -1]) starts.push([0.0, k * sy]);
    for (const st of starts) {
      const pts = [...orbit(field, st, 1.6, 900, -1.0).reverse(), ...orbit(field, st, 1.6, 900, 1.0)];
      p.polyline(pts, { stroke: INK, width: 1.7 });
      arrowOn(p, pts, 0.5, INK);
    }
    // Arrowheads on the eigenlines: outward on the unstable, inward on the stable.
    for (const sgn of [1, -1]) {
      const unstable: Pt[] = [];
      for (let t = 30; t < 300; t++) unstable.push([(sgn * t) / 100, (sgn * t) / 100]);
      arrowOn(p, unstable, 0.55, RED);
      const stable: Pt[] = [];
      for (let t = 300; t > 30; t--) stable.push([(sgn * t) / 100, (-sgn * t) / 100]);
      arrowOn(p, stable, 0.55, BLUE);
    }
    p.dot(0, 0, { radius: 4.5 });
    p.label(LIM, LIM, "$\\lambda = 3$, unstable", { size: 12, color: RED, anchor: "left_center", dx: 10 });
    p.label(-LIM, LIM, "$\\lambda = -1$, stable", { size: 12, color: BLUE, anchor: "right_center", dx: -10 });
    diag.caption("**Figure 5:** Saddle point of $x' = x + 2y$, $y' = 2x + y$; eigenvalues $3$ and $-1$", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
