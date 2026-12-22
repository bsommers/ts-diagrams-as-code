/** Yearly interest and principal paid on a 30-year fixed-rate mortgage. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pySum } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [LOAN, RATE, YEARS] = [200_000.0, 0.06, 30];
const [PRINCIPAL_FILL, INTEREST_FILL] = ["#8FB3DE", "#E3A9A0"];

/** Python `f"{x:,.{digits}f}"`. */
function comma(x: number, digits: number): string {
  const [int, frac] = pyFormatFixed(x, digits).split(".");
  const neg = int!.startsWith("-");
  const body = (neg ? int!.slice(1) : int!).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + body + (frac !== undefined ? "." + frac : "");
}

/** Monthly payment, and (interest, principal) summed per year. */
function schedule(): [number, Array<[number, number]>] {
  const r = RATE / 12;
  const n = YEARS * 12;
  const payment = LOAN * r / (1 - pyPow(1 + r, -n));
  let balance = LOAN;
  const years: Array<[number, number]> = [];
  for (let y = 0; y < YEARS; y++) {
    let interest = 0.0;
    let principal = 0.0;
    for (let m = 0; m < 12; m++) {
      const i = balance * r;
      interest += i;
      principal += payment - i;
      balance -= payment - i;
    }
    years.push([interest, principal]);
  }
  return [payment, years];
}

export function diagram(): Diagram {
  const [payment, years] = schedule();
  const paid = payment * 12;
  const totalInterest = pySum(years.map(([i]) => i));
  return Diagram.run("Amortization schedule", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, YEARS + 1], y: [0, 20000], origin: [100, 340], size: [580, 280] });
    p.grid({ xstep: 5, ystep: 4000 });
    p.axes({ xlabel: "Year", ylabel: "Paid in the year", xstep: 5, ystep: 4000, throughZero: false, arrows: false });
    years.forEach(([interest, principal], idx) => {
      const k = idx + 1;
      const half = 0.38;
      const bands: Array<[number, number, string]> = [[0.0, interest, INTEREST_FILL], [interest, interest + principal, PRINCIPAL_FILL]];
      for (const [lo, hi, fill] of bands) {
        const pts = [p.px(k - half, lo), p.px(k - half, hi), p.px(k + half, hi), p.px(k + half, lo)];
        diag.polygon(pts, { style: new Style({ fill, stroke: INK, strokeWidth: 0.7 }), z: 0 });
      }
    });
    p.hline(paid, { stroke: "#8A5A00" });
    p.label(YEARS + 1, paid, `payments ${comma(paid, 0)} a year`, { size: 12, anchor: "bottom_right", dy: -4, dx: -2 });
    // Legend.
    const legend: Array<[string, string]> = [["Interest", INTEREST_FILL], ["Principal", PRINCIPAL_FILL]];
    legend.forEach(([name, fill], k) => {
      const [x, y] = p.px(1, 19000 - k * 1800);
      diag.polygon([[x, y - 6], [x + 18, y - 6], [x + 18, y + 6], [x, y + 6]], {
        style: new Style({ fill, stroke: INK, strokeWidth: 0.7 }),
      });
      diag.text(name, { size: 12 }).at(x + 26, y, "left_center");
    });
    diag.caption(
      `**Figure 7:** Amortization of a ${comma(LOAN, 0)} loan at ${pyFormatFixed(RATE * 100, 0)}% over ${YEARS} years ` +
        `(monthly payment ${comma(payment, 2)}, paid annually ${comma(paid, 0)}).\n` +
        `Early payments are mostly interest; total interest over the term is ${comma(totalInterest, 0)}.`,
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
