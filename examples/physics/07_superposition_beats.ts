/**
 * Superposition of two sine waves 2 Hz apart, and the beats they make.
 *
 * Two unit sines at 10 Hz and 12 Hz (top two panels) add to a wave at the mean frequency whose
 * amplitude follows the envelope 2 cos(pi df t). The envelope peaks every 1/df = 0.5 s.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { pyFormatG } from "../../src/py/format.js";

const [F1, F2] = [10.0, 12.0];
const [BLUE, RED] = ["#1F2F57", "#9C2F2F"];
const WIDTH = 720.0;
const UNIT = 38.0; // px per unit of displacement, same in all three panels

export function diagram(): Diagram {
  const df = Math.abs(F2 - F1);
  const fm = (F1 + F2) / 2;
  const beat = 1.0 / df;
  return Diagram.run("Superposition and beats", { theme: "paper" }, (diag) => {
    const [small, big] = [1.3, 2.7];
    const top = 60.0;
    const panels: Plot[] = [];
    let yBottom = top + 2 * small * UNIT;
    const specs: [number, string, string, (t: number) => number][] = [
      [small, "$y_1$", BLUE, (t) => pySin(2 * Math.PI * F1 * t)],
      [small, "$y_2$", RED, (t) => pySin(2 * Math.PI * F2 * t)],
    ];
    for (const [half, label, color, f] of specs) {
      const p = new Plot(diag, { x: [0, 1], y: [-half, half], origin: [90, yBottom], size: [WIDTH, 2 * half * UNIT] });
      p.grid({ xstep: 0.1, ystep: 1 });
      p.axes({ xlabel: "$t$ (s)", ylabel: label, xstep: 0.1, ystep: 1, throughZero: false });
      p.function(f, { stroke: color, width: 1.8, n: 600 });
      panels.push(p);
      yBottom += 2 * half * UNIT + 64;
    }
    const p3 = new Plot(diag, {
      x: [0, 1], y: [-big, big], origin: [90, yBottom + 2 * (big - small) * UNIT], size: [WIDTH, 2 * big * UNIT],
    });
    p3.grid({ xstep: 0.1, ystep: 1 });
    p3.axes({ xlabel: "$t$ (s)", ylabel: "$y_1 + y_2$", xstep: 0.1, ystep: 1, throughZero: false });
    const env = (t: number): number => 2 * Math.abs(pyCos(Math.PI * df * t));
    p3.function(env, { stroke: "#8A5A00", width: 1.2, dash: "6,4", n: 600 });
    p3.function((t) => -env(t), { stroke: "#8A5A00", width: 1.2, dash: "6,4", n: 600 });
    p3.function((t) => pySin(2 * Math.PI * F1 * t) + pySin(2 * Math.PI * F2 * t), { stroke: "#2E6B3F", width: 1.8, n: 1200 });

    // Beat period between two envelope peaks.
    const [a, b] = [p3.px(0, 2.45), p3.px(beat, 2.45)];
    diag.connect(a, b, { routing: "direct", twoWay: true, width: 0.9, arrowSize: 0.6 });
    diag.text(`beat period $T_b = 1/|f_2 - f_1| = ${pyFormatG(beat)}$ s`, { size: 12 }).at((a[0] + b[0]) / 2, a[1] - 6, "bottom_center");
    const e = p3.px(0.75, -2.0);
    diag.text("envelope $\\pm 2\\cos(\\pi\\,\\Delta f\\,t)$", { size: 12, color: "#8A5A00" }).at(e[0], e[1], "top_center");
    const q0 = panels[0]!.px(1, 1.1);
    diag.text(`$f_1 = ${pyFormatG(F1)}$ Hz`, { size: 12, color: BLUE }).at(q0[0], q0[1], "bottom_right");
    const q1 = panels[1]!.px(1, 1.1);
    diag.text(`$f_2 = ${pyFormatG(F2)}$ Hz`, { size: 12, color: RED }).at(q1[0], q1[1], "bottom_right");
    const m = p3.px(0.5, -big);
    diag
      .text(`$y_1 + y_2 = 2\\cos(\\pi\\,\\Delta f\\,t)\\,\\sin(2\\pi f_m t)$ with $f_m = ${pyFormatG(fm)}$ Hz, $\\Delta f = ${pyFormatG(df)}$ Hz`, { size: 13 })
      .at(m[0], m[1] + 44, "top_center");
    diag.caption("**Figure 7:** Two tones 2 Hz apart add to a wave at the mean frequency whose amplitude beats twice per second", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
