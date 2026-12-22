/** Black-Scholes European call price against spot, with the delta that is its slope. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyMax, pyRepr } from "../../src/py/format.js";
import { pyErf, pyExp, pyLog } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const AMBER = "#8A5A00";
const [K, R, SIGMA, T] = [100.0, 0.05, 0.20, 1.0];

/** Python `f"{x:g}"` for the small floats used here. */
function g(x: number): string {
  const s = pyRepr(x);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
}

function normCdf(x: number): number {
  return 0.5 * (1.0 + pyErf(x / Math.sqrt(2.0)));
}

function d1(s: number, t: number = T): number {
  return (pyLog(s / K) + (R + 0.5 * SIGMA ** 2) * t) / (SIGMA * Math.sqrt(t));
}

function callPrice(s: number, t: number = T): number {
  if (t <= 0) return pyMax(s - K, 0.0);
  const x1 = d1(s, t);
  const x2 = x1 - SIGMA * Math.sqrt(t);
  return s * normCdf(x1) - K * pyExp(-R * t) * normCdf(x2);
}

function delta(s: number, t: number = T): number {
  return normCdf(d1(s, t));
}

export function diagram(): Diagram {
  const s0 = K;
  const [c0, d0] = [callPrice(s0), delta(s0)];
  return Diagram.run("Black-Scholes call price and delta", { theme: "paper" }, (diag) => {
    const top = new Plot(diag, { x: [50, 150], y: [0, 60], origin: [100, 300], size: [520, 220] });
    top.grid({ xstep: 10, ystep: 20 });
    top.axes({ ylabel: "Call price $C$", xstep: 10, ystep: 20, throughZero: false, arrows: false });
    top.function((s) => pyMax(s - K, 0.0), { stroke: "#9AA3B5", width: 1.6, dash: "5,4" });
    top.function((s) => callPrice(s), { stroke: INK, width: 2.4 });
    top.function((s) => callPrice(s, 0.25), { stroke: "#4F6D9A", width: 1.6, dash: "2,3" });
    const slope = top.tangent((s) => callPrice(s), s0, { half: 32 });
    top.dot(s0, c0, { radius: 4.0 });
    top.label(s0, c0, `$C = ${pyFormatFixed(c0, 2)}$`, { size: 12, anchor: "right_center", dx: -12, dy: -12 });
    const legend: Array<[string, string, string]> = [
      ["$T = 1$ year", INK, ""], ["$T = 0.25$ year", "#4F6D9A", "2,3"],
      ["intrinsic value $\\max(S-K, 0)$", "#9AA3B5", "5,4"], ["tangent at $S = K$, slope $\\Delta$", AMBER, ""],
    ];
    legend.forEach(([name, colour, dash], k) => {
      const y = 56 - 6.5 * k;
      top.line([52, y], [60, y], { stroke: colour, width: 2.0, dash });
      top.label(62, y, name, { size: 12 });
    });

    const bot = new Plot(diag, { x: [50, 150], y: [0, 1], origin: [100, 480], size: [520, 110] });
    bot.grid({ xstep: 10, ystep: 0.5 });
    bot.axes({ xlabel: "Spot $S$", ylabel: "Delta $\\Delta = N(d_1)$", xstep: 10, ystep: 0.5, throughZero: false, arrows: false });
    bot.function((s) => delta(s), { stroke: INK, width: 2.4 });
    bot.function((s) => delta(s, 0.25), { stroke: "#4F6D9A", width: 1.6, dash: "2,3" });
    bot.vline(s0, { stroke: "#9AA3B5" });
    bot.dot(s0, d0, { radius: 4.0 });
    bot.label(s0, d0, `$\\Delta = ${pyFormatFixed(d0, 3)}$`, { size: 12, anchor: "right_center", dx: -10, dy: -12 });
    diag.caption(
      `**Figure 9:** Black-Scholes European call, strike ${g(K)}, rate ${pyFormatFixed(R * 100, 0)}%, volatility ${pyFormatFixed(SIGMA * 100, 0)}%. ` +
        "Price (top) and delta $N(d_1)$ (bottom) against the spot $S$.\n" +
        `At $S = K$ the call costs ${pyFormatFixed(c0, 2)} and its tangent has slope ${pyFormatFixed(slope, 3)} = $\\Delta$; ` +
        "a shorter expiry (dotted) hugs the intrinsic value and makes delta steeper.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
