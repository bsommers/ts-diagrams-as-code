/**
 * Damped spring-mass oscillator: x'' + 2 zeta w0 x' + w0^2 x = 0.
 *
 * Three RK4 solutions of the same system from x(0) = 1, x'(0) = 0 with damping
 * ratio zeta = 0.2 (underdamped), 1 (critically damped) and 2 (overdamped). The
 * underdamped curve rings inside the envelope e^{-zeta w0 t}; the other two
 * return to rest without crossing zero. The script checks the underdamped curve
 * against its closed form.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyMax } from "../../src/py/format.js";
import { pyCos, pyExp, pyPow, pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { pyAssert } from "./_phase.js";

const W0 = 3.0;
const [INK, BLUE, RED] = ["#1F2F57", "#2E6F9E", "#9C2B2B"];

/** RK4 for x' = v, v' = -2 zeta w0 v - w0^2 x from (1, 0). */
function solve(zeta: number, tEnd: number, steps = 1200): Pt[] {
  const g = (x: number, v: number): Pt => [v, -2 * zeta * W0 * v - W0 * W0 * x];
  const h = tEnd / steps;
  let [x, v] = [1.0, 0.0];
  const out: Pt[] = [[0.0, x]];
  for (let i = 0; i < steps; i++) {
    const k1 = g(x, v);
    const k2 = g(x + (h / 2) * k1[0], v + (h / 2) * k1[1]);
    const k3 = g(x + (h / 2) * k2[0], v + (h / 2) * k2[1]);
    const k4 = g(x + h * k3[0], v + h * k3[1]);
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    v += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    out.push([(i + 1) * h, x]);
  }
  return out;
}

export function diagram(): Diagram {
  const tEnd = 4.0;
  return Diagram.run("Damped spring-mass oscillator", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, tEnd], y: [-0.6, 1.1], origin: [90, 360], size: [600, 300] });
    p.grid({ xstep: 1, ystep: 0.5 });
    p.axes({ xlabel: "$t$", ylabel: "$x$", xstep: 1, ystep: 0.5 });
    const zeta = 0.2;
    const wd = W0 * Math.sqrt(1 - pyPow(zeta, 2));
    const under = solve(zeta, tEnd);
    const closed = (t: number): number => pyExp(-zeta * W0 * t) * (pyCos(wd * t) + ((zeta * W0) / wd) * pySin(wd * t));
    pyAssert(pyMax(...under.map(([t, x]) => Math.abs(x - closed(t)))) < 1e-6);
    const env = (t: number): number => pyExp(-zeta * W0 * t);
    p.function(env, { stroke: "#7C8AA8", dash: "5,4", width: 1.1 });
    p.function((t) => -env(t), { stroke: "#7C8AA8", dash: "5,4", width: 1.1 });
    p.polyline(under, { stroke: INK, width: 2.0 });
    p.polyline(solve(1.0, tEnd), { stroke: RED, width: 2.0 });
    p.polyline(solve(2.0, tEnd), { stroke: BLUE, width: 2.0 });

    // A legend in the empty upper right of the window.
    const entries: [string, string, string][] = [
      [INK, "", "$\\zeta = 0.2$  underdamped"],
      [RED, "", "$\\zeta = 1$  critically damped"],
      [BLUE, "", "$\\zeta = 2$  overdamped"],
      ["#7C8AA8", "5,4", "envelope $\\pm e^{-\\zeta \\omega_0 t}$"],
    ];
    entries.forEach(([colour, dash, text], i) => {
      const y = 1.0 - 0.15 * i;
      p.line([2.0, y], [2.35, y], { stroke: colour, width: 2.0, dash });
      p.label(2.35, y, text, { size: 12, anchor: "left_center", dx: 8 });
    });

    // The model, to the right of the plot.
    diag.text("**Model**", { size: 14, align: "left" }).at(760, 130, "top_left");
    diag.text("$m x'' + c x' + k x = 0$", { size: 13 }).at(760, 165, "top_left");
    diag.text("$\\omega_0^2 = k / m,\\quad \\zeta = c / (2 m \\omega_0)$", { size: 13 }).at(760, 198, "top_left");
    diag.text("$\\omega_0 = 3,\\; x(0) = 1,\\; x'(0) = 0$", { size: 13 }).at(760, 231, "top_left");
    diag.text("$\\zeta < 1$: rings at $\\omega_d = \\omega_0 (1 - \\zeta^2)^{1/2}$", { size: 12 }).at(760, 280, "top_left");
    diag.text("$\\zeta = 1$: fastest return without overshoot", { size: 12 }).at(760, 308, "top_left");
    diag.text("$\\zeta > 1$: slow creep back to rest", { size: 12 }).at(760, 336, "top_left");
    diag.caption(
      "**Figure 4:** Spring-mass oscillator with damping ratio $\\zeta = 0.2$, $1$ and $2$: " +
        "the underdamped solution rings inside its exponential envelope",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
