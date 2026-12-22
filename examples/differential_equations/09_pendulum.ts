/**
 * Phase portrait of the pendulum: theta' = w, w' = -sin(theta).
 *
 * Energy E = w^2 / 2 - cos(theta) is conserved, so orbits are level curves of E.
 * Below E = 1 the pendulum librates in a closed loop around the stable
 * equilibrium theta = 0 (mod 2 pi); above it, it rotates and the orbit runs on
 * across the plane. The separatrix E = 1, w = +-2 cos(theta / 2), is the orbit
 * that reaches the unstable equilibria theta = +-pi (mod 2 pi) and divides the
 * two kinds of motion. Orbits are integrated with RK4 and the script checks that
 * energy drifts by less than 1e-6 along each.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyMax, pyRepr } from "../../src/py/format.js";
import { pyCos, pyHypot, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { arrowOn, orbit, pyAssert } from "./_phase.js";

const PI = Math.PI;
const [INK, BLUE, RED] = ["#1F2F57", "#2E6F9E", "#9C2B2B"];

function field(th: number, w: number): Pt {
  return [w, -pySin(th)];
}

function energy(th: number, w: number): number {
  return 0.5 * w * w - pyCos(th);
}

export function diagram(): Diagram {
  const xlim = 2.2 * PI;
  return Diagram.run("Pendulum phase portrait", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-xlim, xlim], y: [-3.6, 3.6], origin: [80, 400], size: [800, 330] });
    p.axes({ xlabel: "$\\theta$", ylabel: "$\\omega$", labels: false, xstep: PI, ystep: 1 });
    p.vectorField(field, { nx: 26, ny: 8, length: 13, stroke: "#C9CFDD", head: 3.0 });
    // Axis labels in multiples of pi, and ordinary numbers on the omega axis.
    for (let k = -2; k < 3; k++) {
      let label: string;
      if (k === 0) label = "0";
      else label = "$" + (k < 0 ? "-" : "") + (Math.abs(k) === 1 ? "" : String(Math.abs(k))) + "\\pi$";
      if (k === 0) {
        // clear of the omega axis, which runs through x = 0
        p.label(0, 0, label, { size: 11, anchor: "top_right", dx: -5, dy: 6 });
      } else {
        p.label(k * PI, 0, label, { size: 11, anchor: "top_center", dy: 8 });
      }
    }
    for (const v of [-3, -2, -1, 1, 2, 3]) {
      p.label(0, v, `$${v}$`, { size: 11, anchor: "right_center", dx: -8 });
    }
    // Separatrix: omega = +- 2 cos(theta / 2) between -pi and pi, repeated every 2 pi.
    for (const shift of [-2 * PI, 0.0, 2 * PI]) {
      for (const sign of [1, -1]) {
        p.function((th) => sign * 2 * pyCos((th - shift) / 2), shift - PI, shift + PI, { stroke: RED, width: 2.0, n: 200 });
      }
    }
    // Librations: closed loops from rest at theta0, one period each (T = 2 pi / AGM(1, cos(theta0/2))).
    const libration = (centre: number, th0: number, colour: string, arrows: boolean): void => {
      const start: Pt = [centre + th0, 0.0];
      let [agmA, agmB] = [1.0, pyCos(th0 / 2)];
      for (let k = 0; k < 30; k++) [agmA, agmB] = [(agmA + agmB) / 2, Math.sqrt(agmA * agmB)];
      const pts = orbit(field, start, (2 * PI) / agmA, 4000, 1.0, 20.0);
      pyAssert(pyMax(...pts.map((q) => Math.abs(energy(q[0] - centre, q[1]) - energy(th0, 0.0)))) < 1e-6);
      pyAssert(pyHypot(pts[pts.length - 1]![0] - start[0], pts[pts.length - 1]![1]) < 1e-4); // the loop closes
      p.polyline(pts, { stroke: colour, width: 1.7 });
      if (arrows) {
        arrowOn(p, pts, 0.15, colour);
        arrowOn(p, pts, 0.68, colour);
      }
    };
    libration(0.0, 0.7, INK, true);
    libration(0.0, 2.2, BLUE, true);
    libration(-2 * PI, 0.5, INK, false);
    libration(2 * PI, 0.5, INK, false);
    // Rotations: running across the plane in either direction.
    for (const [w0, x0, colour] of [[2.6, -xlim, BLUE], [3.2, -xlim, INK], [-2.6, xlim, BLUE], [-3.2, xlim, INK]] as const) {
      const pts = orbit(field, [x0, w0], 30.0, 6000, 1.0, 20.0);
      p.polyline(pts, { stroke: colour, width: 1.7 });
      arrowOn(p, pts, 0.3, colour);
      arrowOn(p, pts, 0.75, colour);
    }
    // Stable equilibria are filled dots; the unstable saddles at odd multiples of pi are open.
    for (const k of [-2, 0, 2]) p.dot(k * PI, 0, { radius: 4.5 });
    for (const k of [-1, 1]) {
      const [cx, cy] = p.px(k * PI, 0);
      diag.path(`M ${pyRepr(cx - 4.5)} ${pyRepr(cy)} a 4.5 4.5 0 1 0 9 0 a 4.5 4.5 0 1 0 -9 0 Z`, {
        style: new Style({ fill: "#FFFFFF", stroke: RED, strokeWidth: 1.6 }),
        z: 3,
      });
    }
    p.label(2 * PI, 2.0, "separatrix", { size: 12, color: RED, anchor: "bottom_center", dy: -9 });
    p.label(0, 1.23, "libration", { size: 12, anchor: "left_center", dx: 10 });
    p.label(-1.9 * PI, 3.4, "rotation", { size: 12, anchor: "center" });
    diag.caption(
      "**Figure 9:** Phase portrait of the pendulum $\\theta'' = -\\sin\\theta$: closed librations " +
        "inside the separatrix $\\omega = \\pm 2\\cos(\\theta/2)$, rotations outside it",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
