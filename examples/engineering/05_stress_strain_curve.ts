/** An engineering stress-strain curve with proportional range, 0.2 % offset yield, ultimate strength and fracture. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [E, SIG_S, M] = [70_000.0, 330.0, 1.5]; // MPa, MPa, curve sharpness
const [EPS_U, EPS_F, DROP] = [0.12, 0.17, 0.15]; // uniform strain, fracture strain, fractional drop
const [RED, BLUE, GREEN, INK] = ["#9C2F2F", "#1F2F57", "#2E6B3F", "#111111"];

function stress(eps: number): number {
  const r = E * eps;
  const sa = r / pyPow(1.0 + pyPow(r / SIG_S, M), 1.0 / M);
  if (eps <= EPS_U) return sa;
  const sU = stress(EPS_U);
  return sU - DROP * sU * pyPow((eps - EPS_U) / (EPS_F - EPS_U), 2);
}

function offsetYield(): [number, number] {
  let [lo, hi] = [0.002, EPS_U];
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (stress(mid) > E * (mid - 0.002)) lo = mid;
    else hi = mid;
  }
  return [lo, stress(lo)];
}

export function diagram(): Diagram {
  const [ey, sy] = offsetYield();
  // max(..., key=stress): the first maximum wins.
  let eu = (0 / 2000) * EPS_F;
  for (let i = 1; i < 2001; i++) {
    const e = (i / 2000) * EPS_F;
    if (stress(e) > stress(eu)) eu = e;
  }
  const su = stress(eu);
  const sf = stress(EPS_F);
  const pct = (e: number): number => 100 * e;
  const f0 = (v: number): string => pyFormatFixed(v, 0);
  return Diagram.run("Stress-strain curve", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 20], y: [0, 400], origin: [100.0, 480.0], size: [560.0, 360.0] });
    p.grid({ xstep: 2, ystep: 100 });
    p.axes({ xlabel: "$\\varepsilon$ (%)", ylabel: "$\\sigma$ (MPa)", xstep: 2, ystep: 100, throughZero: false });
    const curve: Pt[] = [];
    for (let i = 0; i < 601; i++) curve.push([pct((i / 600) * EPS_F), stress((i / 600) * EPS_F)]);
    p.polyline(curve, { stroke: BLUE, width: 2.6 });
    p.dot(pct(ey), sy, { radius: 4, label: `yield $\\sigma_y = ${f0(sy)}$ MPa`, dx: 14, dy: 22, anchor: "top_left", size: 13 });
    p.dot(pct(eu), su, { radius: 4, label: `UTS $\\sigma_u = ${f0(su)}$ MPa`, dx: -6, dy: -12, anchor: "bottom_right", size: 13 });
    p.dot(pct(EPS_F), sf, { radius: 4, label: "fracture", dx: 10, dy: -8, anchor: "bottom_left", size: 13 });
    p.hline(su, { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    p.label(1.0, 40, "elastic", { size: 12, anchor: "left_center", color: GREEN });
    p.label(5.5, 120, "strain hardening", { size: 12, anchor: "left_center", color: INK });
    p.label(14.0, 120, "necking", { size: 12, anchor: "left_center", color: INK });
    p.line([pct(EPS_U), 0], [pct(EPS_U), 400], { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    p.label(pct(EPS_U), 395, "uniform elongation ends", { size: 11, anchor: "right_center", dx: -6 });

    // Inset: the 0.2 % offset construction.
    const q = new Plot(diag, { x: [0, 0.8], y: [0, 400], origin: [760.0, 480.0], size: [300.0, 360.0] });
    q.frame();
    q.grid({ xstep: 0.2, ystep: 100 });
    q.axes({ xlabel: "$\\varepsilon$ (%)", ylabel: "$\\sigma$ (MPa)", xstep: 0.2, ystep: 100, throughZero: false });
    const inset: Pt[] = [];
    for (let i = 0; i < 401; i++) inset.push([pct((i / 400) * 0.008), stress((i / 400) * 0.008)]);
    q.polyline(inset, { stroke: BLUE, width: 2.4 });
    q.line([0, 0], [pct(0.0057), E * 0.0057], { stroke: GREEN, width: 1.2, dash: "4,3" });
    q.line([0.2, 0], [pct(0.002 + 380 / E), 380], { stroke: RED, width: 1.6, dash: "6,3" });
    q.dot(pct(ey), sy, { radius: 4 });
    q.label(0.2, 0, "0.2 % offset", { size: 12, anchor: "top_left", dx: 4, dy: 26, color: RED });
    q.label(0.4, E * 0.004, "slope $E$", { size: 12, anchor: "right_center", dx: -10, color: GREEN });
    q.label(pct(ey), sy, "$\\sigma_y$", { size: 13, anchor: "top_left", dx: 12, dy: 10 });
    diag.text("**Detail: offset yield**", { size: 13 }).at(910.0, 78.0, "center");
    diag
      .text(
        `$E = ${f0(E / 1000)}$ GPa, strain offset $0.002$: the line of slope $E$ ` + "starting at $\\varepsilon = 0.2\\,\\%$ meets the curve at $\\sigma_y$.",
        { size: 12 },
      )
      .at(100.0, 590.0, "left_center");
    diag.caption("**Figure 5:** Engineering stress-strain curve with proportional range, 0.2 % offset yield, ultimate strength and fracture", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
