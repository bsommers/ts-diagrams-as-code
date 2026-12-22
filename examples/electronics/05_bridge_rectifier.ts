/**
 * A full-wave bridge rectifier with a smoothing capacitor, simulated to find the ripple.
 *
 * A 12 V rms, 60 Hz source drives a four-diode bridge into a 2200 uF capacitor and a 100 ohm
 * load. The capacitor voltage is stepped in time (each diode drops 0.7 V, two conduct at once);
 * the ripple, DC level and ripple factor are measured from the last mains cycle and compared
 * with the textbook estimate V_pk / (2 f R C).
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyMax, pyMin, pyFormatG, pyFormatThousands } from "../../src/py/format.js";
import { pyExp, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { INK, WHITE, WIRE, capacitor, circleInt, frame, ground, resistor, seg } from "./_symbols.js";
import type { Pt } from "./_symbols.js";

const [VRMS, FMAINS, VF] = [12.0, 60.0, 0.7]; // volt rms, hertz, diode drop in volt
const [R_LOAD, C_F] = [100.0, 2200e-6]; // ohm, farad
const [BLUE, RED] = ["#1F2F57", "#9C2F2F"];
const fx = (x: number, d: number): string => pyFormatFixed(x, d);

/** Anode at `a`, cathode (the bar) toward `b`. */
function diode(a: Pt, b: Pt, half = 10.0): string {
  const [n, T] = frame(a, b);
  const m = n / 2;
  return [
    seg(T(0, 0), T(m - half, 0)),
    seg(T(m - half, -half), T(m - half, half), T(m + half, 0), T(m - half, -half)),
    seg(T(m + half, -half), T(m + half, half)),
    seg(T(m + half, 0), T(n, 0)),
  ].join(" ");
}

/** Output voltage of the bridge into R || C; returns (times, v_s, v_out). */
function simulate(cycles = 12, dt = 20e-6): [number[], number[], number[]] {
  const vpk = VRMS * Math.sqrt(2);
  const decay = pyExp(-dt / (R_LOAD * C_F));
  let t = 0.0;
  let vc = 0.0;
  const [ts, vs, vo]: [number[], number[], number[]] = [[], [], []];
  while (t < cycles / FMAINS) {
    const v = vpk * pySin(2 * Math.PI * FMAINS * t);
    vc = pyMax(Math.abs(v) - 2 * VF, vc * decay);
    ts.push(t);
    vs.push(v);
    vo.push(vc);
    t += dt;
  }
  return [ts, vs, vo];
}

