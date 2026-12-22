/**
 * Upper and lower sums squeezing the integral of x^2 on [0, 2].
 *
 * For an increasing function the lower sum uses left heights and the upper sum
 * right heights. Doubling the number of strips shows both closing in on the exact
 * value 8/3, which is computed from the antiderivative x^3 / 3.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const [A, B] = [0.0, 2.0];
const COUNTS = [4, 8, 16];
const SIZE: [number, number] = [200.0, 170.0];

function f(x: number): number {
  return x * x;
}

function antiderivative(x: number): number {
  return pyPow(x, 3) / 3;
}

export function diagram(): Diagram {
  const exact = antiderivative(B) - antiderivative(A);
  return Diagram.run("Upper and lower sums", { theme: "paper" }, (diag) => {
    COUNTS.forEach((n, i) => {
      const ox = 70 + i * 280;
      const p = new Plot(diag, { x: [0, 2.4], y: [0, 4.4], origin: [ox, 340], size: SIZE });
      p.grid({ xstep: 1, ystep: 1 });
      p.axes({ xstep: 1, ystep: 1, size: 10 });
      const upper = p.bars(A, B, f, n, { rule: "upper", fill: "#F1D9A8", stroke: "#8A5A00", width: 0.7 });
      const lower = p.bars(A, B, f, n, { rule: "lower", fill: "#A9C2E4", stroke: "#1F2F57", width: 0.7 });
      p.function(f, { stroke: "#1F2F57", width: 2.0, lo: A, hi: B });
      const top = 340 - SIZE[1] - 30;
      diag.text(`**$n = ${n}$ strips**`, { size: 13 }).at(ox, top, "left_center");
      diag.text(`$L_n = ${pyFormatFixed(lower, 4)}$`, { size: 12, color: "#1F2F57" }).at(ox, 392, "left_center");
      diag.text(`$U_n = ${pyFormatFixed(upper, 4)}$`, { size: 12, color: "#8A5A00" }).at(ox, 416, "left_center");
      diag.text(`$U_n - L_n = ${pyFormatFixed(upper - lower, 4)}$`, { size: 12 }).at(ox, 440, "left_center");
    });
    diag
      .text("$L_n \\leq \\int_0^2 x^2\\,dx \\leq U_n$,   exact value $= " + `${pyFormatFixed(exact, 4)}$ (8 / 3)`, { size: 14 })
      .at(70, 490, "left_center");
    diag.caption(
      "**Figure 3:** Lower sums (blue) and upper sums (orange) squeeze the integral as the strips " +
        "get thinner; the gap shrinks in proportion to the strip width",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
