/**
 * Phase portrait of a center: the undamped oscillator x' = v, v' = -w^2 x.
 *
 * With w = 1.5 every orbit is a closed ellipse w^2 x^2 + v^2 = 2E; energy is
 * conserved, so a neighbouring orbit neither spirals in nor out. Left, RK4
 * orbits for five energies (each closes after one period 2 pi / w, which the
 * script checks). Right, x(t) for the middle orbit with its period marked.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyFormatFixed, pyMax } from "../../src/py/format.js";
import { pyCos, pyHypot } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { arrowOn, orbit, pyAssert } from "./_phase.js";

const W = 1.5;
const PERIOD = (2 * Math.PI) / W;
const [INK, BLUE, , AMBER] = ["#1F2F57", "#2E6F9E", "#9C2B2B", "#8A5A00"];

function field(x: number, v: number): Pt {
  return [v, -W * W * x];
}

export function diagram(): Diagram {
  return Diagram.run("Center phase portrait", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-2.5, 2.5], y: [-4, 4], origin: [80, 470], size: [380, 380] });
    p.vectorField(field, { nx: 10, ny: 10, length: 13, stroke: "#B8C0D2", head: 3.0 });
    p.axes({ xlabel: "$x$", ylabel: "$v$", xstep: 1, ystep: 1 });
    for (const [r, colour] of [[0.5, INK], [1.0, BLUE], [1.5, INK], [2.0, BLUE], [2.3, INK]] as const) {
      const pts = orbit(field, [r, 0.0], PERIOD, 1200);
      pyAssert(pyHypot(pts[pts.length - 1]![0] - r, pts[pts.length - 1]![1]) < 1e-5); // closed orbit
      p.polyline(pts, { stroke: colour, width: 1.8 });
      arrowOn(p, pts, 0.07, colour);
      arrowOn(p, pts, 0.57, colour);
    }
    p.dot(0, 0, { radius: 4.5 });
    diag.text("Phase plane  $(x, v)$", { size: 14 }).at(270, 50, "bottom_center");

    const q = new Plot(diag, { x: [0, 2 * PERIOD], y: [-2.5, 2.5], origin: [560, 470], size: [400, 380] });
    q.grid({ xstep: 2, ystep: 1 });
    q.axes({ xlabel: "$t$", ylabel: "$x$", xstep: 2, ystep: 1 });
    const pts = orbit(field, [1.5, 0.0], 2 * PERIOD, 2400);
    const h = (2 * PERIOD) / 2400;
    const series: Pt[] = pts.map((pt, i) => [i * h, pt[0]]);
    pyAssert(pyMax(...series.map(([t, x]) => Math.abs(x - 1.5 * pyCos(W * t)))) < 1e-5);
    q.polyline(series, { stroke: INK, width: 1.9 });
    q.vline(PERIOD, { stroke: AMBER });
    q.label(PERIOD, -2.5, `$T = 2\\pi / \\omega = ${pyFormatFixed(PERIOD, 2)}$`, {
      size: 12,
      color: AMBER,
      anchor: "bottom_left",
      dx: 6,
      dy: -4,
    });
    q.label(0, 1.5, "$x_0$", { size: 12, anchor: "bottom_left", dx: 8, dy: -4 });
    diag.text("Time series", { size: 14 }).at(760, 50, "bottom_center");
    diag.caption(
      "**Figure 7:** A center: the undamped oscillator $x'' = -\\omega^2 x$ conserves energy, so orbits " +
        "are closed ellipses (left) and $x(t)$ is periodic (right)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
