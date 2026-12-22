/** Weak acid titration with buffer region (chemistry domain). */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyLog10, pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [CA, VA, CB] = [0.100, 25.00, 0.100];
const KA = 1.74e-5;
const PKA = -pyLog10(KA);
const KW = 1.0e-14;
const [BLUE, GREEN, GREY] = ["#1F2F57", "#2E6B3F", "#888888"];

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

function ph(vb: number): number {
  const vt = VA + vb;
  const [ca, cb] = [(CA * VA) / vt, (CB * vb) / vt];

  const f = (p: number): number => {
    const h = pyPow(10.0, -p);
    return cb + h - KW / h - (ca * KA) / (KA + h);
  };

  let [lo, hi] = [0.0, 14.0]; // f > 0 at low pH, f < 0 at high pH
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function strong(vb: number): number {
  const x = (CA * VA - CB * vb) / (VA + vb);
  return -pyLog10((x + Math.sqrt(x * x + 4 * KW)) / 2);
}

export function diagram(): Diagram {
  const [vEq, vHalf] = [(CA * VA) / CB, (CA * VA) / CB / 2];
  return Diagram.run("Weak acid titration with buffer region", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 50], y: [0, 14], origin: [90, 440], size: [560, 350] });
    p.grid({ xstep: 10, ystep: 2 });
    p.axes({ xlabel: "volume of NaOH added (mL)", ylabel: "pH", xstep: 10, ystep: 2, throughZero: false });

    // Buffer region: 10 % to 90 % neutralised, i.e. pH = pKa +/- 1.
    const [vbLo, vbHi] = [0.1 * vEq, 0.9 * vEq];
    p.area(() => 14, vbLo, vbHi, { g: () => 0, fill: "#E3EDDC", opacity: 0.8 });
    p.label((vbLo + vbHi) / 2, 13.2, "buffer region", { size: 13, anchor: "center", color: GREEN });
    p.label((vbLo + vbHi) / 2, 12.3, "pH within 1 of $\\mathrm{p}K_a$", { size: 11, anchor: "center", color: GREEN });

    p.function(strong, 0, 50, { stroke: "#9AA6C4", width: 1.5, dash: "5,4", n: 1000 });
    p.function(ph, 0, 50, { stroke: BLUE, width: 2.6, n: 800 });
    p.legend([["acetic acid (weak)", BLUE, ""], ["strong acid, same concentration", "#9AA6C4", "5,4"]], [400, 330], { size: 12 });

    p.hline(PKA, { stroke: GREY, width: 0.9 });
    p.vline(vHalf, { stroke: GREY, width: 0.9 });
    p.vline(vEq, { stroke: GREY, width: 0.9 });
    p.dot(vHalf, PKA, { radius: 4.5 });
    p.label(vHalf + 0.5, 9.0, `**half equivalence**\n$V = ${g(vHalf)}$ mL\npH = $\\mathrm{p}K_a$ = ${ff(PKA, 2)}`, { size: 12, anchor: "top_left" });
    p.dot(vEq, ph(vEq), { radius: 4.5, label: `equivalence point\n$V = ${g(vEq)}$ mL, pH ${ff(ph(vEq), 2)}`, size: 12, dx: 10, dy: 18, anchor: "top_left" });
    p.dot(0, ph(0), { radius: 3.5 });

    const x0 = 700;
    diag
      .text(
        "**Why the shape**\n" +
          `Start: $[\\ce{H+}] \\approx \\sqrt{K_a C_a}$,\npH ${ff(ph(0), 2)} (weak acid, not pH 1)\n` +
          `Buffer: $V = ${g(vbLo)}$ to $${g(vbHi)}$ mL,\n` +
          `pH ${ff(ph(vbLo), 2)} to ${ff(ph(vbHi), 2)}\n` +
          "Equivalence: only $\\ce{A-}$ left, with\n" +
          `$K_b = K_w / K_a = ${ff((KW / KA) * 1e10, 2)} \\times 10^{-10}$,\npH ${ff(ph(vEq), 2)}`,
        { size: 13 },
      )
      .at(x0, 110, "top_left");
    diag
      .text(
        "$\\mathrm{pH} = \\mathrm{p}K_a + \\log\\dfrac{[\\ce{A-}]}{[\\ce{HA}]}$\n" +
          "$\\ce{CH3COOH + OH- -> CH3COO- + H2O}$",
        { size: 13 },
      )
      .at(x0, 270, "top_left");
    diag
      .text("Phenolphthalein (8.2 to 10.0) suits this end\npoint; methyl orange (3.1 to 4.4) would\nchange colour long before it.", { size: 12 })
      .at(x0, 340, "top_left");
    diag.caption("**Figure 3:** Titration of 0.100 M acetic acid with NaOH: buffer region, half-equivalence point at pH = $\\mathrm{p}K_a$, and an equivalence point above 7", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
