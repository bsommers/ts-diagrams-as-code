/**
 * The first five harmonics of a string fixed at both ends.
 *
 * Mode n has n half-wavelengths between the fixed ends, wavelength 2L/n and frequency n f1; the
 * nodes sit at x = kL/n. Each trace shows the extreme displacements (solid) and a partway
 * snapshot (dashed).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyG } from "./_fmt.js";

type Pt = [number, number];

const [L_PX, X0] = [460.0, 190.0];
const [AMP, PITCH, TOP] = [26.0, 84.0, 90.0];
const HARMONICS = 5;
const [F1, LENGTH_M] = [110.0, 0.65]; // fundamental (Hz) and string length (m); v = 2 L f1
const [INK, BLUE] = ["#111111", "#1F2F57"];

function curve(n: number, y0: number, phase: number, steps = 160): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    pts.push([X0 + u * L_PX, y0 - AMP * phase * pySin(n * Math.PI * u)]);
  }
  return pts;
}

export function diagram(): Diagram {
  const v = 2 * LENGTH_M * F1;
  return Diagram.run("Standing waves on a string", { theme: "paper" }, (diag) => {
    for (let n = 1; n <= HARMONICS; n++) {
      const y0 = TOP + (n - 1) * PITCH;
      const ends: [number, number][] = [[X0, -1], [X0 + L_PX, 1]];
      for (const [x, side] of ends) {
        // fixed ends: a wall with hatching
        diag.polyline([[x, y0 - AMP - 10], [x, y0 + AMP + 10]], { style: new Style({ stroke: INK, strokeWidth: 2.0 }) });
        const parts: string[] = [];
        for (let k = 0; k < Math.trunc((2 * AMP + 20) / 8); k++) {
          parts.push(`M ${pyFormatFixed(x, 1)} ${pyFormatFixed(y0 - AMP - 10 + 8 * k, 1)} l ${side * 7} 7`);
        }
        diag.path(parts.join(" "), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.8 }) });
      }
      diag.polyline([[X0, y0], [X0 + L_PX, y0]], { style: new Style({ stroke: "#B5B9C4", strokeWidth: 0.8 }), obstacle: false });
      diag.polyline(curve(n, y0, 1.0), { style: new Style({ stroke: BLUE, strokeWidth: 2.0 }) });
      diag.polyline(curve(n, y0, -1.0), { style: new Style({ stroke: BLUE, strokeWidth: 2.0 }) });
      diag.polyline(curve(n, y0, 0.5), { style: new Style({ stroke: "#7C8AA8", strokeWidth: 1.1, dash: "4,3" }) });
      for (let k = 0; k <= n; k++) {
        // nodes at x = k L / n
        diag.point(X0 + (k * L_PX) / n, y0, { dot: true, radius: 3.2 });
      }
      const name = n === 1 ? "fundamental" : `harmonic ${n}`;
      diag.text(`$n = ${n}$  ${name}`, { size: 13, align: "right" }).at(X0 - 30, y0, "right_center");
      const lam = n === 1 ? "2L" : `2L/${n}`;
      diag
        .text(`$\\lambda_${n} = ${lam}$ = ${pyFormatFixed((2 * LENGTH_M) / n, 3)} m\n$f_${n} = ${n}f_1$ = ${pyG(n * F1)} Hz`, { size: 12 })
        .at(X0 + L_PX + 40, y0, "left_center");
    }

    const bottom = TOP + (HARMONICS - 1) * PITCH + AMP + 34;
    diag.connect([X0, bottom], [X0 + L_PX, bottom], { routing: "direct", twoWay: true, width: 0.8, arrowSize: 0.6 });
    diag.text(`$L = ${pyRepr(LENGTH_M)}$ m`, { size: 13 }).at(X0 + L_PX / 2, bottom + 6, "top_center");
    diag.leader("antinode", [X0 + L_PX / 2, TOP - AMP], [X0 + L_PX / 2 + 40, TOP - AMP - 28], { anchor: "bottom_left", head: "circle" });
    diag.leader("node", [X0 + L_PX / 2, TOP + PITCH], [X0 + L_PX / 2 + 30, TOP + PITCH - AMP - 14], { anchor: "bottom_left", head: "circle" });
    diag
      .text(`Wave speed $v = 2 L f_1 = ${pyG(v)}$ m/s. Solid: extreme displacements; dashed: partway between them.`, {
        size: 12, font: "serif", italic: true,
      })
      .at(X0 + L_PX / 2, bottom + 34, "top_center");
    diag.caption("**Figure 6:** The first five harmonics of a string fixed at both ends, with nodes at the zeros of the mode", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
