/**
 * The epsilon-delta definition of a limit for f(x) = x^2 at a = 1.
 *
 * Given epsilon, the largest delta that keeps f(x) inside (L - epsilon, L + epsilon)
 * is found by inverting f on each side of a; the smaller of the two distances is
 * the delta that works. The band edges and the delta are all computed.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { fmtG } from "./_fmt.js";

const [A, EPS] = [1.0, 0.6];
const [ORANGE, BLUE] = ["#8A5A00", "#2F5799"];

function f(x: number): number {
  return x * x;
}

export function diagram(): Diagram {
  const limit = f(A);
  const left = A - Math.sqrt(limit - EPS); // distance to the left end of the x-interval
  const right = Math.sqrt(limit + EPS) - A; // distance to the right end
  const delta = Math.min(left, right);
  return Diagram.run("Epsilon-delta limit", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 2], y: [0, 3], origin: [80, 340], size: [400, 280] });
    p.axes({ xlabel: "$x$", ylabel: "$y$", labels: false });
    // The epsilon band (horizontal) and the delta band (vertical).
    p.area(() => limit + EPS, 0, 2, { g: () => limit - EPS, fill: "#F3E3C3" });
    const corners: [number, number][] = [p.px(A - delta, 0), p.px(A + delta, 0), p.px(A + delta, 3), p.px(A - delta, 3)];
    diag.polygon(corners, { style: new Style({ fill: "#CFE0F5", stroke: "none", opacity: 0.7 }), z: -2 });
    p.function(f, { stroke: "#1F2F57", width: 2.2, hi: 1.7 });
    for (const y of [limit - EPS, limit, limit + EPS]) {
      p.line([0, y], [y !== limit ? A + delta : A, y], { stroke: ORANGE, dash: "5,4", width: 1.0 });
    }
    for (const x of [A - delta, A, A + delta]) {
      p.line([x, 0], [x, f(x)], { stroke: BLUE, dash: "5,4", width: 1.0 });
    }
    // The part of the curve inside the box, drawn heavier.
    p.function(f, { lo: A - delta, hi: A + delta, stroke: "#C0392B", width: 3.0, n: 100 });
    p.dot(A, limit, { radius: 4.0 });
    for (const [y, text] of [[limit + EPS, "$L + \\varepsilon$"], [limit, "$L$"], [limit - EPS, "$L - \\varepsilon$"]] as const) {
      p.label(0, y, text, { size: 13, color: ORANGE, anchor: "right_center", dx: -8 });
    }
    for (const [x, text] of [[A - delta, "$a - \\delta$"], [A, "$a$"], [A + delta, "$a + \\delta$"]] as const) {
      p.label(x, 0, text, { size: 13, color: BLUE, anchor: "top_center", dy: 8 });
    }
    p.label(1.7, f(1.7), "$y = f(x)$", { size: 13, anchor: "left_center", dx: 10, dy: -4 });

    diag.text("**Computed**", { size: 13 }).at(560, 130, "left_center");
    diag.text("$f(x) = x^2$,  $a = 1$,  $L = 1$", { size: 13 }).at(560, 160, "left_center");
    diag.text(`$\\varepsilon = ${fmtG(EPS)}$`, { size: 13, color: ORANGE }).at(560, 196, "left_center");
    diag.text(`left reach $= ${pyFormatFixed(left, 4)}$`, { size: 13, color: BLUE }).at(560, 226, "left_center");
    diag.text(`right reach $= ${pyFormatFixed(right, 4)}$`, { size: 13, color: BLUE }).at(560, 252, "left_center");
    diag.text(`$\\delta = \\min = ${pyFormatFixed(delta, 4)}$`, { size: 14, color: BLUE }).at(560, 290, "left_center");
    diag.text("$0 < |x - a| < \\delta \\Rightarrow |f(x) - L| < \\varepsilon$", { size: 12 }).at(560, 330, "left_center");
    diag.caption(
      "**Figure 6:** For the chosen tolerance on the output, a window around the input exists " +
        "whose whole curve stays inside the band",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
