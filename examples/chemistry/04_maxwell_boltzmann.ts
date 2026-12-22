/** Maxwell-Boltzmann distribution (chemistry domain). */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyErf, pyExp, pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const R = 8.314e-3; // kJ / (mol K)
const EA = 10.0; // activation energy, kJ/mol
const TEMPS: [number, string, string][] = [[300.0, "#1F2F57", "#9FB2DB"], [600.0, "#9C2F2F", "#E3A5A5"]];
const INK = "#111111";

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

function f(e: number, t: number): number {
  const rt = R * t;
  return (2 / Math.sqrt(Math.PI)) * pyPow(rt, -1.5) * Math.sqrt(e) * pyExp(-e / rt);
}

/** Fraction of molecules with E > ea. */
function tail(t: number, ea = EA): number {
  const x = ea / (R * t);
  // math.erfc(sqrt(x)); src/py/math.ts has no erfc, so it is 1 - erf here.
  return 1 - pyErf(Math.sqrt(x)) + 2 * Math.sqrt(x / Math.PI) * pyExp(-x);
}

export function diagram(): Diagram {
  return Diagram.run("Maxwell-Boltzmann distribution", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 40], y: [0, 0.22], origin: [90, 440], size: [560, 350] });
    p.grid({ xstep: 10, ystep: 0.05 });
    p.axes({ xlabel: "kinetic energy $E$ (kJ/mol)", ylabel: "fraction per kJ/mol, $f(E)$", xstep: 10, ystep: 0.05, throughZero: false });
    for (const [t, , fill] of [...TEMPS].reverse()) {
      p.area((e) => f(e, t), EA, 40, { fill, opacity: 0.9 });
    }
    p.vline(EA, { stroke: INK, width: 1.3 });
    for (const [t, line] of TEMPS) {
      p.function((e) => f(e, t), 0, 40, { stroke: line, width: 2.6 });
    }
    p.label(EA, 0.21, `$E_a = ${g(EA)}$ kJ/mol`, { size: 13, anchor: "left_center", dx: 8 });
    p.label(4.2, 0.17, "300 K", { size: 13, anchor: "left_center", color: TEMPS[0]![1] });
    p.label(18, 0.035, "600 K", { size: 13, anchor: "bottom_center", color: TEMPS[1]![1] });

    const x0 = 700;
    diag.text("**Molecules able to react ($E > E_a$)**", { size: 13 }).at(x0, 110, "top_left");
    TEMPS.forEach(([t, line], k) => {
      const y = 140 + 34 * k;
      diag.text(`$T = ${g(t)}$ K:  ${ff(100 * tail(t), 1)} %\n$RT = ${ff(R * t, 2)}$ kJ/mol`, { size: 13, color: line }).at(x0, y, "top_left");
    });
    diag
      .text(
        `Doubling $T$ multiplies the fraction by about ${ff(tail(600) / tail(300), 0)}:\n` +
          "the tail grows, although the mean energy\n" +
          "$\\tfrac{3}{2}RT$ only doubles (3.7 to 7.5 kJ/mol).",
        { size: 13 },
      )
      .at(x0, 235, "top_left");
    diag
      .text("Peak at $E = RT/2$, so the hotter curve\n" + "is lower, broader and shifted right;\n" + "both enclose an area of 1.", { size: 13 })
      .at(x0, 320, "top_left");
    diag
      .text("A catalyst that lowers $E_a$ moves the\nvertical line left and shades more area.", { size: 13 })
      .at(x0, 380, "top_left");
    diag.caption("**Figure 4:** Maxwell-Boltzmann energy distributions at 300 K and 600 K; the shaded tails are the molecules with energy above $E_a$", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
