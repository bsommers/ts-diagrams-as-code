/**
 * Inverting and non-inverting op-amp amplifiers with their gain formulas.
 *
 * Both stages use the same R_f = 10 kOhm and a 1 kOhm input or ground resistor, so
 * the ideal gains (-10 and +11) and the 0.2 V peak sine response are computed from
 * the resistors. A 1 MHz gain-bandwidth product sets the closed-loop bandwidth.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyFormatG } from "../../src/py/format.js";
import { pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { WHITE, WIRE, circle, ground, resistor, seg } from "./_symbols.js";
import type { Pt } from "./_symbols.js";

const [RF, RIN] = [10e3, 1e3]; // ohm
const [VIN_PK, F_IN, GBW] = [0.2, 1e3, 1e6]; // volt, hertz, hertz
const INV_GAIN = -RF / RIN;
const NON_GAIN = 1 + RF / RIN;
const [BLUE, RED, GREEN] = ["#1F2F57", "#9C2F2F", "#2F6B3A"];

/** Triangle with its inputs at y - 20 / y + 20 and its output at (x + 72, y). */
function opamp(x: number, y: number): string {
  return seg([x, y - 40], [x, y + 40], [x + 72, y], [x, y - 40]);
}

function kohm(r: number): string {
  return `${pyFormatG(r / 1e3)}\\,\\mathrm{k}\\Omega`;
}

