/** Mohr's circle for plane stress with principal stresses, maximum shear and principal angle. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pyFormatG } from "../../src/py/format.js";
import { pyAtan2, pyCos, pyDegrees, pyHypot, pySin } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [SX, SY, TXY] = [80.0, -20.0, 30.0];
const [BLUE, GREEN, RED, INK] = ["#1F2F57", "#2E6B3F", "#9C2F2F", "#111111"];

export function diagram(): Diagram {
  const c = (SX + SY) / 2;
  const r = pyHypot((SX - SY) / 2, TXY);
  const [s1, s2] = [c + r, c - r];
  const twoTp = pyAtan2(TXY, (SX - SY) / 2); // angle from the X radius to the sigma axis
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  const f2 = (v: number): string => pyFormatFixed(v, 2);
  return Diagram.run("Mohr's circle", { theme: "paper" }, (diag) => {
    // Same pixels per MPa on both axes: 3 px/MPa (190 x 160 MPa window).
    const p = new Plot(diag, { x: [-70, 120], y: [-80, 80], origin: [110.0, 540.0], size: [570.0, 480.0] });
    p.grid({ xstep: 20, ystep: 20 });
    const ylab = new Map<number, string>();
    for (let v = -80; v < 81; v += 20) ylab.set(v, `$${pyFormatG(0 - v)}$`);
    p.axes({ xlabel: "$\\sigma$ (MPa)", ylabel: "$\\tau$ (MPa, + down)", xstep: 20, ystep: 20, ytickLabels: ylab, size: 11, throughZero: false });
    p.hline(0.0, { stroke: INK, dash: "", width: 1.1 });
    p.vline(0.0, { stroke: INK, dash: "", width: 1.1 });
    p.parametric((t) => c + r * pyCos(t), (t) => r * pySin(t), 0, 2 * Math.PI, { stroke: BLUE, width: 2.4 });
    // Plot-y is minus tau, so X(sx, +txy) sits below the axis.
    const [X, Y]: [Pt, Pt] = [[SX, -TXY], [SY, TXY]];
    p.line(X, Y, { stroke: INK, width: 1.4 });
    p.line([c, -r], [c, r], { stroke: "#8A8A8A", dash: "4,3", width: 0.9 });
    p.dot(c, 0, { radius: 3.5 });
    p.dot(X[0], X[1], { radius: 4.5, label: `$X\\,(${pyFormatG(SX)},\\ ${pyFormatG(TXY)})$`, dx: 10, dy: 6, anchor: "top_left", size: 13 });
    p.dot(Y[0], Y[1], { radius: 4.5, label: `$Y\\,(${pyFormatG(SY)},\\ ${pyFormatG(-TXY)})$`, dx: -10, dy: -6, anchor: "bottom_right", size: 13 });
    p.dot(s1, 0, { radius: 4.5, fill: GREEN, stroke: GREEN });
    p.dot(s2, 0, { radius: 4.5, fill: GREEN, stroke: GREEN });
    p.label(s1, 0, `$\\sigma_1 = ${f1(s1)}$`, { dx: 8, dy: -12, anchor: "bottom_left", size: 13, color: GREEN });
    p.label(s2, 0, `$\\sigma_2 = ${f1(s2)}$`, { dx: -6, dy: -12, anchor: "bottom_right", size: 13, color: GREEN });
    p.dot(c, r, { radius: 4.5, fill: RED, stroke: RED });
    p.label(c, r, `$\\tau_{max} = ${f1(r)}$`, { dx: 10, dy: -12, anchor: "bottom_left", size: 13, color: RED });
    p.label(c, 0, `$\\sigma_c = ${pyFormatG(c)}$`, { dx: -6, dy: 8, anchor: "top_right", size: 12 });
    // Angle 2 theta_p between CX and the sigma axis.
    const o = p.px(c, 0);
    const rad = 44.0;
    const a0: Pt = [o[0] + rad, o[1]];
    const a1: Pt = [o[0] + rad * pyCos(twoTp), o[1] + rad * pySin(twoTp)];
    diag.path(`M ${f2(a0[0])} ${f2(a0[1])} A ${pyRepr(rad)} ${pyRepr(rad)} 0 0 1 ${f2(a1[0])} ${f2(a1[1])}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }),
    });
    diag.text("$2\\theta_p$", { size: 13 }).at(o[0] + rad + 8, o[1] + 14, "left_center");

    const res =
      `$\\sigma_c = ${pyFormatG(c)}$ MPa,  $R = ${f1(r)}$ MPa\n` +
      `$\\sigma_1 = ${f1(s1)}$ MPa,  $\\sigma_2 = ${f1(s2)}$ MPa\n` +
      `$\\tau_{max} = R = ${f1(r)}$ MPa\n` +
      `$\\theta_p = ${f1(pyDegrees(twoTp) / 2)}^\\circ$ from the $x$ face`;
    diag.text(res, { size: 13 }).at(710.0, 190.0, "top_left");
    diag.text(`Given: $\\sigma_x = ${pyFormatG(SX)}$, $\\sigma_y = ${pyFormatG(SY)}$, $\\tau_{xy} = ${pyFormatG(TXY)}$ MPa`, { size: 13 }).at(710.0, 150.0, "top_left");
    diag.caption("**Figure 6:** Mohr's circle for plane stress with principal stresses, maximum shear and principal angle", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
