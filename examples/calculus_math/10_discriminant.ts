/**
 * The three cases of the quadratic discriminant.
 *
 * Three parabolas y = x^2 - 2x + c differ only in c. Their discriminants
 * b^2 - 4ac are computed, and the roots are drawn only where the discriminant
 * allows real ones: two crossings, one touching point, or none.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyFormatG, pyFormatGSigned } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const [A, B] = [1.0, -2.0];
const CASES: [number, string][] = [[-1.0, "#1F2F57"], [1.0, "#2E8B57"], [3.0, "#C0392B"]];
const SIZE: [number, number] = [210.0, 220.0];

export function diagram(): Diagram {
  return Diagram.run("Discriminant cases of a quadratic", { theme: "paper" }, (diag) => {
    CASES.forEach(([c, colour], i) => {
      const ox = 60 + i * 290;
      const disc = B * B - 4 * A * c;
      const f = (x: number): number => A * x * x + B * x + c;
      const p = new Plot(diag, { x: [-1.5, 3.5], y: [-2, 6], origin: [ox, 340], size: SIZE });
      p.grid({ xstep: 1, ystep: 2 });
      p.axes({ xstep: 1, ystep: 2, size: 10 });
      p.function(f, { stroke: colour, width: 2.4 });
      const h = -B / (2 * A);
      p.dot(h, f(h), { radius: 3.5 });
      let roots: number[];
      let kind: string;
      let note: string;
      if (disc > 0) {
        roots = [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)];
        [kind, note] = ["$b^2 - 4ac > 0$", "two real roots"];
      } else if (disc === 0) {
        roots = [-B / (2 * A)];
        [kind, note] = ["$b^2 - 4ac = 0$", "one repeated root"];
      } else {
        [roots, kind, note] = [[], "$b^2 - 4ac < 0$", "no real roots"];
      }
      for (const r of roots) p.dot(r, 0, { radius: 4.5 });
      const capitalized = note.charAt(0).toUpperCase() + note.slice(1).toLowerCase();
      diag.text(`**${capitalized}**`, { size: 13, color: colour }).at(ox, 340 - SIZE[1] - 58, "left_center");
      diag.text(kind, { size: 12 }).at(ox, 340 - SIZE[1] - 36, "left_center");
      diag.text(`$y = x^2 ${pyFormatGSigned(B)}x ${pyFormatGSigned(c)}$`.replaceAll("-", "\u2212"), { size: 12 }).at(ox, 382, "left_center");
      diag.text(`$b^2 - 4ac = ${pyFormatG(disc)}$`, { size: 12, color: colour }).at(ox, 406, "left_center");
      if (roots.length) {
        const shown = roots.map((r) => pyFormatFixed(r, 3).replace(/0+$/, "").replace(/\.$/, "").replaceAll("-", "\u2212")).join("$ and $");
        diag.text(`$x = ${shown}$`, { size: 12 }).at(ox, 430, "left_center");
      } else {
        const [re, im] = [-B / (2 * A), Math.sqrt(-disc) / (2 * A)];
        diag.text(`$x = ${pyFormatG(re)} \\pm ${pyFormatFixed(im, 3)}\\,i$`.replaceAll(".000", ""), { size: 12 }).at(ox, 430, "left_center");
      }
    });
    diag.caption(
      "**Figure 10:** The sign of the discriminant decides whether the parabola crosses the " +
        "axis twice, touches it once, or stays clear of it",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
