/**
 * Sine, cosine and tangent on the unit circle.
 *
 * The point P = (cos t, sin t) is placed from the angle; the sine is the vertical
 * leg, the cosine the horizontal leg, and the tangent is the length cut off on the
 * vertical line x = 1 by the ray through P. The values listed are computed from t.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyCos, pyDegrees, pyRadians, pySin, pyTan } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { fmtG } from "./_fmt.js";

const THETA = pyRadians(40);
const [BLUE, RED, GREEN, ORANGE] = ["#1F2F57", "#C0392B", "#2E8B57", "#8A5A00"];

export function diagram(): Diagram {
  const [c, s, t] = [pyCos(THETA), pySin(THETA), pyTan(THETA)];
  return Diagram.run("Unit circle construction", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-1.5, 1.8], y: [-1.4, 1.4], origin: [70, 340], size: [363, 308] });
    p.axes({ xlabel: "$x$", ylabel: "$y$", labels: false, xstep: 1, ystep: 1 });
    p.parametric(pyCos, pySin, 0, 2 * Math.PI, { stroke: BLUE, width: 2.0 });
    p.line([1, -1.4], [1, 1.4], { stroke: "#7C8AA8", dash: "5,4", width: 1.0 });
    p.line([0, 0], [1, t], { stroke: BLUE, width: 1.4 });
    p.line([c, 0], [c, s], { stroke: RED, width: 3.0 });
    p.line([0, 0], [c, 0], { stroke: GREEN, width: 3.0 });
    p.line([1, 0], [1, t], { stroke: ORANGE, width: 3.0 });
    p.parametric((a) => 0.22 * pyCos(a), (a) => 0.22 * pySin(a), 0, THETA, { stroke: BLUE, width: 1.2, n: 60 });
    p.dot(c, s, { radius: 4.0 });
    p.dot(1, 0, { radius: 3.0 });
    p.dot(1, t, { radius: 3.0 });
    p.label(0.3 * pyCos(THETA / 2), 0.3 * pySin(THETA / 2), "$\\theta$", { size: 13, anchor: "left_center", dx: 6 });
    p.label(c, s, "$P$", { size: 13, anchor: "bottom_right", dx: -8, dy: -8 });
    p.label(c, s / 2, "$\\sin\\theta$", { size: 13, color: RED, anchor: "right_center", dx: -6 });
    p.label(c / 2, 0, "$\\cos\\theta$", { size: 13, color: GREEN, anchor: "top_center", dy: 8 });
    p.label(1, t / 2, "$\\tan\\theta$", { size: 13, color: ORANGE, anchor: "left_center", dx: 8 });
    p.label(1, 0, "$1$", { size: 12, anchor: "top_left", dx: 4, dy: 6 });
    p.label(-1, 0, "$-1$", { size: 12, anchor: "top_right", dx: -4, dy: 6 });
    p.label(0, 1, "$1$", { size: 12, anchor: "bottom_left", dx: 6, dy: -2 });
    p.label(0, -1, "$-1$", { size: 12, anchor: "top_left", dx: 6, dy: 2 });

    diag.text("**Computed**", { size: 13 }).at(520, 120, "left_center");
    diag.text(`$\\theta = ${fmtG(pyDegrees(THETA))}^\\circ = ${pyFormatFixed(THETA, 4)}$ rad`, { size: 13 }).at(520, 152, "left_center");
    diag.text(`$\\cos\\theta = ${pyFormatFixed(c, 4)}$`, { size: 13, color: GREEN }).at(520, 186, "left_center");
    diag.text(`$\\sin\\theta = ${pyFormatFixed(s, 4)}$`, { size: 13, color: RED }).at(520, 212, "left_center");
    diag.text(`$\\tan\\theta = ${pyFormatFixed(t, 4)}$`, { size: 13, color: ORANGE }).at(520, 238, "left_center");
    diag.text(`$\\sin\\theta / \\cos\\theta = ${pyFormatFixed(s / c, 4)}$`, { size: 12 }).at(520, 274, "left_center");
    diag.text(`$(\\cos\\theta)^2 + (\\sin\\theta)^2 = ${pyFormatFixed(c * c + s * s, 4)}$`, { size: 12 }).at(520, 300, "left_center");
    diag.caption(
      "**Figure 9:** On the unit circle the sine and cosine are the legs of the right triangle " +
        "below a point, and the tangent is cut off by the ray on the line through 1",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
