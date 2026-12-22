/**
 * A buck converter schematic with its switch-node voltage and inductor current waveforms.
 *
 * The duty cycle, the inductor ripple current, the slopes of the two ramps, the
 * continuous-conduction check and the output ripple are computed from V_in, V_out,
 * L, f_sw and C, and the plotted waveforms use those same numbers (ideal switch and
 * diode, lossless).
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import type { Pt as PlotPt } from "../../src/plot.js";
import { pyFormatFixed, pyMod, pyFormatG } from "../../src/py/format.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { WHITE, WIRE, capacitor, circleIntXR, frame, ground, resistor, seg } from "./_symbols.js";
import type { Pt } from "./_symbols.js";

const [VIN, VOUT, IOUT] = [12.0, 5.0, 2.0]; // volt, volt, ampere
const [L_H, FSW, C_F] = [22e-6, 500e3, 47e-6]; // henry, hertz, farad
const [RED, GREEN] = ["#9C2F2F", "#2F6B3A"];
const fx = (x: number, d: number): string => pyFormatFixed(x, d);

function inductor(a: Pt, b: Pt, loops = 4, lead = 14.0): string {
  const [n, T] = frame(a, b);
  const r = (n - 2 * lead) / loops / 2;
  const pts: Pt[] = [T(0, 0), T(lead, 0)];
  for (let i = 0; i < loops; i++) {
    for (let k = 1; k < 17; k++) {
      pts.push(T(lead + 2 * r * i + r - r * pyCos((Math.PI * k) / 16), -r * pySin((Math.PI * k) / 16)));
    }
  }
  return seg(...pts, T(n, 0));
}

/** Anode at `a`, cathode (the bar) toward `b`. */
function diode(a: Pt, b: Pt, half = 11.0): string {
  const [n, T] = frame(a, b);
  const m = n / 2;
  return [
    seg(T(0, 0), T(m - half, 0)),
    seg(T(m - half, -half), T(m - half, half), T(m + half, 0), T(m - half, -half)),
    seg(T(m + half, -half), T(m + half, half)),
    seg(T(m + half, 0), T(n, 0)),
  ].join(" ");
}

