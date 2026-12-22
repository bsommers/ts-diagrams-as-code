/**
 * An NMOS common-source amplifier with a divider bias network and a bypassed source resistor.
 *
 * The schematic is built from path symbols. The bias point is solved from the
 * square-law model (the quadratic for I_D is solved in closed form), and the
 * small-signal gain, input and output resistance follow from it. The output
 * characteristics carry the DC load line and the quiescent point.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyRepr, pyFormatG } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { INK, WHITE, WIRE, capacitor, circle, ground, resistor, seg } from "./_symbols.js";

const [VDD, VT, K] = [12.0, 2.0, 2e-3]; // volt, volt, A/V^2 (K = mu*Cox*W/L)
const [R1, R2, RD, RS, RL] = [470e3, 220e3, 5.6e3, 1e3, 10e3];
const [BLUE, RED, GREY] = ["#1F2F57", "#9C2F2F", "#8A8F9C"];
const fx = (x: number, d: number): string => pyFormatFixed(x, d);

/** Solve I_D = (K/2)(V_G - I_D R_S - V_T)^2 for the saturation branch. */
function bias(): [number, number] {
  const vg = (VDD * R2) / (R1 + R2);
  // (K/2)(x - I R_S)^2 = I with x = V_G - V_T  ->  (K/2) R_S^2 I^2 - (1 + K x R_S) I + (K/2) x^2 = 0
  const x = vg - VT;
  const [qa, qb, qc] = [(K / 2) * pyPow(RS, 2), -(1 + K * x * RS), (K / 2) * pyPow(x, 2)];
  const iD = (-qb - Math.sqrt(pyPow(qb, 2) - 4 * qa * qc)) / (2 * qa);
  return [vg, iD];
}

function drainCurrent(vgs: number, vds: number): number {
  const vov = vgs - VT;
  if (vov <= 0) return 0.0;
  return vds < vov ? K * (vov * vds - pyPow(vds, 2) / 2) : (K / 2) * pyPow(vov, 2);
}

