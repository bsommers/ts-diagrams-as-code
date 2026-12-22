/** Strong acid - strong base titration (chemistry domain). */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyLog10 } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [CA, VA, CB] = [0.100, 25.00, 0.100]; // mol/L, mL, mol/L
const KW = 1.0e-14;
const [RED, BLUE] = ["#9C2F2F", "#1F2F57"];

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

/** pH after `vb` mL of base has been added. */
function ph(vb: number): number {
  const x = (CA * VA - CB * vb) / (VA + vb); // excess [H+] (negative: excess OH-)
  const h = (x + Math.sqrt(x * x + 4 * KW)) / 2;
  return -pyLog10(h);
}

export function diagram(): Diagram {
  const vEq = (CA * VA) / CB;
  return Diagram.run("Strong acid - strong base titration", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 50], y: [0, 14], origin: [90, 440], size: [560, 350] });
    p.grid({ xstep: 10, ystep: 2 });
    p.axes({ xlabel: "volume of NaOH added (mL)", ylabel: "pH", xstep: 10, ystep: 2, throughZero: false });

    // Indicator transition ranges as horizontal bands.
    p.band(() => 3.1, () => 4.4, { fill: "#F2DCDC" });
    p.band(() => 8.2, () => 10.0, { fill: "#E7DCF2" });
    p.label(50, 3.75, "methyl orange (3.1 to 4.4)", { size: 11, anchor: "right_center", dx: -8, color: RED });
    p.label(50, 9.1, "phenolphthalein (8.2 to 10.0)", { size: 11, anchor: "right_center", dx: -8, color: "#5B3A8A" });

    p.hline(7, { stroke: "#888888", width: 0.9 });
    p.vline(vEq, { stroke: "#888888", width: 0.9 });
    p.function(ph, 0, 50, { stroke: BLUE, width: 2.6, n: 1200 });
    p.dot(vEq, ph(vEq), { radius: 4.5, label: `equivalence point\n$V = ${g(vEq)}$ mL, pH ${ff(ph(vEq), 2)}`, size: 12, dx: 10, dy: 18, anchor: "top_left" });
    p.dot(0, ph(0), { radius: 3.5, label: `start: pH ${ff(ph(0), 2)}`, size: 12, dx: 8, dy: -8, anchor: "bottom_left" });
    p.dot(24.9, ph(24.9), { radius: 3.0 });
    p.dot(25.1, ph(25.1), { radius: 3.0 });

    const x0 = 700;
    diag
      .text(
        "**Reading the curve**\n" +
          `Start: $[\\ce{H+}] = 0.100$ M, pH ${ff(ph(0), 2)}\n` +
          `$V = 24.9$ mL: pH ${ff(ph(24.9), 2)}\n` +
          `$V = 25.0$ mL: pH ${ff(ph(25.0), 2)}\n` +
          `$V = 25.1$ mL: pH ${ff(ph(25.1), 2)}\n` +
          `$V = 50$ mL: pH ${ff(ph(50), 2)}`,
        { size: 13 },
      )
      .at(x0, 110, "top_left");
    diag
      .text(
        "A 0.2 mL change (a few drops) around the\n" +
          `end point moves the pH by ${ff(ph(25.1) - ph(24.9), 1)} units, so\n` +
          "either indicator band marks it sharply.",
        { size: 13 },
      )
      .at(x0, 250, "top_left");
    diag
      .text("$\\ce{HCl + NaOH -> NaCl + H2O}$\n" + "$C_a V_a = C_b V_b$ at equivalence", { size: 13 })
      .at(x0, 350, "top_left");
    diag.caption("**Figure 2:** Titration curve of 25.00 mL of 0.100 M HCl with 0.100 M NaOH: a steep jump through pH 7 at the equivalence point", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
