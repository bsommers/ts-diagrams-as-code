/** Wiggers diagram of the cardiac cycle (medical domain): ECG, pressures and ventricular volume on one time axis. */
import { Diagram } from "../../src/diagram.js";
import { ecgBeat } from "../../src/draft.js";
import { pyFormatFixed as ff, pyMod } from "../../src/py/format.js";
import { pyExp, pyPow, pySin } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [RED, BLUE, GREEN, PURPLE] = ["#B03A3A", "#2F5FA8", "#2E6B3F", "#6B3F8A"];
const CYCLE = 0.8;
const [T_IVC, T_AO, T_AC, T_MO] = [0.0, 0.05, 0.35, 0.43]; // mitral close, aortic open/close, mitral open

function sm(u: number): number {
  u = Math.min(Math.max(u, 0.0), 1.0);
  return u * u * (3 - 2 * u);
}

function gauss(t: number, mu: number, s: number, a: number): number {
  return a * pyExp(-pyPow((t - mu) / s, 2));
}

function lvPressure(t: number): number {
  if (t < T_AO) return 8 + 72 * sm(t / T_AO); // isovolumic contraction
  if (t < T_AC) {
    // ejection
    const u = (t - T_AO) / (T_AC - T_AO);
    return 80 + 20 * u + 30 * pySin(Math.PI * pyPow(u, 0.8));
  }
  if (t < T_MO) return 100 - 95 * sm((t - T_AC) / (T_MO - T_AC)); // isovolumic relaxation
  return 5 + (3 * (t - T_MO)) / (CYCLE - T_MO) + gauss(t, 0.75, 0.03, 4); // filling + atrial kick
}

function aorticPressure(t: number): number {
  if (T_AO <= t && t < T_AC) return lvPressure(t) - 2;
  const tt = t >= T_AC ? t - T_AC : t + CYCLE - T_AC;
  let p = 80 + 20 * pyExp(-tt / 0.12);
  if (t >= T_AC) p -= 5 * pyExp(-(t - T_AC) / 0.02); // dicrotic notch
  return p;
}

function atrialPressure(t: number): number {
  const s = t < 0.41 ? 0.10 : 0.03;
  return 7 + gauss(t, 0.75, 0.03, 5) + gauss(t, 0.04, 0.015, 2) + 7 * pyExp(-pyPow((t - 0.41) / s, 2));
}

function lvVolume(t: number): number {
  if (t < T_AO) return 120.0;
  if (t < T_AC) return 120 - 70 * sm(pyPow((t - T_AO) / (T_AC - T_AO), 0.8));
  if (t < T_MO) return 50.0;
  if (t < 0.55) return 50 + 55 * sm((t - T_MO) / (0.55 - T_MO));
  if (t < 0.70) return 105 + (7 * (t - 0.55)) / 0.15;
  return 112 + 8 * sm((t - 0.70) / 0.10);
}

function ecg(t: number): number {
  return ecgBeat(pyMod((t - 0.015) / CYCLE + 0.31, 1.0));
}

export function diagram(): Diagram {
  const [ox, w] = [120.0, 760.0];
  return Diagram.run("Wiggers diagram of the cardiac cycle", { theme: "paper" }, (diag) => {
    const e = new Plot(diag, { x: [0, CYCLE], y: [-0.4, 1.1], origin: [ox, 165], size: [w, 75] });
    const p = new Plot(diag, { x: [0, CYCLE], y: [0, 140], origin: [ox, 410], size: [w, 200] });
    const v = new Plot(diag, { x: [0, CYCLE], y: [40, 150], origin: [ox, 560], size: [w, 110] });
    // Phase bands behind everything.
    const bands: [number, number, string][] = [[0.0, T_AO, "#F2D9D9"], [T_AO, T_AC, "#F8ECEC"], [T_AC, T_MO, "#DDE6F4"], [T_MO, CYCLE, "#EEF3FA"]];
    for (const [a, b, colour] of bands) {
      const [x0, x1] = [e.px(a, 0)[0], e.px(b, 0)[0]];
      diag.polygon([[x0, 100], [x1, 100], [x1, 560], [x0, 560]], { style: new Style({ fill: colour, stroke: colour, strokeWidth: 0 }), z: -5 });
    }
    bands.forEach(([a, b], i) => {
      diag.text(String(i + 1), { size: 13, color: INK }).at(e.px((a + b) / 2, 0)[0], 90, "center");
    });
    for (const [name, t] of [["MC", T_IVC], ["AO", T_AO], ["AC", T_AC], ["MO", T_MO]] as const) {
      const x = e.px(t, 0)[0];
      diag.path(`M ${ff(x, 1)} 100 V 560`, { style: new Style({ fill: "none", stroke: "#6B7390", strokeWidth: 0.8, dash: "3,3" }), z: -1 });
      diag.text(name, { size: 11, color: INK }).at(x, 72, "center");
    }
    // ECG.
    diag.text("ECG", { size: 13 }).at(ox - 12, 135, "right_center");
    e.axes({ throughZero: false, labels: false, xlabels: false, arrows: false });
    e.function(ecg, { stroke: "#111111", width: 1.8, n: 800 });
    // Pressures.
    diag.text("Pressure (mmHg)", { size: 12 }).at(ox + 8, 195, "left_center");
    p.axes({ ystep: 40, throughZero: false, xlabels: false, arrows: false });
    p.function(aorticPressure, { stroke: RED, width: 2.2, n: 800 });
    p.function(lvPressure, { stroke: BLUE, width: 2.2, n: 800 });
    p.function(atrialPressure, { stroke: GREEN, width: 2.2, n: 800 });
    p.label(0.58, 80, "Aortic", { size: 12, anchor: "bottom_center", dy: -6, color: RED });
    p.label(0.23, 127, "Left ventricular", { size: 12, anchor: "left_center", color: BLUE });
    p.label(0.60, 22, "Left atrial", { size: 12, anchor: "bottom_center", dy: -4, color: GREEN });
    // Volume.
    v.axes({ xlabel: "Time (s)", xstep: 0.1, ystep: 40, throughZero: false, arrows: false });
    v.function(lvVolume, { stroke: PURPLE, width: 2.2, n: 800 });
    v.label(0.0, 149, "Ventricular volume (mL)", { size: 12, anchor: "left_center", dx: 8 });
    v.label(0.0, 120, "EDV 120 mL", { size: 12, anchor: "bottom_left", dx: 6, dy: -4 });
    v.label(0.37, 50, "ESV 50 mL", { size: 12, anchor: "bottom_center", dy: -8 });
    v.label(0.47, 66, "$\\mathrm{SV} = \\mathrm{EDV} - \\mathrm{ESV} = 70$ mL", { size: 12, anchor: "left_center", dx: 24 });
    // Key to the phases.
    diag
      .text(
        "Phases: 1 isovolumic contraction; 2 ejection; 3 isovolumic relaxation; 4 filling (rapid, diastasis, atrial systole)\n" +
          "Valves: MC mitral closes; AO aortic opens; AC aortic closes; MO mitral opens",
        { size: 12 },
      )
      .at(ox, 612, "top_left");
    diag.caption(
      "**Figure 3:** Wiggers diagram of one cardiac cycle (0.8 s, 75 beats/min). The ventricle ejects while its pressure\n" +
        "exceeds the aortic, and the aortic valve closing produces the dicrotic notch",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
