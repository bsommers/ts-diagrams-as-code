/**
 * Exponential growth and decay: y' = k y.
 *
 * Two panels share one form. For k > 0 the solutions double every ln 2 / k; for
 * k < 0 they halve every ln 2 / |k|. The curves are RK4 solutions and the script
 * checks them against y0 e^{kt}; the marked doubling time and half-life are
 * computed from k.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { pyExp, pyLog } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { pyAssert } from "./_phase.js";

const K = 0.6;
const [INK, BLUE, AMBER] = ["#1F2F57", "#2E6F9E", "#8A5A00"];

function panel(diag: Diagram, k: number, starts: number[], origin: [number, number], ymax: number, title: string): Plot {
  const p = new Plot(diag, { x: [0, 4], y: [0, ymax], origin, size: [380, 280] });
  p.grid({ xstep: 1, ystep: 1 });
  p.axes({ xlabel: "$t$", ylabel: "$y$", xstep: 1, ystep: 1 });
  const colours = [INK, BLUE, INK];
  starts.slice(0, colours.length).forEach((y0, i) => {
    const pts = p.solveOde((_t, y) => k * y, 0.0, y0, { x1: 4.0, steps: 200, stroke: colours[i]!, width: 2.0 });
    pyAssert(Math.abs(pts[pts.length - 1]![1] - y0 * pyExp(k * 4)) < 1e-4 * Math.max(1.0, y0 * pyExp(k * 4)));
    p.dot(0, y0, { radius: 3 });
  });
  diag.text(title, { size: 14 }).at(origin[0] + 190, origin[1] - 280 - 38, "bottom_center");
  return p;
}

export function diagram(): Diagram {
  return Diagram.run("Exponential growth and decay", { theme: "paper" }, (diag) => {
    // Growth: y' = k y, doubling time ln 2 / k from y0 = 1.
    const grow = panel(diag, K, [0.5, 1.0, 2.0], [80, 420], 8, `Growth: $y' = ${pyRepr(K)} y$, $k > 0$`);
    const td = pyLog(2) / K;
    grow.line([0, 2], [td, 2], { stroke: AMBER, dash: "5,4", width: 1.1 });
    grow.line([td, 0], [td, 2], { stroke: AMBER, dash: "5,4", width: 1.1 });
    grow.label(td, 0, `$t_d = ${pyFormatFixed(td, 2)}$`, { size: 12, color: AMBER, anchor: "bottom_left", dx: 6, dy: -6 });
    grow.label(0.15, 5.0, "$y = y_0 e^{kt}$", { size: 13, anchor: "left_center" });

    // Decay: y' = -k y, half-life ln 2 / k from y0 = 4.
    const decay = panel(diag, -K, [2.0, 4.0, 6.0], [580, 420], 8, `Decay: $y' = -${pyRepr(K)} y$, $k < 0$`);
    const th = pyLog(2) / K;
    decay.line([0, 2], [th, 2], { stroke: AMBER, dash: "5,4", width: 1.1 });
    decay.line([th, 0], [th, 2], { stroke: AMBER, dash: "5,4", width: 1.1 });
    decay.label(th, 0, `$t_h = ${pyFormatFixed(th, 2)}$`, { size: 12, color: AMBER, anchor: "bottom_left", dx: 6, dy: -6 });
    decay.label(1.9, 6.6, "$y = y_0 e^{-kt}$", { size: 13, anchor: "left_center" });
    diag.caption(
      "**Figure 2:** Exponential growth and decay, $y' = k y$: solutions through three initial values, " +
        "with the doubling time and half-life $\\ln 2 / |k|$ marked",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
