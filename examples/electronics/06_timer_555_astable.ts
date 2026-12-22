/**
 * A 555 timer astable oscillator with its capacitor and output waveforms.
 *
 * The timing is computed from R1, R2 and C (t_H = ln2 (R1 + R2) C, t_L = ln2 R2 C), and the plotted
 * capacitor voltage is the exact exponential between the V_CC/3 and 2V_CC/3 thresholds.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import type { Pt as PlotPt } from "../../src/plot.js";
import { pyFormatFixed, pyMod, pyFormatG } from "../../src/py/format.js";
import { pyExp, pyLog } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { WHITE, WIRE, capacitor, circleInt, ground, resistor, seg } from "./_symbols.js";
import type { Pt } from "./_symbols.js";
import { pyRepr } from "../../src/py/format.js";

const [VCC, R1, R2, C] = [9.0, 1e3, 10e3, 100e-9]; // volt, ohm, ohm, farad
const [BLUE, GREEN] = ["#1F2F57", "#2F6B3A"];
const fx = (x: number, d: number): string => pyFormatFixed(x, d);

export function diagram(): Diagram {
  const ln2 = pyLog(2);
  const [tH, tL] = [ln2 * (R1 + R2) * C, ln2 * R2 * C];
  const period = tH + tL;
  const [freq, duty] = [1 / period, tH / period];
  const [lo, hi] = [VCC / 3, (2 * VCC) / 3];
  const [tauC, tauD] = [(R1 + R2) * C, R2 * C];

  const vC = (t: number): number => {
    const tt = pyMod(t, period);
    return tt < tH ? VCC - (VCC - lo) * pyExp(-tt / tauC) : hi * pyExp(-(tt - tH) / tauD);
  };

  const rail = 100.0;
  const [bx0, bx1, by0, by1] = [260.0, 390.0, 150.0, 290.0]; // the 555 body
  return Diagram.run("555 timer astable oscillator", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 14, color?: string): void => {
      diag.text(s, color === undefined ? { size } : { size, color }).at(x, yy, anchor);
    };

    diag.path(
      [
        seg([110, rail], [350, rail]),
        seg([150, rail + 60], [150, 180]), seg([150, 180], [bx0, 180]),
        seg([150, 250], [200, 250]), seg([bx0, 220], [200, 220], [200, 260], [bx0, 260]),
        seg([300, by0], [300, rail]), seg([350, by0], [350, rail]),
        seg([150, 250], [150, 262]),
        seg([330, by1], [330, 330]), seg([bx1, 220], [455, 220]),
      ].join(" "),
      { style: WIRE },
    );
    diag.path(resistor([150, rail], [150, rail + 60]), { style: WIRE }); // R1
    diag.path(resistor([150, 180], [150, 250]), { style: WIRE }); // R2
    diag.path(capacitor([150, 262], [150, 325]), { style: WIRE }); // C
    diag.path(ground(150, 325) + " " + ground(330, 330), { style: WIRE });
    diag.path(capacitor([290, by1], [290, 340]) + " " + ground(290, 340), { style: WIRE }); // 10 nF on CONTROL
    diag.path(`M ${pyRepr(bx0)} ${pyRepr(by0)} L ${pyRepr(bx1)} ${pyRepr(by0)} L ${pyRepr(bx1)} ${pyRepr(by1)} L ${pyRepr(bx0)} ${pyRepr(by1)} Z`, { style: WHITE });
    diag.path(circleInt(460, 220, 5), { style: WHITE, z: 1 });
    for (const p of [[150, 180], [150, 250], [200, 250], [300, rail], [350, rail]] as Pt[]) {
      diag.point(p[0], p[1], { dot: true, radius: 4 });
    }
    text("**555**", 320, 215, "center", 20);
    const pinsA: [string, number, number, string][] = [
      ["DIS", bx0 + 6, 180, "left_center"], ["THR", bx0 + 6, 220, "left_center"],
      ["TRIG", bx0 + 6, 260, "left_center"], ["OUT", bx1 - 6, 220, "right_center"],
      ["VCC", 300, by0 + 6, "top_center"], ["RST", 350, by0 + 6, "top_center"],
      ["GND", 330, by1 - 6, "bottom_center"], ["CTL", 290, by1 - 6, "bottom_center"],
    ];
    for (const [s, x, yy, a] of pinsA) text(s, x, yy, a, 11);
    const pinsB: [string, number, number, string][] = [
      ["7", bx0 - 6, 174, "bottom_right"], ["6", bx0 - 6, 214, "bottom_right"], ["2", bx0 - 6, 254, "bottom_right"],
      ["3", bx1 + 6, 214, "bottom_left"], ["8", 308, by0 - 6, "bottom_left"], ["4", 358, by0 - 6, "bottom_left"],
      ["1", 338, by1 + 6, "top_left"], ["5", 298, by1 + 6, "top_left"],
    ];
    for (const [s, x, yy, a] of pinsB) text(s, x, yy, a, 11, "#555555");
    text(`$V_{CC} = +${pyFormatG(VCC)}$ V`, 110, rail - 8, "bottom_left");
    text(`$R_1 = ${pyFormatG(R1 / 1e3)}\\,\\mathrm{k}\\Omega$`, 136, rail + 30, "right_center");
    text(`$R_2 = ${pyFormatG(R2 / 1e3)}\\,\\mathrm{k}\\Omega$`, 136, 215, "right_center");
    text(`$C = ${pyFormatG(C * 1e9)}\\,\\mathrm{nF}$`, 126, 294, "right_center");
    text("10 nF", 264, 318, "right_center", 12);
    text("$v_{out}$", 460, 204, "bottom_center", 15);
    text("$v_C$", 176, 242, "bottom_center", 14, GREEN);

    text(
      `**Timing** ($V_{CC} = ${pyFormatG(VCC)}$ V, $R_1 = ${pyFormatG(R1 / 1e3)}$ k$\\Omega$, $R_2 = ${pyFormatG(R2 / 1e3)}$ k$\\Omega$, $C = ${pyFormatG(C * 1e9)}$ nF)\n` +
        `$t_H = \\ln 2\\,(R_1 + R_2)\\,C = ${fx(tH * 1e3, 3)}$ ms (charge through $R_1 + R_2$)\n` +
        `$t_L = \\ln 2\\,R_2\\,C = ${fx(tL * 1e3, 3)}$ ms (discharge through $R_2$ into DIS)\n` +
        `$T = t_H + t_L = ${fx(period * 1e3, 3)}$ ms, $f = 1/T = ${fx(freq, 1)}$ Hz\n` +
        `(shortcut $1.44 / ((R_1 + 2R_2) C) = ${fx(1.44 / ((R1 + 2 * R2) * C), 1)}$ Hz)\n` +
        `duty $= t_H / T = (R_1 + R_2)/(R_1 + 2R_2) = ${fx(duty * 100, 1)}\\%$\n` +
        `$v_C$ swings between $V_{CC}/3 = ${pyFormatG(lo)}$ V and $2V_{CC}/3 = ${pyFormatG(hi)}$ V,\n` +
        "so the timing does not depend on $V_{CC}$",
      540, 70, "top_left", 13,
    );

    const p = new Plot(diag, { x: [0, 4e-3], y: [0, 10], origin: [100, 670], size: [560, 230] });
    p.grid({ xstep: 0.5e-3, ystep: 2 });
    const tl = new Map<number, string>();
    for (let k = 0; k < 9; k++) tl.set(k * 0.5e-3, pyFormatG(k * 0.5));
    p.axes({ xlabel: "$t$ (ms)", ylabel: "$v$ (V)", xstep: 0.5e-3, ystep: 2, throughZero: false, xtickLabels: tl });
    p.hline(hi, { stroke: "#8A5A00" });
    p.hline(lo, { stroke: "#8A5A00" });
    p.label(4e-3, hi, `$2V_{CC}/3$ = ${pyFormatG(hi)} V`, { size: 12, anchor: "left_center", dx: 8, color: "#8A5A00" });
    p.label(4e-3, lo, `$V_{CC}/3$ = ${pyFormatG(lo)} V`, { size: 12, anchor: "left_center", dx: 8, color: "#8A5A00" });
    const pts: PlotPt[] = [];
    for (let k = 0; k * period < 4e-3; k++) {
      const t0 = k * period;
      pts.push([t0, 0], [t0, VCC], [t0 + tH, VCC], [t0 + tH, 0]);
    }
    pts.push([4e-3, 0]);
    p.polyline(pts, { stroke: BLUE, width: 2.2 });
    p.function(vC, { stroke: GREEN, width: 2.0, n: 1200 });
    p.label(tH / 2, VCC, `$t_H$ = ${fx(tH * 1e3, 3)} ms`, { size: 12, anchor: "bottom_center", dy: -6 });
    p.label(tH + tL / 2, 0, `$t_L$ = ${fx(tL * 1e3, 3)} ms`, { size: 12, anchor: "bottom_center", dy: -8 });
    p.label(4e-3, VCC, "$v_{out}$", { size: 13, anchor: "left_center", dx: 8, color: BLUE });
    p.label(4e-3, 4.5, "$v_C$", { size: 13, anchor: "left_center", dx: 8, color: GREEN });
    diag.caption(`**Figure 6:** A 555 astable oscillator running at ${fx(freq, 0)} Hz with a ${fx(duty * 100, 0)}% duty cycle`, { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