export function diagram(): Diagram {
  const [vg, iD] = bias();
  const vgs = vg - iD * RS;
  const vov = vgs - VT;
  const gm = K * vov;
  const [vd, vs] = [VDD - iD * RD, iD * RS];
  const rPar = (RD * RL) / (RD + RL);
  const av = -gm * rPar;
  const rIn = (R1 * R2) / (R1 + R2);
  const [gy, rail] = [220.0, 60.0]; // gate level and supply rail
  const [mx, dx_] = [300.0, 340.0]; // gate-plate x and drain/source column x
  return Diagram.run("NMOS common-source amplifier", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 14, color?: string): void => {
      diag.text(s, color === undefined ? { size } : { size, color }).at(x, yy, anchor);
    };

    const wires = [
      seg([120, rail], [dx_ + 60, rail]),
      seg([150, rail + 80], [150, gy]), seg([150, gy], [mx, gy]),
      seg([dx_, rail + 70], [dx_, gy - 54]),
      seg([dx_, gy + 54], [dx_, gy + 80], [dx_ + 70, gy + 80]),
      seg([dx_, gy - 74], [dx_ + 60, gy - 74]), seg([dx_ + 110, gy - 74], [dx_ + 170, gy - 74]),
      seg([dx_ + 140, gy - 74], [dx_ + 140, gy - 74 + 24]),
      seg([30 + 5, gy], [60, gy]), seg([110, gy], [150, gy]),
    ];
    diag.path(wires.join(" "), { style: WIRE });
    diag.path(resistor([150, rail], [150, rail + 80]), { style: WIRE }); // R1
    diag.path(resistor([150, gy], [150, gy + 80]), { style: WIRE }); // R2
    diag.path(ground(150, gy + 80), { style: WIRE });
    diag.path(resistor([dx_, rail], [dx_, rail + 70]), { style: WIRE }); // RD
    diag.path(capacitor([60, gy], [110, gy]), { style: WIRE }); // C_in
    diag.path(capacitor([dx_ + 60, gy - 74], [dx_ + 110, gy - 74]), { style: WIRE }); // C_out
    diag.path(resistor([dx_ + 140, gy - 74 + 24], [dx_ + 140, gy + 56]), { style: WIRE }); // R_L
    diag.path(ground(dx_ + 140, gy + 56), { style: WIRE });
    // transistor: gate plate, channel in three pieces, drain and source leads
    diag.path(
      [
        seg([mx, gy - 28], [mx, gy + 28]),
        seg([mx + 12, gy - 30], [mx + 12, gy - 18]), seg([mx + 12, gy - 8], [mx + 12, gy + 8]),
        seg([mx + 12, gy + 18], [mx + 12, gy + 30]),
        seg([mx + 12, gy - 24], [dx_, gy - 24], [dx_, gy - 54]),
        seg([mx + 12, gy + 24], [dx_, gy + 24], [dx_, gy + 54]),
        seg([mx + 12, gy], [dx_, gy], [dx_, gy + 24]),
      ].join(" "),
      { style: WIRE },
    );
    diag.path(`M ${pyRepr(mx + 13)} ${pyRepr(gy)} L ${pyRepr(mx + 24)} ${pyRepr(gy - 6)} L ${pyRepr(mx + 24)} ${pyRepr(gy + 6)} Z`, {
      style: new Style({ fill: INK, stroke: INK, strokeWidth: 1.0 }),
    });
    // source network: R_S in parallel with the bypass capacitor
    diag.path(resistor([dx_, gy + 80], [dx_, gy + 150]), { style: WIRE });
    diag.path(capacitor([dx_ + 70, gy + 80], [dx_ + 70, gy + 150]), { style: WIRE });
    diag.path(seg([dx_, gy + 150], [dx_ + 70, gy + 150]), { style: WIRE });
    diag.path(ground(dx_ + 35, gy + 150), { style: WIRE });
    // circle(30, gy, 5): the first circle has an int centre x and radius, so its x coordinates print as ints.
    const circ30 = `M 25 ${pyRepr(gy)} A 5 5 0 1 0 35 ${pyRepr(gy)} A 5 5 0 1 0 25 ${pyRepr(gy)} Z`;
    diag.path([circ30, circle(dx_ + 170, gy - 74, 5)].join(" "), { style: WHITE, z: 1 });
    for (const [jx, jy] of [[150, gy], [dx_, gy - 74], [dx_ + 140, gy - 74], [dx_, gy + 80]] as [number, number][]) {
      diag.point(jx, jy, { dot: true, radius: 4 });
    }
    text("$v_{in}$", 30, gy - 14, "bottom_center", 15);
    text("$v_{out}$", dx_ + 170, gy - 90, "bottom_center", 15);
    text(`$V_{DD} = ${pyFormatG(VDD)}$ V`, 124, rail - 8, "bottom_left");
    text(`$R_1 = ${pyFormatG(R1 / 1e3)}\\,\\mathrm{k}\\Omega$`, 136, rail + 40, "right_center");
    text(`$R_2 = ${pyFormatG(R2 / 1e3)}\\,\\mathrm{k}\\Omega$`, 136, gy + 40, "right_center");
    text(`$R_D = ${pyFormatG(RD / 1e3)}\\,\\mathrm{k}\\Omega$`, dx_ - 14, rail + 35, "right_center");
    text(`$R_S = ${pyFormatG(RS / 1e3)}\\,\\mathrm{k}\\Omega$`, dx_ - 14, gy + 115, "right_center");
    text("$C_S$", dx_ + 96, gy + 115, "left_center");
    text("$C_{in}$", 85, gy - 24, "bottom_center");
    text("$C_{out}$", dx_ + 85, gy - 100, "bottom_center");
    text(`$R_L = ${pyFormatG(RL / 1e3)}\\,\\mathrm{k}\\Omega$`, dx_ + 154, gy - 8, "left_center");
    text("$V_G$", 205, gy - 14, "bottom_center", 14, RED);
    text("$V_D$", dx_ + 12, gy - 90, "bottom_left", 14, RED);
    text("$V_S$", dx_ + 12, gy + 66, "bottom_left", 14, RED);

    text(
      "**DC bias** (square law, $V_T = 2$ V, $K = 2$ mA/V$^2$)\n" +
        `$V_G = V_{DD} R_2 / (R_1 + R_2) = ${fx(vg, 2)}$ V\n` +
        `$I_D = (K/2)(V_G - I_D R_S - V_T)^2 = ${fx(iD * 1e3, 3)}$ mA\n` +
        `$V_{GS} = ${fx(vgs, 2)}$ V, $V_{ov} = ${fx(vov, 2)}$ V\n` +
        `$V_S = ${fx(vs, 2)}$ V, $V_D = V_{DD} - I_D R_D = ${fx(vd, 2)}$ V\n` +
        `$V_{DS} = ${fx(vd - vs, 2)}$ V $> V_{ov}$: saturation`,
      600, 70, "top_left", 13,
    );
    text(
      "**Small signal** ($C_S$ bypasses $R_S$)\n" +
        `$g_m = K V_{ov} = ${fx(gm * 1e3, 2)}$ mS\n` +
        `$A_v = -g_m (R_D \\parallel R_L) = -${fx(gm * 1e3, 2)}\\,\\mathrm{mS} \\times ${fx(rPar / 1e3, 2)}\\,\\mathrm{k}\\Omega = ${fx(av, 2)}$\n` +
        `$R_{in} = R_1 \\parallel R_2 = ${fx(rIn / 1e3, 0)}\\,\\mathrm{k}\\Omega$,  $R_{out} = R_D = ${pyFormatG(RD / 1e3)}\\,\\mathrm{k}\\Omega$`,
      600, 230, "top_left", 13,
    );

    const p = new Plot(diag, { x: [0, VDD], y: [0, 3.0], origin: [110, 690], size: [420, 230] });
    p.grid({ xstep: 2, ystep: 0.5 });
    p.axes({ xlabel: "$V_{DS}$ (V)", ylabel: "$I_D$ (mA)", xstep: 2, ystep: 0.5, throughZero: false });
    for (const [v, colour] of [[2.5, GREY], [3.5, GREY], [vgs, BLUE]] as [number, string][]) {
      p.function((x) => drainCurrent(v, x) * 1e3, { stroke: colour, width: v === vgs ? 2.0 : 1.3, n: 240 });
      p.label(VDD, drainCurrent(v, VDD) * 1e3, v === vgs ? `$V_{GS} = ${fx(v, 2)}$ V` : `${pyFormatG(v)} V`, {
        size: 11, anchor: "left_center", dx: 6, color: v === vgs ? BLUE : "#555555",
      });
    }
    p.line([0, (VDD / (RD + RS)) * 1e3], [VDD, 0], { stroke: RED, dash: "6,4", width: 1.5 });
    p.label(1.2, (VDD / (RD + RS)) * 1e3, "load line, slope $-1/(R_D + R_S)$", { size: 11, color: RED, anchor: "left_center", dx: 6, dy: -12 });
    p.dot(vd - vs, iD * 1e3, { radius: 4.5, label: `Q (${fx(vd - vs, 2)} V, ${fx(iD * 1e3, 3)} mA)`, dx: 10, dy: -10, anchor: "bottom_left" });
    diag.text("**Output characteristics**", { size: 14 }).at(320, 460, "bottom_center");
    diag.caption("**Figure 3:** Bias network, quiescent point and small-signal gain of a bypassed common-source stage", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
