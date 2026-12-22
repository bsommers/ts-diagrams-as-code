/**
 * The anatomy of a parabola y = a x^2 + b x + c.
 *
 * Vertex, axis, roots, focus and directrix are all computed from the three
 * coefficients. A point P on the curve shows the defining property: its distance
 * to the focus equals its distance to the directrix.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyFormatG, pyFormatGSigned } from "../../src/py/format.js";
import { pyHypot } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const [A, B, C] = [0.2, -0.4, -1.6];
const PX = 3.4; // the abscissa of the sample point P
const [BLUE, ORANGE, , GREEN] = ["#1F2F57", "#8A5A00", "#C0392B", "#2E8B57"];

export function diagram(): Diagram {
  const f = (x: number): number => A * x * x + B * x + C;
  const h = -B / (2 * A);
  const k = f(h);
  const disc = B * B - 4 * A * C;
  const [r1, r2] = [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)];
  const pdist = 1 / (4 * A);
  const focus: [number, number] = [h, k + pdist];
  const directrix = k - pdist;
  const py = f(PX);
  const toFocus = pyHypot(PX - focus[0], py - focus[1]);
  const toDirectrix = py - directrix;
  return Diagram.run("Anatomy of a parabola", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-3, 5], y: [-4, 4], origin: [70, 340], size: [440, 300] });
    p.grid({ xstep: 1, ystep: 1 });
    p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1, labels: false });
    p.function(f, { stroke: BLUE, width: 2.4 });
    p.line([h, -4], [h, 4], { stroke: "#7C8AA8", dash: "6,4", width: 1.0 });
    p.line([-3, directrix], [5, directrix], { stroke: ORANGE, width: 1.5 });
    p.line([PX, py], focus, { stroke: GREEN, width: 1.5 });
    p.line([PX, py], [PX, directrix], { stroke: GREEN, width: 1.5 });
    p.dot(h, k, { radius: 4.0 });
    p.dot(focus[0], focus[1], { radius: 4.0 });
    p.dot(r1, 0, { radius: 4.0 });
    p.dot(r2, 0, { radius: 4.0 });
    p.dot(PX, py, { radius: 4.0 });
    p.label(h, k, `vertex $(${pyFormatG(h)}, ${pyFormatG(k)})$`, { size: 12, anchor: "top_left", dx: 10, dy: 8 });
    p.label(focus[0], focus[1], `focus $(${pyFormatG(focus[0])}, ${pyFormatG(focus[1])})$`, { size: 12, color: GREEN, anchor: "top_left", dx: 8, dy: 7 });
    p.label(r1, 0, `$(${pyFormatG(r1)}, 0)$`, { size: 12, anchor: "top_center", dx: -12, dy: 10 });
    p.label(r2, 0, `$(${pyFormatG(r2)}, 0)$`, { size: 12, anchor: "top_center", dy: 10 });
    p.label(PX, py, "$P$", { size: 13, anchor: "top_left", dx: 8, dy: 6 });
    p.label(-3, directrix, `directrix $y = ${pyFormatG(directrix)}$`, { size: 12, color: ORANGE, anchor: "bottom_left", dx: 8, dy: -5 });
    p.label(h, 4, "axis $x = 1$", { size: 12, color: "#566180", anchor: "left_center", dx: 8, dy: 14 });

    diag.text("**Computed**", { size: 13 }).at(590, 110, "left_center");
    const rows = [
      `$y = ${pyFormatG(A)}x^2 ${pyFormatGSigned(B)}x ${pyFormatGSigned(C)}$`.replaceAll("-", "\u2212"),
      `vertex $x = -b / 2a = ${pyFormatG(h)}$`,
      `$y$ at vertex $= ${pyFormatG(k)}$`,
      `$b^2 - 4ac = ${pyFormatG(disc)}$`,
      `roots $x = ${pyFormatG(r1)}$ and $${pyFormatG(r2)}$`,
      `$1 / 4a = ${pyFormatG(pdist)}$`,
      `focus height $= ${pyFormatG(focus[1])}$`,
      `directrix $y = ${pyFormatG(directrix)}$`,
    ];
    rows.forEach((row, i) => {
      diag.text(row, { size: 12 }).at(590, 140 + 26 * i, "left_center");
    });
    diag.text(`$|PF| = ${pyFormatFixed(toFocus, 3)}$`, { size: 13, color: GREEN }).at(590, 360, "left_center");
    diag.text(`distance to directrix $= ${pyFormatFixed(toDirectrix, 3)}$`, { size: 13, color: GREEN }).at(590, 386, "left_center");
    diag.caption(
      "**Figure 8:** The vertex, roots, focus and directrix of a parabola follow from its three " +
        "coefficients, and every point on the curve is equally far from focus and directrix",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
