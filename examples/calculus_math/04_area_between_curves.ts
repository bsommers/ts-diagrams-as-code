/**
 * The area between a parabola and a line.
 *
 * The crossing points are found by bisection on f - g, the area by Simpson's
 * rule on f - g between them, and one vertical strip of height f(x) - g(x) shows
 * what the integral adds up.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pySum, pyFormatG } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const STRIP = -1.5;

function f(x: number): number {
  return 4 - x * x;
}

function g(x: number): number {
  return x + 2;
}

function bisect(h: (x: number) => number, lo: number, hi: number): number {
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (h(lo) * h(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

function simpson(h: (x: number) => number, a: number, b: number, n = 2000): number {
  const step = (b - a) / n;
  const terms: number[] = [];
  for (let i = 1; i < n; i++) terms.push((i % 2 ? 4 : 2) * h(a + i * step));
  const s = h(a) + h(b) + pySum(terms);
  return (s * step) / 3;
}

export function diagram(): Diagram {
  const d = (x: number): number => f(x) - g(x);
  const [x1, x2] = [bisect(d, -3, -1), bisect(d, 0, 2)];
  const area = simpson(d, x1, x2);
  return Diagram.run("Area between two curves", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-3, 3], y: [-1, 5], origin: [70, 340], size: [420, 280] });
    p.grid({ xstep: 1, ystep: 1 });
    p.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 1, ystep: 1 });
    p.area(f, x1, x2, { g, fill: "#CFE0F5" });
    p.function(f, { stroke: "#1F2F57", width: 2.2 });
    p.function(g, { stroke: "#8A5A00", width: 2.2 });
    p.line([STRIP, g(STRIP)], [STRIP, f(STRIP)], { stroke: "#C0392B", width: 1.8 });
    for (const x of [x1, x2]) {
      p.dot(x, g(x), { radius: 3.5 });
      p.line([x, 0], [x, g(x)], { stroke: "#8A5A00", dash: "5,4", width: 1.0 });
    }
    p.label(x1, g(x1), `$(${pyFormatG(x1)}, ${pyFormatG(g(x1))})$`, { size: 12, anchor: "right_center", dx: -8, dy: -12 });
    p.label(x2, f(x2), `$(${pyFormatG(x2)}, ${pyFormatG(f(x2))})$`, { size: 12, anchor: "top_left", dx: 16, dy: 8 });
    p.label(-1.15, f(-1.15), "$y = f(x)$", { size: 13, anchor: "bottom_right", dx: -10, dy: -10 });
    p.label(2.3, g(2.3), "$y = g(x)$", { size: 13, color: "#8A5A00", anchor: "top_left", dx: 2, dy: 14 });

    diag.text("**Computed**", { size: 13 }).at(560, 130, "left_center");
    diag.text("$f(x) = 4 - x^2$", { size: 13 }).at(560, 160, "left_center");
    diag.text("$g(x) = x + 2$", { size: 13, color: "#8A5A00" }).at(560, 186, "left_center");
    diag.text(`crossings at $x = ${pyFormatG(x1)}$ and $x = ${pyFormatG(x2)}$`, { size: 13 }).at(560, 222, "left_center");
    diag.text(`red strip at $x = ${pyFormatG(STRIP)}$: $f - g = ${pyFormatG(d(STRIP))}$`, { size: 12, color: "#C0392B" }).at(560, 244, "left_center");
    diag.text("$A = \\int_{a}^{b} (f(x) - g(x))\\,dx$", { size: 13 }).at(560, 284, "left_center");
    diag.text(`$A = ${pyFormatFixed(area, 4)}$`, { size: 15 }).at(560, 318, "left_center");
    diag.caption(
      "**Figure 4:** The area between two curves is the integral of the upper minus the lower, " +
        "taken between their crossing points",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