export function diagram(): Diagram {
  const duty = VOUT / VIN;
  const periodUs = 1e6 / FSW;
  const ton = duty * periodUs;
  const dIl = ((VIN - VOUT) * duty) / (L_H * FSW);
  const [iMin, iMax] = [IOUT - dIl / 2, IOUT + dIl / 2];
  const [up, down] = [(VIN - VOUT) / L_H / 1e6, VOUT / L_H / 1e6]; // A per microsecond
  const dV = dIl / (8 * FSW * C_F);
  const rLoad = VOUT / IOUT;
  const [rail, gnd] = [100.0, 270.0];
  return Diagram.run("Buck converter and its inductor current", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 14, color?: string): void => {
      diag.text(s, color === undefined ? { size } : { size, color }).at(x, yy, anchor);
    };

    diag.path(
      [
        seg([80, rail], [140, rail]), seg([80, rail], [80, rail + 28]), seg([80, rail + 72], [80, gnd], [540, gnd]),
        seg([220, rail], [270, rail]), seg([390, rail], [555, rail]),
        seg([440, rail], [440, rail + 24]), seg([440, rail + 100], [440, gnd]),
        seg([530, rail], [530, rail + 24]), seg([530, rail + 110], [530, gnd]),
      ].join(" "),
      { style: WIRE },
    );
    diag.path(circleIntXR(80, rail + 50, 22), { style: WHITE, z: 1 }); // V_in source
    diag.path(seg([154, rail], [196, rail - 20]) + " " + seg([206, rail], [220, rail]), { style: WIRE }); // switch Q1 (shown open)
    diag.path(circleIntXR(154, rail, 3) + " " + circleIntXR(206, rail, 3), { style: WHITE, z: 1 });
    diag.path(diode([270, gnd], [270, rail]), { style: WIRE }); // freewheel diode
    diag.path(inductor([270, rail], [390, rail]), { style: WIRE });
    diag.path(capacitor([440, rail + 24], [440, rail + 100]), { style: WIRE });
    diag.path(resistor([530, rail + 24], [530, rail + 110]), { style: WIRE });
    diag.path(ground(300, gnd), { style: WIRE });
    diag.path(circleIntXR(560, rail, 5), { style: WHITE, z: 1 });
    for (const [jx, jy] of [[270, rail], [440, rail], [530, rail]] as Pt[]) diag.point(jx, jy, { dot: true, radius: 4 });
    text("+", 80, rail + 33, "center", 15);
    text("\u2212", 80, rail + 69, "center", 15);
    text(`$V_{in} = ${pyFormatG(VIN)}$ V`, 54, rail + 50, "right_center");
    text("$Q_1$", 180, rail - 30, "bottom_center");
    text("$D_1$", 288, (rail + gnd) / 2, "left_center");
    text(`$L = ${pyFormatG(L_H * 1e6)}\\,\\mu\\mathrm{H}$`, 330, rail - 22, "bottom_center");
    text(`$C = ${pyFormatG(C_F * 1e6)}\\,\\mu\\mathrm{F}$`, 418, rail + 62, "right_center");
    text(`$R = ${pyFormatG(rLoad)}\\,\\Omega$`, 546, rail + 67, "left_center");
    text("$v_{sw}$", 270, rail - 14, "bottom_right", 14, RED);
    text("$i_L$", 405, rail + 16, "top_center", 14, GREEN);
    text("$V_{out}$", 560, rail - 14, "bottom_center", 15);

    text(
      `**Ideal CCM relations** (f$_{sw}$ = ${pyFormatG(FSW / 1e3)} kHz, T = ${pyFormatG(periodUs)} $\\mu$s)\n` +
        `$D = V_{out} / V_{in} = ${fx(duty, 3)}$, so $t_{on} = ${fx(ton, 3)}\\,\\mu\\mathrm{s}$\n` +
        `on-ramp $(V_{in} - V_{out}) / L = +${fx(up, 3)}$ A/$\\mu$s\n` +
        `off-ramp $-V_{out} / L = -${fx(down, 3)}$ A/$\\mu$s\n` +
        `$\\Delta I_L = (V_{in} - V_{out}) D / (L f_{sw}) = ${fx(dIl, 3)}$ A p-p\n` +
        `$I_L$ runs ${fx(iMin, 3)} to ${fx(iMax, 3)} A about $I_{out} = ${pyFormatG(IOUT)}$ A\n` +
        `CCM holds: $I_{out} > \\Delta I_L / 2 = ${fx(dIl / 2, 3)}$ A\n` +
        `$\\Delta V_{out} = \\Delta I_L / (8 f_{sw} C) = ${fx(dV * 1e3, 2)}$ mV p-p (ESR ignored)`,
      650, 60, "top_left", 13,
    );

    const panels: [number, number, number, number, number, string, string][] = [
      [470.0, 100.0, 0.0, 14.0, 6, "$v_{sw}$ (V)", "Switch node"],
      [680.0, 140.0, 1.8, 2.2, 0.1, "$i_L$ (A)", "Inductor current"],
    ];
    panels.forEach(([oy, h, ylo, yhi, ystep, ylab, name], k) => {
      const p = new Plot(diag, { x: [0, 2 * periodUs], y: [ylo, yhi], origin: [100, oy], size: [440, h] });
      p.grid({ xstep: 0.5, ystep });
      p.axes({ xlabel: k ? "$t$ ($\\mu$s)" : "", ylabel: ylab, xstep: 0.5, ystep, throughZero: false, xlabels: k !== 0 });
      text(`**${name}**`, 320, oy - h - 22, "center", 14);
      for (let n = 0; n < 2; n++) p.vline(n * periodUs + ton, { stroke: "#8A8F9C", dash: "3,3" });
      if (k === 0) {
        const pts: PlotPt[] = [];
        for (let n = 0; n < 2; n++) {
          const t0 = n * periodUs;
          pts.push([t0, 0], [t0, VIN], [t0 + ton, VIN], [t0 + ton, 0], [t0 + periodUs, 0]);
        }
        p.polyline(pts, { stroke: RED, width: 2.2 });
        p.label(ton / 2, VIN, "$t_{on}$", { size: 12, anchor: "bottom_center", dy: -6 });
        p.label(ton + (periodUs - ton) / 2, 0, "$t_{off}$", { size: 12, anchor: "bottom_center", dy: -6 });
      } else {
        const il = (t: number): number => {
          const tt = pyMod(t, periodUs);
          return tt < ton ? iMin + up * tt : iMax - down * (tt - ton);
        };
        p.function(il, { stroke: GREEN, width: 2.2, n: 800 });
        p.hline(IOUT, { stroke: "#8A5A00" });
        p.hline(iMax, { stroke: "#8A8F9C", dash: "3,3" });
        p.hline(iMin, { stroke: "#8A8F9C", dash: "3,3" });
        p.label(2 * periodUs, iMax, `${fx(iMax, 3)} A`, { size: 12, anchor: "left_center", dx: 8 });
        p.label(2 * periodUs, iMin, `${fx(iMin, 3)} A`, { size: 12, anchor: "left_center", dx: 8 });
        p.label(2 * periodUs, IOUT, `$I_{out}$ = ${pyFormatG(IOUT)} A`, { size: 12, anchor: "left_center", dx: 8, color: "#8A5A00" });
        p.label(0.2, 2.17, `$\\Delta I_L$ = ${fx(dIl, 3)} A p-p`, { size: 12, anchor: "left_center" });
      }
    });
    diag.caption("**Figure 4:** Buck converter in continuous conduction, with the ripple current computed from the circuit values", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
