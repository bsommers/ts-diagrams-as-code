/** Supply and demand with the equilibrium and the consumer and producer surplus. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyRepr } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const AMBER = "#8A5A00";
const [D_INTERCEPT, D_SLOPE] = [100.0, 1.0]; // inverse demand  P = 100 - Q
const [S_INTERCEPT, S_SLOPE] = [20.0, 1.0]; // inverse supply  P = 20 + Q

/** Python `f"{x:g}"` for the small floats used here. */
function g(x: number): string {
  const s = pyRepr(x);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
}

function demand(q: number): number {
  return D_INTERCEPT - D_SLOPE * q;
}

function supply(q: number): number {
  return S_INTERCEPT + S_SLOPE * q;
}

export function diagram(): Diagram {
  const qStar = (D_INTERCEPT - S_INTERCEPT) / (D_SLOPE + S_SLOPE);
  const pStar = demand(qStar);
  const consumer = 0.5 * qStar * (D_INTERCEPT - pStar);
  const producer = 0.5 * qStar * (pStar - S_INTERCEPT);
  return Diagram.run("Supply and demand", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 100], y: [0, 105], origin: [100, 360], size: [520, 300] });
    p.axes({ xlabel: "Quantity $Q$", ylabel: "Price $P$", xstep: 20, ystep: 20, arrows: true });
    p.area(demand, 0, qStar, { g: () => pStar, fill: "#DCE6F2", opacity: 1.0 });
    p.area(() => pStar, 0, qStar, { g: supply, fill: "#F3D9D5", opacity: 1.0 });
    p.function(demand, 0, 100, { stroke: INK, width: 2.4 });
    p.function(supply, 0, 100, { stroke: "#C0392B", width: 2.4 });
    p.line([0, pStar], [qStar, pStar], { stroke: AMBER });
    p.line([qStar, 0], [qStar, pStar], { stroke: AMBER });
    p.dot(qStar, pStar, { radius: 4.5 });
    p.label(qStar, pStar, "equilibrium $E$", { size: 13, anchor: "left_center", dx: 12, dy: -14 });
    p.label(qStar, 0, `$Q^* = ${g(qStar)}$`, { size: 12, anchor: "top_center", dy: 22, color: AMBER });
    p.label(0, pStar, `$P^* = ${g(pStar)}$`, { size: 12, anchor: "right_center", dx: -30, color: AMBER });
    p.label(11, pStar + 13, `consumer\nsurplus\n$= ${g(consumer)}$`, { size: 12, anchor: "center" });
    p.label(11, pStar - 13, `producer\nsurplus\n$= ${g(producer)}$`, { size: 12, anchor: "center" });
    p.label(88, demand(88), "demand $D$", { size: 13, anchor: "bottom_left", dx: 2, dy: -8, color: INK });
    p.label(88, supply(88), "supply $S$", { size: 13, anchor: "top_left", dx: 2, dy: 8, color: "#C0392B" });
    diag.caption(
      "**Figure 8:** Linear supply and demand, $P = 100 - Q$ and $P = 20 + Q$. The market clears at " +
        `$Q^* = ${g(qStar)}$, $P^* = ${g(pStar)}$.\n` +
        "Consumer surplus (blue) is the area between demand and price; producer surplus (red) is the area between price and supply.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
