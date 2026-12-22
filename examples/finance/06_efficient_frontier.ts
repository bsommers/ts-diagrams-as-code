/** Mean-variance frontier of three assets, the tangency portfolio and the capital market line. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyRepr, pySum } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const AMBER = "#8A5A00";
const ASSETS: Array<[string, number, number]> = [["A", 5.0, 10.0], ["B", 9.0, 18.0], ["C", 13.0, 26.0]]; // name, mean %, volatility %
const CORR: Record<string, number> = { "0,1": 0.3, "0,2": 0.1, "1,2": 0.4 };
const RF = 2.0; // risk-free rate, %

function covariance(): number[][] {
  const n = ASSETS.length;
  const cov: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0.0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const rho = i === j ? 1.0 : CORR[`${Math.min(i, j)},${Math.max(i, j)}`]!;
      cov[i]![j] = rho * ASSETS[i]![2] * ASSETS[j]![2];
    }
  }
  return cov;
}

/** Solve a x = b by Gaussian elimination with partial pivoting. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    // Python max(range(c, n), key=...) keeps the first maximal row.
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    [m[c], m[piv]] = [m[piv]!, m[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = m[r]![c]! / m[c]![c]!;
      m[r] = m[r]!.map((x, k) => x - f * m[c]![k]!);
    }
  }
  const x = new Array<number>(n).fill(0.0);
  for (let r = n - 1; r >= 0; r--) {
    const terms: number[] = [];
    for (let k = r + 1; k < n; k++) terms.push(m[r]![k]! * x[k]!);
    x[r] = (m[r]![n]! - pySum(terms)) / m[r]![r]!;
  }
  return x;
}

function model(): [(m: number) => number, number, [number, number], number[]] {
  const cov = covariance();
  const mu = ASSETS.map((a) => a[1]);
  const ones = mu.map(() => 1.0);
  const inv1 = solve(cov, ones);
  const invmu = solve(cov, mu);
  const A = pySum(inv1);
  const B = pySum(inv1.map((x, i) => x * mu[i]!));
  const C = pySum(invmu.map((x, i) => x * mu[i]!));
  const d = A * C - B * B;

  const sigma = (m: number): number => Math.sqrt((A * m * m - 2 * B * m + C) / d);

  const z = solve(cov, mu.map((m) => m - RF)); // tangency weights, proportional to cov^-1 (mu - rf)
  const zs = pySum(z);
  const w = z.map((x) => x / zs);
  const muT = pySum(w.map((x, i) => x * mu[i]!));
  const terms: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) terms.push(w[i]! * cov[i]![j]! * w[j]!);
  const sigT = Math.sqrt(pySum(terms));
  return [sigma, B / A, [sigT, muT], w];
}

export function diagram(): Diagram {
  const [sigma, muGmv, [sigT, muT], w] = model();
  const sharpe = (muT - RF) / sigT;

  /** Return of the efficient portfolio with volatility s (bisection on the upper branch). */
  function sigmaInv(s: number): number {
    let [lo, hi] = [muGmv, 60.0];
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      [lo, hi] = sigma(mid) < s ? [mid, hi] : [lo, mid];
    }
    return lo;
  }
  return Diagram.run("Efficient frontier", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 32], y: [0, 18], origin: [100, 360], size: [520, 300] });
    p.grid({ xstep: 4, ystep: 2 });
    p.axes({ xlabel: "Risk $\\sigma$ (%)", ylabel: "Expected return $\\mu$ (%)", xstep: 4, ystep: 2, throughZero: false });
    // Whole minimum-variance parabola, dashed below the global minimum-variance portfolio.
    const lower: Array<[number, number]> = [];
    for (let i = 0; i < 80; i++) {
      const m = muGmv - i * 0.05;
      lower.push([sigma(m), m]);
    }
    const upper: Array<[number, number]> = [];
    for (let i = 0; i < 300; i++) {
      const m = muGmv + i * 0.05;
      upper.push([sigma(m), m]);
    }
    p.polyline(lower, { stroke: "#9AA3B5", width: 1.8, dash: "5,4" });
    p.polyline(upper, { stroke: INK, width: 2.4 });
    // Capital market line from the risk-free asset through the tangency portfolio.
    p.line([0, RF], [32, RF + sharpe * 32], { stroke: AMBER, width: 1.8 });
    p.dot(0, RF, { radius: 3.5 });
    p.label(0, RF, "risk-free $r_f$", { size: 12, anchor: "top_left", dx: 8, dy: 8 });
    p.dot(sigT, muT, { radius: 4.5 });
    p.label(sigT, muT, `tangency portfolio $T$\n($\\sigma = ${pyFormatFixed(sigT, 1)}$, $\\mu = ${pyFormatFixed(muT, 1)}$)`, {
      size: 12, anchor: "top_left", dx: 10, dy: 10,
    });
    p.dot(sigma(muGmv), muGmv, { radius: 3.5 });
    p.label(sigma(muGmv), muGmv, "minimum variance", { size: 12, anchor: "bottom_right", dx: -6, dy: -6 });
    for (const [name, m, s] of ASSETS) {
      p.dot(s, m, { radius: 3.2 });
      const left = name === "A";
      p.label(s, m, name, { size: 13, anchor: left ? "right_center" : "top_left", dx: left ? -8 : 7, dy: left ? 2 : 3 });
    }
    p.label(25, RF + sharpe * 25, "capital market line", { size: 12, anchor: "bottom_right", dy: -8, dx: -4, color: AMBER });
    p.label(28.5, 10.2, "efficient frontier", { size: 12, anchor: "top_center" });
    diag.connect(p.px(28.5, 10.0), p.px(28.5, sigmaInv(28.5)), { routing: "direct", width: 0.8, head: "stealth" });
    const wtxt = ASSETS.map(([n], i) => `${n} ${pyFormatFixed(w[i]! * 100, 0)}%`).join(", ");
    const rfG = pyRepr(RF).replace(/\.0$/, "");
    diag.caption(
      "**Figure 6:** Efficient frontier of three risky assets (means 5, 9, 13%; volatilities 10, 18, 26%), computed from the " +
        "mean-variance model.\n" +
        `The capital market line leaves $r_f = ${rfG}$% and touches the frontier at the tangency portfolio ` +
        `(${wtxt}), with Sharpe ratio ${pyFormatFixed(sharpe, 2)}.`,
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
