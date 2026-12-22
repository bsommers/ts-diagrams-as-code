/**
 * Euler against RK4 on y' = y, y(0) = 1, whose exact solution is e^x.
 *
 * Left: with the same coarse step h = 0.5 the Euler polygon falls visibly below
 * the exact curve while RK4 sits on it. Right: the global error at x = 3 against
 * step size on log-log axes (both axes hold base-10 logarithms). Euler's error
 * falls like h (slope 1), RK4's like h^4 (slope 4); the fitted slopes are printed
 * on the lines and checked by the script.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyFormatFixed, pyRepr, pyRound } from "../../src/py/format.js";
import { pyExp, pyLog10 } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyAssert } from "./_phase.js";

const X_END = 3.0;
const [BLUE, RED] = ["#2E6F9E", "#9C2B2B"];

function f(_x: number, y: number): number {
  return y;
}

function euler(h: number, xEnd = X_END): Pt[] {
  const n = pyRound(xEnd / h);
  let [x, y] = [0.0, 1.0];
  const out: Pt[] = [[x, y]];
  for (let i = 0; i < n; i++) {
    y += h * f(x, y);
    x += h;
    out.push([x, y]);
  }
  return out;
}

function rk4(h: number, xEnd = X_END): Pt[] {
  const n = pyRound(xEnd / h);
  let [x, y] = [0.0, 1.0];
  const out: Pt[] = [[x, y]];
  for (let i = 0; i < n; i++) {
    const k1 = f(x, y);
    const k2 = f(x + h / 2, y + (h / 2) * k1);
    const k3 = f(x + h / 2, y + (h / 2) * k2);
    const k4 = f(x + h, y + h * k3);
    y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    x += h;
    out.push([x, y]);
  }
  return out;
}

export function diagram(): Diagram {
  return Diagram.run("Euler versus RK4", { theme: "paper" }, (diag) => {
    const a = new Plot(diag, { x: [0, X_END], y: [0, 22], origin: [80, 440], size: [400, 330] });
    a.grid({ xstep: 0.5, ystep: 5 });
    a.axes({ xlabel: "$x$", ylabel: "$y$", xstep: 0.5, ystep: 5 });
    a.function(pyExp, { stroke: "#7C8AA8", width: 3.2 });
    const [e, r] = [euler(0.5), rk4(0.5)];
    a.polyline(e, { stroke: RED, width: 1.8 });
    a.polyline(r, { stroke: BLUE, width: 1.8, dash: "" });
    for (const [x, y] of e) a.dot(x, y, { radius: 3 });
    for (const [x, y] of r) {
      const [cx, cy] = a.px(x, y);
      diag.path(`M ${pyRepr(cx - 3.5)} ${pyRepr(cy - 3.5)} h 7 v 7 h -7 Z`, {
        style: new Style({ fill: "#FFFFFF", stroke: BLUE, strokeWidth: 1.4 }),
        z: 3,
      });
    }
    a.label(1.0, 17.5, "exact $e^x$", { size: 12, color: "#5A6A88", anchor: "left_center" });
    a.label(1.0, 15.0, "RK4, $h = 0.5$", { size: 12, color: BLUE, anchor: "left_center" });
    a.label(1.0, 12.5, "Euler, $h = 0.5$", { size: 12, color: RED, anchor: "left_center" });
    a.line([0.2, 17.5], [0.9, 17.5], { stroke: "#7C8AA8", width: 3.2 });
    a.line([0.2, 15.0], [0.9, 15.0], { stroke: BLUE, width: 1.8 });
    a.line([0.2, 12.5], [0.9, 12.5], { stroke: RED, width: 1.8 });
    diag.text("Same step, different accuracy", { size: 14 }).at(280, 82, "bottom_center");

    // Global error at x = 3 against h, in decades.
    const hs: number[] = [];
    for (let k = 0; k < 9; k++) hs.push(1 / 2 ** k);
    const errE = hs.map((h) => Math.abs(euler(h)[euler(h).length - 1]![1] - pyExp(X_END)));
    const errR = hs.map((h) => Math.abs(rk4(h)[rk4(h).length - 1]![1] - pyExp(X_END)));
    const [lx, le, lr] = [hs.map((h) => pyLog10(h)), errE.map((v) => pyLog10(v)), errR.map((v) => pyLog10(v))];
    const slope = (xs: number[], ys: number[]): number => (ys[ys.length - 1]! - ys[ys.length - 3]!) / (xs[xs.length - 1]! - xs[xs.length - 3]!);
    const [sE, sR] = [slope(lx, le), slope(lx, lr)];
    pyAssert(Math.abs(sE - 1) < 0.1 && Math.abs(sR - 4) < 0.15);
    const b = new Plot(diag, { x: [-2.8, 0.2], y: [-12, 2], origin: [620, 440], size: [360, 330] });
    b.grid({ xstep: 1, ystep: 2 });
    b.axes({ xlabel: "$h$", ylabel: "error", labels: false, throughZero: false, xstep: 1, ystep: 2 });
    for (const k of [-2, -1, 0]) {
      b.label(k, -12, k ? `$10^{${k}}$` : "$1$", { size: 11, anchor: "top_center", dy: 8 });
    }
    for (let k = -12; k < 3; k += 2) {
      b.label(-2.8, k, k ? `$10^{${k}}$` : "$1$", { size: 11, anchor: "right_center", dx: -7 });
    }
    b.polyline(lx.map((u, i): Pt => [u, le[i]!]), { stroke: RED, width: 1.9 });
    b.polyline(lx.map((u, i): Pt => [u, lr[i]!]), { stroke: BLUE, width: 1.9 });
    lx.forEach((u, i) => b.dot(u, le[i]!, { radius: 3 }));
    lx.forEach((u, i) => {
      const [cx, cy] = b.px(u, lr[i]!);
      diag.path(`M ${pyRepr(cx - 3.5)} ${pyRepr(cy - 3.5)} h 7 v 7 h -7 Z`, {
        style: new Style({ fill: "#FFFFFF", stroke: BLUE, strokeWidth: 1.4 }),
        z: 3,
      });
    });
    b.label(-1.4, -1.8, `Euler: slope ${pyFormatFixed(sE, 2)}`, { size: 12, color: RED, anchor: "top_left" });
    b.label(-2.1, lr[6]! - 2.5, `RK4: slope ${pyFormatFixed(sR, 2)}`, { size: 12, color: BLUE, anchor: "top_left" });
    diag.text("Error at $x = 3$ against step", { size: 14 }).at(800, 82, "bottom_center");
    diag.caption(
      "**Figure 10:** Euler and fourth-order Runge-Kutta on $y' = y$: the same step $h = 0.5$ " +
        "(left) and global error against step size, slopes 1 and 4 (right)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
