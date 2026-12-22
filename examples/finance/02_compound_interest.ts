/** Growth of 1,000 at several annual rates. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const AMBER = "#8A5A00";

const PRINCIPAL = 1000.0;
const YEARS = 30;
const RATES: Array<[number, string]> = [[0.02, "#7C8AA8"], [0.04, "#4F6D9A"], [0.06, "#2E8B57"], [0.08, AMBER], [0.10, "#C0392B"]];

function value(rate: number, t: number): number {
  return PRINCIPAL * pyPow(1 + rate, t);
}

export function diagram(): Diagram {
  return Diagram.run("Compound interest growth", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, YEARS], y: [0, 18000], origin: [100, 360], size: [560, 300] });
    p.grid({ xstep: 6, ystep: 3000 });
    p.axes({ xlabel: "Years $t$", ylabel: "Value", xstep: 6, ystep: 3000, throughZero: false });
    for (const [rate, colour] of RATES) {
      p.function((t) => value(rate, t), 0, YEARS, { stroke: colour, width: 2.0 });
      p.label(YEARS, value(rate, YEARS), `${pyFormatFixed(rate * 100, 0)}%`, { size: 12, dx: 8, color: colour });
    }
    const [tx, ty] = p.px(1, 17500);
    diag.text("$A(t) = P(1 + r)^t$ with $P = 1{,}000$", { size: 13 }).at(tx, ty, "top_left");
    diag.caption(
      "**Figure 2:** Compound interest. A principal of 1,000 grows as $P(1+r)^t$ at annual rates of 2% to 10%.\n" +
        "After 30 years 1,000 has become 1,811 at 2% and 17,449 at 10%.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