export function diagram(): Diagram {
  const bw = GBW / (1 + RF / RIN);
  const y = 170.0;
  return Diagram.run("Inverting and non-inverting op-amp amplifiers", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 14, color?: string, extra: object = {}): void => {
      diag.text(s, { size, ...(color === undefined ? {} : { color }), ...extra }).at(x, yy, anchor);
    };

    const stage = (ox: number, inverting: boolean): void => {
      const ax = ox + 130; // op-amp left edge
      const out: Pt = [ax + 72, y];
      const [nodeX, fbX] = [ox + 105, ax + 100]; // feedback node column and output tap
      const [topIn, botIn]: [Pt, Pt] = [[ax, y - 20], [ax, y + 20]];
      const wires: string[] = [];
      const junctions: Pt[] = [[fbX, y]];
      diag.path(opamp(ax, y), { style: WHITE });
      text(inverting ? "\u2212" : "+", ax + 9, y - 20, "center", 16);
      text(inverting ? "+" : "\u2212", ax + 9, y + 20, "center", 16);
      let inPt: Pt;
      if (inverting) {
        wires.push(
          seg([ox + 5, y - 20], [ox + 25, y - 20]), seg([ox + 95, y - 20], topIn),
          seg([nodeX, y - 20], [nodeX, y - 70], [nodeX + 14, y - 70]),
          seg([fbX - 14, y - 70], [fbX, y - 70], [fbX, y]),
          seg(botIn, [nodeX, y + 20], [nodeX, y + 52]),
        );
        junctions.push([nodeX, y - 20]);
        diag.path(resistor([ox + 25, y - 20], [ox + 95, y - 20]), { style: WIRE });
        diag.path(resistor([fbX, y - 70], [nodeX, y - 70]), { style: WIRE });
        diag.path(ground(nodeX, y + 52), { style: WIRE });
        text(`$R_{in} = ${kohm(RIN)}$`, ox + 60, y - 42, "bottom_center");
        text(`$R_f = ${kohm(RF)}$`, (nodeX + fbX) / 2, y - 94, "bottom_center");
        text("$v_-\\approx 0$ (virtual ground)", ox + 12, y + 74, "top_left", 12, RED);
        inPt = [ox, y - 20];
      } else {
        wires.push(
          seg([ox + 5, y - 20], topIn), seg(botIn, [nodeX, y + 20], [nodeX, y + 72]),
          seg([fbX, y + 72], [fbX, y]),
        );
        junctions.push([nodeX, y + 72]);
        diag.path(resistor([nodeX, y + 72], [fbX, y + 72]), { style: WIRE });
        diag.path(resistor([nodeX, y + 72], [nodeX, y + 142]), { style: WIRE });
        diag.path(ground(nodeX, y + 142), { style: WIRE });
        text(`$R_g = ${kohm(RIN)}$`, nodeX - 16, y + 107, "right_center");
        text(`$R_f = ${kohm(RF)}$`, (nodeX + fbX) / 2, y + 96, "top_center");
        inPt = [ox, y - 20];
      }
      wires.push(seg(out, [out[0] + 67, y]));
      diag.path(wires.join(" "), { style: WIRE });
      diag.path(circle(inPt[0], inPt[1], 5) + " " + circle(out[0] + 72, y, 5), { style: WHITE, z: 1 });
      for (const [jx, jy] of junctions) diag.point(jx, jy, { dot: true, radius: 4 });
      text("$v_{in}$", inPt[0], inPt[1] - 14, "bottom_center", 15);
      text("$v_{out}$", out[0] + 72, y - 14, "bottom_center", 15);
    };

    stage(60.0, true);
    stage(500.0, false);
    text("**Inverting**", 200, 30, "center", 15);
    text("**Non-inverting**", 640, 30, "center", 15);
    text(
      `$A_v = v_{out} / v_{in} = -R_f / R_{in} = -${kohm(RF)} / ${kohm(RIN)} = ${pyFormatG(INV_GAIN)}$\n` +
        `input resistance $R_{in} = ${pyFormatG(RIN / 1e3)}\\,\\mathrm{k}\\Omega$ (virtual ground at $v_-$)\n` +
        `$0.2\\,\\mathrm{V}$ peak in gives $v_{out} = ${pyFormatG(VIN_PK * INV_GAIN)}$ V peak, inverted`,
      60, 372, "top_left", 13,
    );
    text(
      `$A_v = 1 + R_f / R_g = 1 + ${kohm(RF)} / ${kohm(RIN)} = ${pyFormatG(NON_GAIN)}$\n` +
        `input resistance is the op-amp's own (very high)\n` +
        `$0.2\\,\\mathrm{V}$ peak in gives $v_{out} = ${pyFormatFixed(VIN_PK * NON_GAIN, 1)}$ V peak, in phase`,
      500, 372, "top_left", 13,
    );
    text(
      `Both stages have noise gain $1 + R_f / R_{in} = ${pyFormatG(1 + RF / RIN)}$, so with $\\mathrm{GBW} = 1$ MHz ` +
        `the bandwidth is $\\approx \\mathrm{GBW} / ${pyFormatG(1 + RF / RIN)} = ${pyFormatFixed(bw / 1e3, 0)}$ kHz.`,
      60, 452, "top_left", 13, undefined, { font: "serif", italic: true },
    );

    const p = new Plot(diag, { x: [0, 2e-3], y: [-2.5, 2.5], origin: [100, 712], size: [520, 190] });
    p.grid({ xstep: 0.5e-3, ystep: 1 });
    const tickLabels = new Map<number, string>();
    for (let k = 0; k < 5; k++) tickLabels.set(k * 0.5e-3, pyFormatG(k * 0.5));
    p.axes({ xlabel: "$t$ (ms)", ylabel: "$v$ (V)", xstep: 0.5e-3, ystep: 1, size: 11, throughZero: false, xtickLabels: tickLabels });
    p.hline(0, { stroke: "#8A8F9C", dash: "" });
    for (const [gain, colour] of [[1.0, BLUE], [INV_GAIN, RED], [NON_GAIN, GREEN]] as [number, string][]) {
      p.function((t) => gain * VIN_PK * pySin(2 * Math.PI * F_IN * t), { stroke: colour, width: 2.0, n: 300 });
    }
    p.legend(
      [
        ["$v_{in}$ (0.2 V peak, 1 kHz)", BLUE, ""],
        [`inverting, $v_{out}$ (${pyFormatG(INV_GAIN)}\u00d7)`, RED, ""],
        [`non-inverting, $v_{out}$ (${pyFormatG(NON_GAIN)}\u00d7)`, GREEN, ""],
      ],
      [680, 612],
    );
    diag.caption("**Figure 2:** The same 10 k\u03a9 feedback resistor gives a gain of \u221210 or +11 depending on which input is driven", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
