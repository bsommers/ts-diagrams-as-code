/** Population dynamics: logistic growth and Lotka-Volterra predator-prey cycles. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRound } from "../../src/py/format.js";
import { pyExp, pyHypot, pyLog } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
type Row = [number, number, number];
const INK = "#1F2F57";
const [BLUE, RED, GREEN, AMBER] = ["#2F5FA8", "#B03A3A", "#2E6B3F", "#8A5A00"];
const [R, K, N0] = [0.4, 1000.0, 10.0];
const [A, B, D, G] = [1.0, 0.1, 0.075, 1.5];
const EQ: Pt = [G / D, A / B];

const lv = (x: number, y: number): Pt => [A * x - B * x * y, D * x * y - G * y];

/** RK4 for a planar system; returns [(t, x, y), ...]. */
function rk4(f: (x: number, y: number) => Pt, start: Pt, tEnd: number, dt = 0.01): Row[] {
  let [x, y] = start;
  const out: Row[] = [[0.0, x, y]];
  const n = pyRound(tEnd / dt);
  for (let i = 0; i < n; i++) {
    const k1 = f(x, y);
    const k2 = f(x + (dt / 2) * k1[0], y + (dt / 2) * k1[1]);
    const k3 = f(x + (dt / 2) * k2[0], y + (dt / 2) * k2[1]);
    const k4 = f(x + dt * k3[0], y + dt * k3[1]);
    x += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    out.push([(i + 1) * dt, x, y]);
  }
  return out;
}

/** Time for the orbit through `start` to return to it (first return, by minimum distance). */
function period(start: Pt): number {
  const run = rk4(lv, start, 12.0, 0.005);
  let best: Row | null = null;
  let bestD = 0;
  for (const row of run) {
    if (!(row[0] > 2.0)) continue;
    const d = pyHypot(row[1] - start[0], row[2] - start[1]);
    if (best === null || d < bestD) {
      best = row;
      bestD = d;
    }
  }
  return best![0];
}

