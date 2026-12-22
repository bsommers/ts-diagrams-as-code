/**
 * The Intermediate Value Theorem and the Mean Value Theorem.
 *
 * Left: a continuous curve must reach every level k between f(a) and f(b); the
 * crossing c is found by bisection. Right: somewhere between a and b the tangent
 * is parallel to the secant; every such c is located by scanning f' for sign
 * changes of f'(x) - m and refining each by bisection.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const [A, B] = [0.5, 3.8];
const ORANGE = "#8A5A00";

function f(x: number): number {
  return 0.06 * pyPow(x, 3) - 0.1 * pyPow(x, 2) + 0.6 * x + 0.9;
}

function df(x: number): number {
  return 0.18 * pyPow(x, 2) - 0.2 * x + 0.6;
}

function bisect(h: (x: number) => number, lo: number, hi: number): number {
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (h(lo) * h(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

function roots(h: (x: number) => number, lo: number, hi: number, n = 400): number[] {
  const xs: number[] = [];
  for (let i = 0; i <= n; i++) xs.push(lo + ((hi - lo) * i) / n);
  const out: number[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const [p, q] = [xs[i]!, xs[i + 1]!];
    if (h(p) * h(q) < 0) out.push(bisect(h, p, q));
  }
  return out;
}

export function diagram(): Diagram {
  const [fa, fb] = [f(A), f(B)];
  const k = (fa + fb) / 2;
  const cIvt = roots((x) => f(x) - k, A, B)[0]!;
  const m = (fb - fa) / (B - A);
  const cMvt = roots((x) => df(x) - m, A, B);
  return Diagram.run("Intermediate and Mean Value Theorems", { theme: "paper" }, (diag) => {
    const frame = (ox: number): Plot => {
      const p = new Plot(diag, { x: [0, 4.5], y: [0, 6], origin: [ox, 330], size: [300, 260] });
      p.grid({ xstep: 1, ystep: 1 });
      p.axes({ xlabel: "$x$", xstep: 1, ystep: 1, size: 10 });
      p.function(f, { stroke: "#1F2F57", width: 2.2, lo: 0, hi: 4.5 });
      p.line([A, 0], [A, fa], { dash: "2,3", stroke: "#7C8AA8" });
      p.line([B, 0], [B, fb], { dash: "2,3", stroke: "#7C8AA8" });
      p.dot(A, fa, { radius: 3.5 });
      p.dot(B, fb, { radius: 3.5 });
      return p;
    };

    const left = frame(70);
    left.hline(k);
    left.dot(cIvt, k, { radius: 4.0 });
    left.label(4.5, k, "$k$", { size: 13, color: ORANGE, anchor: "left_center", dx: 8 });
    left.label(cIvt, k, "$c$", { size: 13, anchor: "top_left", dx: 8, dy: 8 });
    left.label(A, fa, "$f(a)$", { size: 12, anchor: "top_left", dx: 8, dy: 6 });
    left.label(B, fb, "$f(b)$", { size: 12, anchor: "bottom_right", dx: -8, dy: -6 });
    diag.text("**Intermediate Value Theorem**", { size: 13 }).at(70, 52, "left_center");
    diag
      .text(`$f(a) = ${pyFormatFixed(fa, 2)}$,  $f(b) = ${pyFormatFixed(fb, 2)}$,  $k = ${pyFormatFixed(k, 2)}$`, { size: 12 })
      .at(70, 410, "left_center");
    diag.text(`$f(c) = k$ at $c = ${pyFormatFixed(cIvt, 3)}$`, { size: 12 }).at(70, 434, "left_center");

    const right = frame(470);
    right.line([0, fa - m * A], [4.5, fa + m * (4.5 - A)], { stroke: "#7C8AA8", width: 1.3 });
    for (const c of cMvt) {
      right.tangent(f, c, { half: 1.6, width: 1.8 });
      right.dot(c, f(c), { radius: 4.0 });
      right.line([c, 0], [c, f(c)], { dash: "2,3", stroke: ORANGE });
      right.label(c, 0, "$c$", { size: 13, color: ORANGE, anchor: "top_center", dy: 22 });
    }
    diag.text("**Mean Value Theorem**", { size: 13 }).at(470, 52, "left_center");
    diag.text(`secant slope $(f(b) - f(a)) / (b - a) = ${pyFormatFixed(m, 3)}$`, { size: 12 }).at(470, 410, "left_center");
    const found = cMvt.map((c) => `$c = ${pyFormatFixed(c, 3)}$`).join(",  ");
    diag.text(`$f'(c) = ${pyFormatFixed(m, 3)}$ at ${found}`, { size: 12 }).at(470, 434, "left_center");
    diag.caption(
      "**Figure 7:** A continuous curve takes every value between its endpoint heights, and " +
        "somewhere inside the interval the tangent runs parallel to the secant",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
