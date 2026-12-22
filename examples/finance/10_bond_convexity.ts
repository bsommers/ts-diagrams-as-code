/** Bond price against yield: convexity, and the duration tangent that approximates it. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyRepr, pySum } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const AMBER = "#8A5A00";
const [FACE, COUPON, YEARS] = [100.0, 0.05, 10]; // annual coupons
const Y0 = 5.0; // yield at which the tangent touches, %

/** Python `f"{x:g}"` for the small floats used here. */
function g(x: number): string {
  const s = pyRepr(x);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
}

function range1(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}

function price(yPct: number): number {
  const y = yPct / 100.0;
  return pySum(range1(YEARS).map((t) => FACE * COUPON / pyPow(1 + y, t))) + FACE / pyPow(1 + y, YEARS);
}

/** Macaulay and modified duration, in years. */
function durations(yPct: number): [number, number] {
  const y = yPct / 100.0;
  const flows = range1(YEARS).map((t): [number, number] => [t, FACE * COUPON + (t === YEARS ? FACE : 0.0)]);
  const pv = pySum(flows.map(([t, c]) => c / pyPow(1 + y, t)));
  const mac = pySum(flows.map(([t, c]) => t * c / pyPow(1 + y, t))) / pv;
  return [mac, mac / (1 + y)];
}

export function diagram(): Diagram {
  const p0 = price(Y0);
  const [mac, mod] = durations(Y0);
  return Diagram.run("Bond price-yield convexity", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 12], y: [50, 160], origin: [100, 360], size: [520, 300] });
    p.grid({ xstep: 2, ystep: 20 });
    p.axes({ xlabel: "Yield $y$ (%)", ylabel: "Price", xstep: 2, ystep: 20, throughZero: false });
    const slope = -mod * p0 / 100.0; // dP/dy per percentage point
    const tangent = (y: number): number => p0 + slope * (y - Y0);
    p.area(price, 0.5, 11.0, { g: tangent, fill: "#DCE6F2", opacity: 1.0 });
    p.function(price, 0, 12, { stroke: INK, width: 2.4 });
    p.line([Y0 - 5.0, tangent(Y0 - 5.0)], [Y0 + 6.5, tangent(Y0 + 6.5)], { stroke: AMBER, width: 1.6 });
    p.dot(Y0, p0, { radius: 4.5 });
    p.label(Y0, p0, `$y = ${g(Y0)}$%, $P = ${pyFormatFixed(p0, 2)}$ (par)`, { size: 12, anchor: "bottom_left", dx: 12, dy: -12 });
    p.label(12, price(12), "price", { size: 13, anchor: "left_center", dx: 8, color: INK });
    p.label(9.6, tangent(9.6), "duration tangent", { size: 12, anchor: "top_right", dx: 0, dy: 12, color: AMBER });
    const [tx, ty] = p.px(6.3, 138);
    diag
      .text(`$D_{\\mathrm{mod}} = ${pyFormatFixed(mod, 2)}$ years, slope $= -D_{\\mathrm{mod}} P = ${pyFormatFixed(slope, 2)}$ per point`, {
        size: 12, color: AMBER,
      })
      .at(tx, ty, "left_center");
    // Convexity gap: the curve lies above its tangent on both sides.
    diag.leader("convexity gap", p.px(0.9, (price(0.9) + tangent(0.9)) / 2), p.px(2.6, 152), { size: 12 });
    diag.caption(
      `**Figure 10:** Price of a ${YEARS}-year 5% annual-coupon bond against its yield, with the tangent at ` +
        `${g(Y0)}% whose slope is the modified duration ($D_{\\mathrm{mod}} = ${pyFormatFixed(mod, 2)}$; Macaulay duration ${pyFormatFixed(mac, 2)} years).\n` +
        "The shaded gap between curve and tangent is convexity: yield falls raise the price more than duration predicts, " +
        "rises cut it less.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
