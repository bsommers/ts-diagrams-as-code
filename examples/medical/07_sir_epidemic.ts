/** SIR epidemic curves (medical domain): a susceptible-infected-recovered model integrated with RK4. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff, pyRound } from "../../src/py/format.js";
import type { Pt } from "../../src/plot.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [BLUE, RED, GREEN, AMBER] = ["#2F5FA8", "#B03A3A", "#2E6B3F", "#8A5A00"];
const GAMMA = 0.2;
const I0 = 1e-3;
const DAYS = 100.0;

type Row = [number, number, number, number];

/** RK4 for the SIR system; returns a list of (t, S, I, R). */
function simulate(r0: number, days: number = DAYS, dt = 0.1): Row[] {
  const beta = r0 * GAMMA;

  const f = (s: number, i: number): [number, number] => [-beta * s * i, beta * s * i - GAMMA * i];

  let s = 1.0 - I0;
  let i = I0;
  const out: Row[] = [[0.0, s, i, 1.0 - s - i]];
  const n = pyRound(days / dt);
  for (let k = 0; k < n; k++) {
    const [a1, b1] = f(s, i);
    const [a2, b2] = f(s + (dt / 2) * a1, i + (dt / 2) * b1);
    const [a3, b3] = f(s + (dt / 2) * a2, i + (dt / 2) * b2);
    const [a4, b4] = f(s + dt * a3, i + dt * b3);
    s += (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    i += (dt / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
    out.push([(k + 1) * dt, s, i, 1.0 - s - i]);
  }
  return out;
}

/** Python `max(rows, key=row[2])`: the first row with the largest I. */
function peak(rows: Row[]): Row {
  let best = rows[0]!;
  for (const row of rows) if (row[2] > best[2]) best = row;
  return best;
}

export function diagram(): Diagram {
  const r0 = 2.5;
  const run = simulate(r0);
  const [tPk, , iPk] = peak(run);
  const herd = 1.0 - 1.0 / r0;
  const final = run[run.length - 1]![3];
  return Diagram.run("SIR epidemic curves", { theme: "paper" }, (diag) => {
    const a = new Plot(diag, { x: [0, DAYS], y: [0, 1], origin: [100, 430], size: [470, 300] });
    a.grid({ xstep: 20, ystep: 0.25 });
    a.axes({ xlabel: "Days", ylabel: "Fraction of population", xstep: 20, ystep: 0.25, throughZero: false, arrows: false });
    a.polyline(run.map(([t, s]): Pt => [t, s]), { stroke: BLUE, width: 2.4 });
    a.polyline(run.map(([t, , i]): Pt => [t, i]), { stroke: RED, width: 2.4 });
    a.polyline(run.map(([t, , , r]): Pt => [t, r]), { stroke: GREEN, width: 2.4 });
    a.hline(1 / r0, { stroke: AMBER });
    a.label(DAYS, 1 / r0, "$S = 1/R_0$", { size: 12, anchor: "bottom_right", dy: -4, color: AMBER });
    a.dot(tPk, iPk, { radius: 4.0 });
    a.label(tPk, iPk, `peak $I = ${ff(iPk, 2)}$ at day ${ff(tPk, 0)}`, { size: 12, anchor: "bottom_left", dx: 10, dy: -6 });
    a.label(46, 0.21, "Susceptible $S$", { size: 13, anchor: "left_center", color: BLUE });
    a.label(58, 0.065, "Infected $I$", { size: 13, anchor: "left_center", color: RED });
    a.label(DAYS, final, "Recovered $R$", { size: 13, anchor: "top_right", dy: -26, color: GREEN });
    diag
      .text(
        "$R_0 = \\beta / \\gamma = 2.5$, $\\gamma = 0.2$ day$^{-1}$\n" +
          `Peak infected fraction $1 - (1 + \\ln R_0)/R_0 = ${ff(iPk, 2)}$\n` +
          `Herd-immunity threshold $1 - 1/R_0 = ${ff(herd * 100, 0)}%$\n` +
          `Final epidemic size ${ff(final * 100, 0)}% of the population`,
        { size: 12 },
      )
      .at(100, 470, "top_left");

    const b = new Plot(diag, { x: [0, DAYS], y: [0, 0.5], origin: [680, 430], size: [390, 300] });
    b.grid({ xstep: 20, ystep: 0.1 });
    b.axes({ xlabel: "Days", ylabel: "Infected fraction $I$", xstep: 20, ystep: 0.1, throughZero: false, arrows: false });
    for (const [r, colour] of [[1.5, GREEN], [2.5, RED], [4.0, BLUE]] as const) {
      const sim = simulate(r);
      b.polyline(sim.map(([t, , i]): Pt => [t, i]), { stroke: colour, width: 2.4 });
      const [tp, , ip] = peak(sim);
      b.dot(tp, ip, { radius: 3.2 });
      b.label(tp, ip, `$R_0 = ${String(r)}$`, { size: 12, anchor: "bottom_left", dx: 8, dy: -4, color: colour });
    }
    diag.caption(
      "**Figure 7:** SIR model integrated numerically. Left: with $R_0 = 2.5$ infection peaks when the susceptible fraction falls to $1/R_0$.\n" +
        "Right: a larger $R_0$ gives an earlier, taller epidemic; for $R_0 < 1$ infection would die out",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