export function diagram(): Diagram {
  const tInflect = pyLog((K - N0) / N0) / R;
  const peakRate = (R * K) / 4;
  const starts: Pt[] = [[10.0, 5.0], [14.0, 7.0], [18.0, 9.0]];
  const big = rk4(lv, starts[0]!, period(starts[0]!));
  const xMax = Math.ceil(Math.max(...big.map((r) => r[1])) / 10) * 10;
  const yMax = Math.ceil(Math.max(...big.map((r) => r[2])) / 5) * 5 + 5;
  const series = rk4(lv, starts[0]!, 20.0);
  const sMax = Math.ceil(Math.max(...series.map((r) => Math.max(r[1], r[2]))) / 10) * 10 + 10;

  return Diagram.run("Population dynamics", { theme: "paper" }, (diag) => {
    // ------------------------------------------------ logistic N(t)
    diag.text("**Logistic growth**", { size: 14 }).at(110, 40, "top_left");
    diag.text("$dN/dt = rN(1 - N/K)$,  $r = 0.4$ day$^{-1}$,  $K = 1000$", { size: 12 }).at(110, 64, "top_left");
    const a = new Plot(diag, { x: [0, 24], y: [0, 1100], origin: [110, 340], size: [420, 220] });
    a.grid({ xstep: 4, ystep: 200 });
    a.axes({ xlabel: "Time $t$ (days)", ylabel: "Population $N$", xstep: 4, ystep: 200, throughZero: false, arrows: false });
    a.function((t) => N0 * pyExp(R * t), { stroke: RED, width: 1.8, dash: "6,4" });
    const pts = a.solveOde((_t, n) => R * n * (1 - n / K), 0.0, N0, { x1: 24.0, steps: 480, stroke: BLUE, width: 2.6 });
    a.hline(K, { stroke: AMBER });
    a.label(24, K, "carrying capacity $K$", { size: 12, anchor: "bottom_right", dy: -4, color: AMBER });
    a.hline(K / 2, { stroke: "#9AA3B8", dash: "2,4" });
    a.vline(tInflect, { stroke: "#9AA3B8", dash: "2,4" });
    let nInf = pts[0]!;
    for (const p of pts) if (Math.abs(p[0] - tInflect) < Math.abs(nInf[0] - tInflect)) nInf = p;
    a.dot(tInflect, K / 2, { radius: 4.0, label: `inflection: $N = K/2$ at day ${pyFormatFixed(tInflect, 1)}`, size: 11, dx: 10, dy: 18, anchor: "top_left" });
    a.label(14.8, 700, "logistic", { size: 12, anchor: "left_center", color: BLUE });
    a.label(8.2, 880, "exponential, $e^{rt}$", { size: 12, anchor: "right_center", color: RED });
    if (!(Math.abs(nInf[1] - K / 2) < 8)) throw new Error("assertion failed");

    // ------------------------------------------------ growth rate vs N
    diag.text("**Growth rate is greatest at half capacity**", { size: 14 }).at(110, 396, "top_left");
    const b = new Plot(diag, { x: [0, K], y: [0, 120], origin: [110, 690], size: [420, 220] });
    b.grid({ xstep: 200, ystep: 20 });
    b.axes({ xlabel: "Population $N$", ylabel: "$dN/dt$ (per day)", xstep: 200, ystep: 20, throughZero: false, arrows: false });
    b.function((n) => R * n * (1 - n / K), { stroke: BLUE, width: 2.6 });
    b.dot(K / 2, peakRate, { radius: 4.0, label: `maximum $rK/4 = ${pyFormatFixed(peakRate, 0)}$ at $N = K/2$`, size: 11, dx: 0, dy: -12, anchor: "bottom_center" });
    b.vline(K / 2, { stroke: "#9AA3B8", dash: "2,4" });

    // ------------------------------------------------ Lotka-Volterra time series
    diag.text("**Lotka-Volterra: prey and predator**", { size: 14 }).at(660, 40, "top_left");
    diag.text("$dx/dt = ax - bxy$,  $dy/dt = dxy - gy$", { size: 12 }).at(660, 64, "top_left");
    const c = new Plot(diag, { x: [0, 20], y: [0, sMax], origin: [660, 340], size: [420, 220] });
    c.grid({ xstep: 4, ystep: 10 });
    c.axes({ xlabel: "Time $t$", ylabel: "Population", xstep: 4, ystep: 10, throughZero: false, arrows: false });
    c.hline(EQ[0], { stroke: "#A9C0DD", dash: "2,4" });
    c.hline(EQ[1], { stroke: "#E0B4B4", dash: "2,4" });
    c.polyline(series.map(([t, x]) => [t, x] as Pt), { stroke: BLUE, width: 2.4 });
    c.polyline(series.map(([t, , y]) => [t, y] as Pt), { stroke: RED, width: 2.4 });
    c.legend([["prey $x$", BLUE, ""], ["predator $y$", RED, ""]], [c.ox + 10, c.oy - c.h + 4], { size: 12 });

    // ------------------------------------------------ phase plane
    diag.text("**Phase plane: closed orbits around the equilibrium**", { size: 14 }).at(660, 396, "top_left");
    const d = new Plot(diag, { x: [0, xMax], y: [0, yMax], origin: [660, 690], size: [420, 220] });
    d.grid({ xstep: 10, ystep: 5 });
    d.axes({ xlabel: "Prey $x$", ylabel: "Predator $y$", xstep: 10, ystep: 5, throughZero: false, arrows: false });
    d.vline(EQ[0], { stroke: AMBER });
    d.hline(EQ[1], { stroke: AMBER });
    for (const s of starts) {
      d.orbit(lv, s, { tBack: 0.0, tFwd: period(s), arrows: [0.2, 0.7], steps: 800, stroke: GREEN, width: 2.0, head: 9.0 });
    }
    d.dot(EQ[0], EQ[1], { radius: 4.0 });
    d.label(xMax, EQ[1], "$dx/dt = 0$", { size: 11, anchor: "bottom_right", dy: -3, color: AMBER });
    d.label(EQ[0], yMax, "$dy/dt = 0$", { size: 11, anchor: "top_left", dx: 5, dy: 4, color: AMBER });

    diag.caption(
      "**Figure 10:** Left: unchecked exponential growth versus logistic growth, where the rate is greatest at $N = K/2$. Right: Lotka-Volterra cycles; the predator peak\n" +
        "lags the prey peak, and the phase-plane orbits are closed curves around $(g/d,\\ a/b)$ (amber lines are the nullclines, meeting at the equilibrium)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
