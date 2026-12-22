/** Bode magnitude and phase of a second-order system for four damping ratios. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyAtan2, pyDegrees, pyHypot, pyLog10, pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const WN = 10.0;
const ZETAS: [number, string][] = [[0.1, "#9C2F2F"], [0.3, "#8A5A00"], [0.7, "#2E6B3F"], [1.0, "#1F2F57"]];

function magDb(w: number, z: number): number {
  const [re, im] = [pyPow(WN, 2) - pyPow(w, 2), 2 * z * WN * w];
  return 20 * pyLog10(pyPow(WN, 2) / pyHypot(re, im));
}

function phaseDeg(w: number, z: number): number {
  return -pyDegrees(pyAtan2(2 * z * WN * w, pyPow(WN, 2) - pyPow(w, 2)));
}

export function diagram(): Diagram {
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  return Diagram.run("Bode plot", { theme: "paper" }, (diag) => {
    const m = new Plot(diag, { x: [0.1, 100.0], y: [-60, 30], origin: [120.0, 330.0], size: [560.0, 240.0], xscale: "log" });
    m.grid({ ystep: 20 });
    m.axes({ xlabel: "$\\omega$ (rad/s)", ylabel: "$|H|$ (dB)", ystep: 20, throughZero: false, xlabels: false });
    m.hline(0.0, { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    m.vline(WN, { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    // Asymptotes: 0 dB, then -40 dB/decade beyond the corner.
    m.polyline([[0.1, 0.0], [WN, 0.0], [100.0, -80.0]], { stroke: "#555555", dash: "6,3", width: 1.0 });
    for (const [z, col] of ZETAS) {
      m.function((w) => magDb(w, z), 0.1, 100.0, { stroke: col, width: 2.2 });
    }
    const z0 = ZETAS[0]![0];
    const wr = WN * Math.sqrt(1 - 2 * pyPow(z0, 2));
    const mr = 1 / (2 * z0 * Math.sqrt(1 - pyPow(z0, 2)));
    m.dot(wr, 20 * pyLog10(mr), {
      radius: 3.5,
      label: `$M_r = ${f1(20 * pyLog10(mr))}$ dB at $\\omega_r = ${f1(wr)}$`,
      dx: 10,
      dy: -2,
      anchor: "bottom_left",
      size: 12,
    });
    m.label(25.0, -50.0, "$-40$ dB/dec", { size: 12, anchor: "right_center", color: "#555555" });

    const p = new Plot(diag, { x: [0.1, 100.0], y: [-200, 10], origin: [120.0, 640.0], size: [560.0, 240.0], xscale: "log" });
    p.grid({ ystep: 45 });
    p.axes({ xlabel: "$\\omega$ (rad/s)", ylabel: "$\\angle H$ ($^\\circ$)", ystep: 45, throughZero: false });
    p.hline(-90.0, { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    p.vline(WN, { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    for (const [z, col] of ZETAS) {
      p.function((w) => phaseDeg(w, z), 0.1, 100.0, { stroke: col, width: 2.2 });
    }
    p.label(WN, -90.0, "$-90^\\circ$ at $\\omega_n$", { size: 12, anchor: "left_center", dx: 8, dy: -14 });
    m.legend(
      ZETAS.map(([z, col]) => [`$\\zeta = ${String(z)}$`, col, ""] as [string, string, string]),
      [730.0, 120.0],
      { size: 13 },
    );
    diag
      .text(`$\\omega_n = ${String(WN)}$ rad/s\n$M_r = 1/(2\\zeta\\sqrt{1-\\zeta^2})$\n` + `$\\omega_r = \\omega_n\\sqrt{1-2\\zeta^2}$`, { size: 13 })
      .at(730.0, 230.0, "top_left");
    diag.caption("**Figure 10:** Bode magnitude and phase of a second-order system for four damping ratios", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
