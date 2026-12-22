/**
 * An RC low-pass filter drawn beside its Bode plot.
 *
 * The schematic is built from path symbols. The corner frequency and the -3 dB and
 * -45 degree points are computed from R and C, and the magnitude and phase curves
 * are the exact first-order response, with the asymptotic roll-off dashed.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyAtan2, pyDegrees, pyLog10, pyPow } from "../../src/py/math.js";
import { pyCommaFixed, pyG } from "../physics/_fmt.js";
import { runIfMain } from "../_run.js";
import { WHITE, WIRE, capacitor, circle, ground, resistor, seg } from "./_symbols.js";

const [R, C] = [10e3, 15.9e-9]; // ohm, farad
const FC = 1 / (2 * Math.PI * R * C);
const [BLUE, RED] = ["#1F2F57", "#9C2F2F"];

function magDb(f: number): number {
  return -10 * pyLog10(1 + pyPow(f / FC, 2));
}

function phaseDeg(f: number): number {
  return -pyDegrees(pyAtan2(f / FC, 1));
}

export function diagram(): Diagram {
  const tau = R * C;
  const [y, xIn, xR0, xR1, xN, xOut] = [120.0, 80.0, 120.0, 230.0, 310.0, 400.0];
  return Diagram.run("RC low-pass filter with its Bode plot", { theme: "paper" }, (diag) => {
    diag.path(
      [seg([xIn + 5, y], [xR0, y]), seg([xR1, y], [xOut - 5, y]), seg([xN, y], [xN, y + 30])].join(" "),
      { style: WIRE },
    );
    diag.path(resistor([xR0, y], [xR1, y]), { style: WIRE });
    diag.path(capacitor([xN, y + 30], [xN, y + 100]), { style: WIRE });
    diag.path(ground(xN, y + 100), { style: WIRE });
    diag.path(circle(xIn, y, 5) + " " + circle(xOut, y, 5), { style: WHITE, z: 1 });
    diag.point(xN, y, { dot: true, radius: 4 });

    const text = (s: string, x: number, yy: number, anchor = "center", size = 14): void => {
      diag.text(s, { size }).at(x, yy, anchor);
    };

    text("$v_{in}$", xIn, y - 14, "bottom_center", 15);
    text("$v_{out}$", xOut, y - 14, "bottom_center", 15);
    text(`$R = ${pyG(R / 1e3)}\\,\\mathrm{k}\\Omega$`, (xR0 + xR1) / 2, y - 22, "bottom_center");
    text(`$C = ${pyG(C * 1e9)}\\,\\mathrm{nF}$`, xN + 30, y + 65, "left_center");
    text(
      "**Transfer function**\n" +
        "$H(j\\omega) = v_{out} / v_{in} = 1 / (1 + j\\omega RC)$\n" +
        "$|H| = 1 / \\sqrt{1 + (f / f_c)^2}$,  $\\angle H = -\\arctan(f / f_c)$",
      470, 70, "top_left", 13,
    );
    text(
      `$f_c = 1 / (2\\pi RC) = ${pyCommaFixed(FC, 0)}$ Hz\n` +
        `$\\tau = RC = ${pyFormatFixed(tau * 1e6, 0)}\\,\\mu\\mathrm{s}$\n` +
        `at $f_c$: $|H| = ${pyFormatFixed(magDb(FC), 2)}$ dB, $\\angle H = ${pyFormatFixed(phaseDeg(FC), 0)}^\\circ$\n` +
        `one decade up (${pyCommaFixed(FC * 10, 0)} Hz): ${pyFormatFixed(magDb(FC * 10), 1)} dB`,
      470, 150, "top_left", 13,
    );

    const specs: [number, string, number, number, (f: number) => number, string][] = [
      [90.0, "Magnitude", -40.0, 10, magDb, "$|H|$ (dB)"],
      [500.0, "Phase", -90.0, 15, phaseDeg, "$\\angle H$ (deg)"],
    ];
    for (const [ox, title, ylo, ystep, fn, ylab] of specs) {
      const p = new Plot(diag, { x: [5, 1e5], y: [ylo, 0.0], origin: [ox, 480], size: [280, 200], xscale: "log" });
      p.grid({ xstep: null, ystep });
      p.axes({ xlabel: "$f$ (Hz)", ylabel: ylab, ystep, throughZero: false });
      text(`**${title}**`, ox + 140, 262, "bottom_center", 14);
      p.function(fn, { stroke: BLUE, width: 2.2 });
      p.vline(FC);
      if (fn === magDb) {
        p.line([5, 0], [FC, 0], { stroke: RED, dash: "5,4" });
        p.line([FC, 0], [1e5, -20 * pyLog10(1e5 / FC)], { stroke: RED, dash: "5,4" });
        p.dot(FC, magDb(FC), { label: "\u22123 dB at $f_c$", dx: 10, dy: -4, anchor: "bottom_left" });
        p.label(2e4, -20 * pyLog10(2e4 / FC), "\u221220 dB/dec", { size: 12, color: RED, anchor: "left_center", dx: 6, dy: -14 });
      } else {
        p.hline(-45);
        p.dot(FC, -45, { label: "\u221245\u00b0 at $f_c$", dx: 10, dy: -6, anchor: "bottom_left" });
      }
    }
    diag.caption("**Figure 1:** First-order RC low-pass filter and its asymptotic and exact Bode response", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
