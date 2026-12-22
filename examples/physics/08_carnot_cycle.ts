/**
 * The Carnot cycle of a monatomic ideal gas on a P-V diagram.
 *
 * Two isotherms (T_h = 600 K, T_c = 300 K) and two adiabats (P V^gamma = const, gamma = 5/3)
 * enclose the work done per cycle. Heat Q_h enters on the hot isotherm and Q_c leaves on the cold
 * one; the efficiency is 1 - T_c/T_h.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyLog, pyPow } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyG } from "./_fmt.js";

type Pt = [number, number];

const [N_MOL, R_GAS, GAMMA] = [0.1, 8.314, 5 / 3]; // a monatomic ideal gas
const [TH, TC] = [600.0, 300.0];
const [VA, VB] = [2.0, 5.0]; // litres
const [RED, BLUE, INK] = ["#9C2F2F", "#1F2F57", "#111111"];
const f1 = (x: number): string => pyFormatFixed(x, 1);
const f0 = (x: number): string => pyFormatFixed(x, 0);

/** kPa for N_MOL moles at T kelvin in V litres (n R T / V, with R in J/(mol K)). */
function pressure(T: number, V: number): number {
  return (N_MOL * R_GAS * T) / V;
}

export function diagram(): Diagram {
  const k = pyPow(TH / TC, 1 / (GAMMA - 1));
  const [VC, VD] = [VB * k, VA * k];
  const pts: Record<string, Pt> = {
    A: [VA, pressure(TH, VA)], B: [VB, pressure(TH, VB)],
    C: [VC, pressure(TC, VC)], D: [VD, pressure(TC, VD)],
  };
  const qh = N_MOL * R_GAS * TH * pyLog(VB / VA);
  const qc = N_MOL * R_GAS * TC * pyLog(VC / VD);
  const work = qh - qc;
  const eff = work / qh;

  const iso = (T: number) => (V: number): number => pressure(T, V);
  const adiabat = (point: Pt) => {
    const [v0, p0] = point;
    return (V: number): number => p0 * pyPow(v0 / V, GAMMA);
  };

  return Diagram.run("Carnot cycle", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 16], y: [0, 260], origin: [90, 440], size: [560, 380] });
    p.grid({ xstep: 2, ystep: 40 });
    p.axes({ xlabel: "$V$ (L)", ylabel: "$P$ (kPa)", xstep: 2, ystep: 40, throughZero: false });

    // Shade the enclosed region from the four sampled branches.
    const branch = (f: (v: number) => number, a: number, b: number, n = 60): Pt[] => {
      const out: Pt[] = [];
      for (let i = 0; i <= n; i++) out.push(p.px(a + ((b - a) * i) / n, f(a + ((b - a) * i) / n)));
      return out;
    };
    const loop = [
      ...branch(iso(TH), VA, VB), ...branch(adiabat(pts["B"]!), VB, VC),
      ...branch(iso(TC), VC, VD), ...branch(adiabat(pts["D"]!), VD, VA),
    ];
    diag.polygon(loop, { style: new Style({ fill: "#DCE6F2", fillOpacity: 0.75, stroke: "none" }), z: -2 });

    // Faint extensions of the isotherms, then the four branches of the cycle.
    p.function(iso(TH), 1.0, 16, { stroke: "#C9A9A9", width: 0.9, dash: "4,3" });
    p.function(iso(TC), 1.0, 16, { stroke: "#A9B4C9", width: 0.9, dash: "4,3" });
    p.function(iso(TH), VA, VB, { stroke: RED, width: 2.4 });
    p.function(iso(TC), VC, VD, { stroke: BLUE, width: 2.4 });
    p.function(adiabat(pts["B"]!), VB, VC, { stroke: INK, width: 2.4 });
    p.function(adiabat(pts["D"]!), VD, VA, { stroke: INK, width: 2.4 });

    const arrowOn = (f: (v: number) => number, a: number, b: number, color: string): void => {
      const xm = (a + b) / 2;
      const h = 0.05 * (b - a);
      const [u, v] = [p.px(xm - h, f(xm - h)), p.px(xm + h, f(xm + h))];
      diag.connect(u, v, { routing: "direct", width: 2.4, color, head: "stealth" });
    };

    arrowOn(iso(TH), VA, VB, RED);
    arrowOn(adiabat(pts["B"]!), VB, VC, INK);
    // The cooling isotherm is traversed from C to D, so run the arrow that way.
    let xm = (VC + VD) / 2;
    let h = 0.05 * (VC - VD);
    diag.connect(p.px(xm + h, iso(TC)(xm + h)), p.px(xm - h, iso(TC)(xm - h)), {
      routing: "direct", width: 2.4, color: BLUE, head: "stealth",
    });
    xm = (VD + VA) / 2;
    diag.connect(
      p.px(xm + 0.03 * (VD - VA), adiabat(pts["D"]!)(xm + 0.03 * (VD - VA))),
      p.px(xm - 0.03 * (VD - VA), adiabat(pts["D"]!)(xm - 0.03 * (VD - VA))),
      { routing: "direct", width: 2.4, color: INK, head: "stealth" },
    );

    const offsets: Record<string, [number, number, string]> = {
      A: [-10, -6, "bottom_right"], B: [8, -8, "bottom_left"], C: [8, -8, "bottom_left"], D: [8, -8, "bottom_left"],
    };
    for (const [name, [v, pr]] of Object.entries(pts)) {
      const [dx, dy, anc] = offsets[name]!;
      p.dot(v, pr, { radius: 4, label: `**${name}**`, size: 14, dx, dy, anchor: anc });
    }

    p.label(9.0, pressure(TH, 9.0), `isotherm $T_h = ${pyG(TH)}$ K`, { dy: -10, anchor: "bottom_left", color: RED, size: 13 });
    p.label(11.0, pressure(TC, 11.0), `isotherm $T_c = ${pyG(TC)}$ K`, { dy: -16, anchor: "bottom_left", color: BLUE, size: 13 });
    xm = (VD + VA) / 2;
    p.label(xm, adiabat(pts["D"]!)(xm), "adiabat", { dx: -14, anchor: "right_center", size: 12 });
    const xq = (VA + VB) / 2;
    p.label(xq, iso(TH)(xq), `$Q_h = ${f0(qh)}$ J in`, { dx: 14, dy: -6, anchor: "bottom_left", size: 13, color: RED });
    const xc = (VD + VC) / 2;
    p.label(xc, iso(TC)(xc), `$Q_c = ${f0(qc)}$ J out`, { dy: 12, anchor: "top_center", size: 13, color: BLUE });
    p.label(3.6, 117, "$W$", { anchor: "center", size: 16 });

    const x0 = 90 + 560 + 50;
    diag
      .text(
        "**State points**\n" +
          Object.entries(pts).map(([n, [v, pr]]) => `${n}:  $V = ${f1(v)}$ L,  $P = ${f1(pr)}$ kPa`).join("\n"),
        { size: 13 },
      )
      .at(x0, 80, "top_left");
    diag
      .text(
        "**Four steps**\n" +
          "A to B: isothermal expansion, heat $Q_h$ taken in\n" +
          "B to C: adiabatic expansion, gas cools to $T_c$\n" +
          "C to D: isothermal compression, heat $Q_c$ given out\n" +
          "D to A: adiabatic compression, gas warms to $T_h$",
        { size: 13 },
      )
      .at(x0, 190, "top_left");
    diag
      .text(
        `$V_C = V_B (T_h / T_c)^{1/(\\gamma - 1)} = ${f1(VC)}$ L,  $V_D = ${f1(VD)}$ L\n` +
          `$W = Q_h - Q_c = ${f0(work)}$ J\n$\\eta = W / Q_h = 1 - T_c / T_h = ${f0(100 * eff)}$ percent`,
        { size: 13 },
      )
      .at(x0, 330, "top_left");
    diag.caption("**Figure 8:** The Carnot cycle of an ideal gas: two isotherms and two adiabats enclose the work done per cycle", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
