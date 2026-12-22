/**
 * Energy levels of the hydrogen atom with the Lyman and Balmer series.
 *
 * E_n = -13.606 eV / n^2. A transition from n_i to n_f emits a photon of wavelength
 * lambda = hc / (E_i - E_f); transitions to n = 1 are ultraviolet (Lyman), to n = 2 visible (Balmer).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];

const [E1, HC] = [13.606, 1239.84]; // ionisation energy (eV) and h c (eV nm)
const LEVELS = [1, 2, 3, 4, 5, 6];
const [X0, X1] = [110.0, 700.0]; // level lines run from X0 to X1
const [Y_TOP, PX_PER_EV] = [110.0, 28.0];
const INK = "#111111";
const LYMAN = "#5B3A8A";
const BALMER: Record<number, string> = { 3: "#D62828", 4: "#1A9DB5", 5: "#3B4CC0", 6: "#7A2C9E" }; // H-alpha .. H-delta
const f1 = (x: number): string => pyFormatFixed(x, 1);
const f2 = (x: number): string => pyFormatFixed(x, 2);

function energy(n: number): number {
  return -E1 / (n * n);
}

function yOf(e: number): number {
  return Y_TOP - e * PX_PER_EV;
}

function wavelength(nHi: number, nLo: number): number {
  return HC / (energy(nHi) - energy(nLo));
}

/** Push labels apart (top to bottom) so no two are closer than `gap`. */
function spread(ys: number[], gap: number): number[] {
  const out = [...ys];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i]!, out[i - 1]! + gap);
  return out;
}

export function diagram(): Diagram {
  return Diagram.run("Hydrogen energy levels", { theme: "paper" }, (diag) => {
    // Energy axis with ticks every 2 eV.
    const ax = 60.0;
    diag.connect([ax, yOf(-14.4)], [ax, yOf(0.9)], { routing: "direct", width: 1.2, head: "stealth" });
    const ticks: string[] = [];
    for (let ev = 0; ev > -15; ev -= 2) {
      const y = yOf(ev);
      ticks.push(`M ${pyRepr(ax - 4)} ${f2(y)} h 8`);
      diag.text(`${ev}`.replace("-", "\u2212"), { size: 11 }).at(ax - 9, y, "right_center");
    }
    diag.path(ticks.join(" "), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.9 }) });
    diag.text("$E$ (eV)", { size: 13 }).at(ax, yOf(0.9) - 12, "bottom_center");

    // Level lines.
    diag.polyline([[X0, yOf(0)], [X1, yOf(0)]], { style: new Style({ stroke: INK, strokeWidth: 1.4, dash: "6,4" }) });
    for (const n of LEVELS) {
      diag.polyline([[X0, yOf(energy(n))], [X1, yOf(energy(n))]], { style: new Style({ stroke: INK, strokeWidth: 1.8 }) });
    }

    // Level labels at the right, fanned out with leaders where the levels crowd together.
    const names: [number, string][] = [[yOf(0), "$n = \\infty$,  $0$ eV  (ionised)"]];
    for (const n of [...LEVELS].reverse()) {
      names.push([yOf(energy(n)), ("$n = " + n + "$,  $" + f2(energy(n)) + "$ eV").replace("$-", "$\u2212")]);
    }
    const placed = spread(names.map(([y]) => y), 19.0);
    names.forEach(([y, text], i) => {
      const yl = placed[i]!;
      diag.polyline([[X1, y], [X1 + 22, yl]], { style: new Style({ stroke: "#888888", strokeWidth: 0.7 }), obstacle: false });
      diag.text(text, { size: 12 }).at(X1 + 26, yl, "left_center");
    });

    // Lyman series: n -> 1, ultraviolet.
    const n1 = yOf(energy(1));
    for (let k = 0, n = 2; n < 7; k++, n++) {
      const x = X0 + 35 + 52 * k;
      diag.connect([x, yOf(energy(n))] as Pt, [x, n1] as Pt, { routing: "direct", width: 1.8, color: LYMAN, head: "stealth" });
      diag.text(`${f1(wavelength(n, 1))} nm`, { size: 11, color: LYMAN }).at(x, n1 + 8, "top_center");
    }
    diag.text("**Lyman series** ($n \\to 1$), ultraviolet", { size: 13, color: LYMAN }).at(X0 + 35 + 52 * 2, yOf(energy(2)) - 8 - 150, "bottom_center");

    // Balmer series: n -> 2, visible.
    const n2 = yOf(energy(2));
    for (let k = 0, n = 3; n < 7; k++, n++) {
      const x = 430 + 62 * k;
      diag.connect([x, yOf(energy(n))] as Pt, [x, n2] as Pt, { routing: "direct", width: 2.2, color: BALMER[n]!, head: "stealth" });
      diag.text(`${f1(wavelength(n, 2))} nm`, { size: 11, color: BALMER[n]! }).at(x, n2 + 8, "top_center");
    }
    diag.text("**Balmer series** ($n \\to 2$), visible", { size: 13, color: BALMER[3]! }).at(430 + 62 * 1.5, yOf(energy(2)) - 8 - 150, "bottom_center");

    diag
      .text("$E_n = -13.606\\,\\mathrm{eV} / n^2$,   $\\lambda = hc / (E_i - E_f)$", { size: 13 })
      .at((X0 + X1) / 2, n1 + 50, "top_center");
    diag.caption("**Figure 10:** Energy levels of hydrogen with the Lyman and Balmer series, wavelengths from the level differences", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