export function diagram(): Diagram {
  const vpk = VRMS * Math.sqrt(2);
  const vPeakOut = vpk - 2 * VF;
  const [ts, , vo] = simulate();
  const span = 3 / FMAINS;
  const t0 = ts[ts.length - 1]! - span;
  const last = vo.filter((_, i) => ts[i]! >= ts[ts.length - 1]! - 1 / FMAINS);
  const [vHi, vLo] = [pyMax(...last), pyMin(...last)];
  const ripple = vHi - vLo;
  const estimate = vPeakOut / (2 * FMAINS * R_LOAD * C_F);
  const vdc = (vHi + vLo) / 2;
  const rRms = ripple / (2 * Math.sqrt(3) * vdc);
  const [top, bot, lft, rgt]: Pt[] = [[300.0, 130.0], [300.0, 270.0], [200.0, 200.0], [400.0, 200.0]];
  return Diagram.run("Full-wave bridge rectifier with ripple", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 14): void => {
      diag.text(s, { size }).at(x, yy, anchor);
    };

    diag.path(
      [
        seg([80, 178], [80, top[1]], top), seg([80, 222], [80, bot[1]], bot),
        seg(lft, [170, lft[1]]), seg(rgt, [580, rgt[1]]),
        seg([460, rgt[1]], [460, rgt[1] + 24]), seg([460, rgt[1] + 100], [460, rgt[1] + 110]),
        seg([580, rgt[1]], [580, rgt[1] + 24]),
      ].join(" "),
      { style: WIRE },
    );
    for (const [a, b] of [[lft, top], [lft, bot], [top, rgt], [bot, rgt]] as [Pt, Pt][]) {
      diag.path(diode(a, b), { style: WIRE });
    }
    diag.path(capacitor([460, rgt[1] + 24], [460, rgt[1] + 100]), { style: WIRE });
    diag.path(resistor([580, rgt[1] + 24], [580, rgt[1] + 110]), { style: WIRE });
    for (const [gx, gy] of [[170, lft[1]], [460, rgt[1] + 110], [580, rgt[1] + 110]] as Pt[]) {
      diag.path(ground(gx, gy), { style: WIRE });
    }
    diag.path(circleInt(80, 200, 22), { style: WHITE, z: 1 });
    const sinePts: Pt[] = [];
    for (let i = 0; i < 41; i++) sinePts.push([67 + (26 * i) / 40, 200 - 8 * pySin((2 * Math.PI * i) / 40)]);
    diag.path(seg(...sinePts), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }), z: 2 });
    for (const p of [top, bot, lft, rgt, [460, rgt[1]], [580, rgt[1]]] as Pt[]) {
      diag.point(p[0], p[1], { dot: true, radius: 4 });
    }
    text(`$v_s$ = ${pyFormatG(VRMS)} V rms\n${pyFormatG(FMAINS)} Hz`, 54, 200, "right_center");
    text("$D_1$", 238, 148, "bottom_right");
    text("$D_2$", 238, 252, "top_right");
    text("$D_3$", 362, 148, "bottom_left");
    text("$D_4$", 362, 252, "top_left");
    text("+", 418, 186, "bottom_left", 15);
    text(`$C = ${pyFormatThousands(C_F * 1e6, 0)}\\,\\mu\\mathrm{F}$`, 484, 262, "left_center");
    text(`$R = ${pyFormatG(R_LOAD)}\\,\\Omega$`, 596, 262, "left_center");
    text("$v_{out}$", 520, 184, "bottom_center", 15);

    text(
      `$V_{pk} = \\sqrt{2} \\times ${pyFormatG(VRMS)} = ${fx(vpk, 2)}$ V\n` +
        `two diodes conduct: $V_{out,pk} = V_{pk} - 2V_F = ${fx(vPeakOut, 2)}$ V\n` +
        `ripple frequency $2f = ${pyFormatG(2 * FMAINS)}$ Hz ($T = ${fx(1e3 / (2 * FMAINS), 2)}$ ms)\n` +
        `$I_{load} \\approx V_{out,pk} / R = ${fx((vPeakOut / R_LOAD) * 1e3, 0)}$ mA\n` +
        `estimate $\\Delta V \\approx V_{out,pk} / (2 f R C) = ${fx(estimate, 2)}$ V\n` +
        `simulated: ${fx(vLo, 2)} to ${fx(vHi, 2)} V, $\\Delta V = ${fx(ripple, 2)}$ V p-p\n` +
        `$V_{dc} \\approx ${fx(vdc, 2)}$ V, ripple factor $\\approx ${fx(rRms * 100, 1)}\\%$ rms\n` +
        `diode peak inverse voltage $= V_{pk} = ${fx(vpk, 2)}$ V`,
      650, 70, "top_left", 13,
    );

    const p = new Plot(diag, { x: [0, span * 1e3], y: [14, 18], origin: [100, 690], size: [520, 220] });
    p.grid({ xstep: 10, ystep: 1 });
    p.axes({ xlabel: "$t$ (ms)", ylabel: "$v$ (V)", xstep: 10, ystep: 1, throughZero: false });
    p.function((t) => Math.abs(vpk * pySin(2 * Math.PI * FMAINS * (t * 1e-3 + t0))), { stroke: "#8A8F9C", width: 1.3, dash: "5,4", n: 400 });
    const trace: [number, number][] = [];
    ts.forEach((t, i) => {
      if (t >= t0) trace.push([(t - t0) * 1e3, vo[i]!]);
    });
    p.polyline(trace, { stroke: BLUE, width: 2.2 });
    p.hline(vPeakOut, { stroke: RED, dash: "3,3" });
    p.hline(vLo, { stroke: RED, dash: "3,3" });
    p.label(span * 1e3, vPeakOut, `${fx(vHi, 2)} V`, { size: 12, anchor: "left_center", dx: 8, color: RED });
    p.label(span * 1e3, vLo, `${fx(vLo, 2)} V`, { size: 12, anchor: "left_center", dx: 8, color: RED });
    p.label(6, 17.8, "$|v_s|$ (dashed): rectified mains, peaks only", { size: 12, anchor: "left_center", color: "#555555" });
    p.label(6, 17.5, "$v_{out}$ (solid): across the capacitor", { size: 12, anchor: "left_center", color: BLUE });
    diag.caption("**Figure 5:** A bridge rectifier charges the capacitor twice per mains cycle, leaving a sawtooth ripple", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
