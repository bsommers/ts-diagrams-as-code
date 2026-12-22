/** Present value of a cash-flow stream: each flow is discounted back to today. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyMax, pyRepr, pySum } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const AMBER = "#8A5A00";
const RATE = 0.06;
const FLOWS = [100.0, 100.0, 100.0, 100.0, 1100.0]; // years 1..5: four coupons, then coupon plus principal
const [X0, DX, AXIS_Y] = [230.0, 120.0, 250.0];

/** Python `f"{x:,.{digits}f}"`. */
function comma(x: number, digits: number): string {
  const s = pyFormatFixed(x, digits);
  const [int, frac] = s.split(".");
  const neg = int!.startsWith("-");
  const body = (neg ? int!.slice(1) : int!).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + body + (frac !== undefined ? "." + frac : "");
}

export function diagram(): Diagram {
  const factors = FLOWS.map((_, i) => 1 / pyPow(1 + RATE, i + 1));
  const pvs = FLOWS.map((cf, i) => cf * factors[i]!);
  const total = pySum(pvs);
  const xs: number[] = [];
  for (let t = 0; t <= FLOWS.length; t++) xs.push(X0 + t * DX);
  return Diagram.run("Present value timeline", { theme: "paper" }, (diag) => {
    // Timeline with ticks and year labels.
    diag.connect([xs[0]! - 40, AXIS_Y], [xs[xs.length - 1]! + 50, AXIS_Y], { routing: "direct", width: 1.4, head: "stealth" });
    // The x values are floats, so Python's f-string prints them with a fraction.
    diag.path(xs.map((x) => `M ${pyRepr(x)} ${pyRepr(AXIS_Y - 4)} v 8`).join(" "), {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.2 }),
    });
    diag.text("Year $t$", { size: 13 }).at(xs[xs.length - 1]! + 56, AXIS_Y, "left_center");
    xs.forEach((x, t) => {
      diag.text(`${t}`, { size: 13 }).at(x, AXIS_Y + 10, "top_center");
    });
    diag.text("today", { size: 12, italic: true, font: "serif" }).at(xs[0]!, AXIS_Y + 30, "top_center");

    // Cash flows as upward arrows, drawn to a height that grows with the amount.
    for (let i = 0; i < FLOWS.length; i++) {
      const x = xs[i + 1]!;
      const cf = FLOWS[i]!;
      const h = 40 + 70 * pyPow(cf / pyMax(...FLOWS), 0.5);
      diag.connect([x, AXIS_Y], [x, AXIS_Y - h], { routing: "direct", width: 2.2, head: "stealth", color: INK });
      diag.text(comma(cf, 0), { size: 14 }).at(x, AXIS_Y - h - 6, "bottom_center");
    }
    diag.text("cash flow $C_t$", { size: 12, italic: true, font: "serif" }).at(xs[0]!, AXIS_Y - 60, "bottom_center");

    // Rows of the discounting table, ruled.
    const rows: Array<[string, number]> = [["discount factor $(1+r)^{-t}$", 340], ["present value $C_t (1+r)^{-t}$", 400]];
    const left = 20;
    const last = xs[xs.length - 1]!;
    for (const [label, y] of rows) {
      diag.polyline([[left, y - 24], [last + 60, y - 24]], { style: new Style({ fill: "none", stroke: "#9AA3B5", strokeWidth: 0.7 }) });
      diag.text(label, { size: 13 }).at(left, y, "left_center");
    }
    diag.polyline([[left, 424], [last + 60, 424]], { style: new Style({ fill: "none", stroke: "#9AA3B5", strokeWidth: 0.7 }) });
    for (let i = 0; i < FLOWS.length; i++) {
      const x = xs[i + 1]!;
      diag.text(pyFormatFixed(factors[i]!, 4), { size: 13 }).at(x, 340, "center");
      diag.text(comma(pvs[i]!, 2), { size: 13, color: AMBER }).at(x, 400, "center");
      // A dashed guide from the cash flow down to its present value.
      for (const [a, b] of [[AXIS_Y + 50, 324], [356, 376]] as const) {
        diag.connect([x, a], [x, b], { routing: "direct", width: 0.8, style: "dashed", head: "stealth", color: "#9AA3B5" });
      }
    }
    diag.text(`$PV = \\sum_{t=1}^{5} C_t (1+r)^{-t} = ${comma(total, 2)}$`, { size: 15, color: AMBER }).at(
      (xs[0]! + last) / 2 + 30, 450, "top_center");
    diag.text(`discount rate $r = ${pyFormatFixed(RATE * 100, 0)}%$`, { size: 13 }).at(left, 200, "left_center");
    diag.caption(
      "**Figure 3:** Present value of a five-year 10% bond with a face value of 1,000, discounted at 6%.\n" +
        "Each flow is multiplied by its discount factor; the present values sum to the price today.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
