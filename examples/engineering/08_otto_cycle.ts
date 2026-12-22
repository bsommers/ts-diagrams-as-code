/** The air-standard Otto cycle on P-v and T-s diagrams with computed state points and thermal efficiency. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyExp, pyLog, pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [CV, R, GAMMA] = [0.718, 0.287, 1.4];
const [RATIO, T1, P1, T3] = [8.0, 300.0, 100.0, 1800.0];
const [RED, BLUE] = ["#9C2F2F", "#1F2F57"];

export function diagram(): Diagram {
  const v1 = (R * T1) / P1;
  const v2 = v1 / RATIO;
  const t2 = T1 * pyPow(RATIO, GAMMA - 1);
  const p2 = P1 * pyPow(RATIO, GAMMA);
  const p3 = (p2 * T3) / t2;
  const t4 = T3 / pyPow(RATIO, GAMMA - 1);
  const p4 = p3 / pyPow(RATIO, GAMMA);
  const s3 = CV * pyLog(T3 / t2);
  const [qin, qout] = [CV * (T3 - t2), CV * (t4 - T1)];
  const eta = 1 - qout / qin;
  if (!(Math.abs(eta - (1 - pyPow(RATIO, 1 - GAMMA))) < 1e-9)) throw new Error("assertion failed");
  const P: Record<number, Pt> = { 1: [v1, P1], 2: [v2, p2], 3: [v2, p3], 4: [v1, p4] };
  const S: Record<number, Pt> = { 1: [0.0, T1], 2: [0.0, t2], 3: [s3, T3], 4: [s3, t4] };
  const f0 = (v: number): string => pyFormatFixed(v, 0);
  return Diagram.run("Otto cycle", { theme: "paper" }, (diag) => {
    const a = new Plot(diag, { x: [0, 1.0], y: [-500, 5500], origin: [110.0, 470.0], size: [400.0, 330.0] });
    a.grid({ xstep: 0.2, ystep: 1000 });
    a.axes({ xlabel: "$v$ (m$^3$/kg)", ylabel: "$P$ (kPa)", xstep: 0.2, ystep: 1000, throughZero: false });
    const loop: Pt[] = [];
    for (let i = 0; i < 61; i++) {
      const v = v2 + ((v1 - v2) * i) / 60;
      loop.push(a.px(v, p2 * pyPow(v2 / v, GAMMA)));
    }
    loop.push(a.px(v1, p4));
    for (let i = 0; i < 61; i++) {
      const v = v1 - ((v1 - v2) * i) / 60;
      loop.push(a.px(v, p3 * pyPow(v2 / v, GAMMA)));
    }
    diag.polygon(loop, { style: new Style({ fill: "#F2DADA", fillOpacity: 0.8, stroke: "none" }), z: -2 });
    a.function((v) => P1 * pyPow(v1 / v, GAMMA), v2, v1, { stroke: BLUE, width: 2.4 });
    a.function((v) => p3 * pyPow(v2 / v, GAMMA), v2, v1, { stroke: RED, width: 2.4 });
    a.polyline([P[2]!, P[3]!], { stroke: RED, width: 2.4 });
    a.polyline([P[4]!, P[1]!], { stroke: BLUE, width: 2.4 });
    const offs: Record<number, [number, number, string]> = {
      1: [10, 4, "top_left"], 2: [-10, 4, "top_right"], 3: [-10, -4, "bottom_right"], 4: [10, -4, "bottom_left"],
    };
    for (const i of [1, 2, 3, 4]) {
      const [v, p] = P[i]!;
      const [dx, dy, an] = offs[i]!;
      a.dot(v, p, { radius: 4, label: `**${i}**`, size: 14, dx, dy, anchor: an });
    }
    a.legend(
      [["1-2 compression, 4-1 heat rejection", BLUE, ""], ["2-3 heat addition, 3-4 expansion", RED, ""]],
      [300.0, 200.0],
      { size: 12 },
    );

    const b = new Plot(diag, { x: [-0.1, 1.0], y: [0, 2000], origin: [640.0, 470.0], size: [400.0, 330.0] });
    b.grid({ xstep: 0.2, ystep: 500 });
    b.axes({ xlabel: "$s - s_1$ (kJ/kg K)", ylabel: "$T$ (K)", xstep: 0.2, ystep: 500, throughZero: false });

    const isochore = (sa: number, ta: number) => (s: number): number => ta * pyExp((s - sa) / CV);
    b.polyline([[0.0, T1], [0.0, t2]], { stroke: BLUE, width: 2.4 });
    b.polyline([[s3, T3], [s3, t4]], { stroke: RED, width: 2.4 });
    b.function(isochore(0.0, t2), 0.0, s3, { stroke: RED, width: 2.4 });
    b.function(isochore(0.0, T1), 0.0, s3, { stroke: BLUE, width: 2.4 });
    const sOffs: Record<number, [number, number, string]> = {
      1: [-10, 4, "top_right"], 2: [-10, -4, "bottom_right"], 3: [10, -4, "bottom_left"], 4: [10, 4, "top_left"],
    };
    for (const i of [1, 2, 3, 4]) {
      const [s, t] = S[i]!;
      const [dx, dy, an] = sOffs[i]!;
      b.dot(s, t, { radius: 4, label: `**${i}**`, size: 14, dx, dy, anchor: an });
    }
    b.label(0.3, 900, "$v = v_1$", { size: 11, anchor: "left_center", color: BLUE });
    b.label(0.2, 1750, "$v = v_2$", { size: 11, anchor: "left_center", color: RED, dx: -20, dy: -8 });
    diag
      .text(
        `$r = ${String(RATIO)}$,  $T_2 = ${f0(t2)}$ K,  $T_4 = ${f0(t4)}$ K,  $P_3 = ${f0(p3)}$ kPa\n` +
          `$q_{in} = c_v(T_3 - T_2) = ${f0(qin)}$ kJ/kg,  $q_{out} = c_v(T_4 - T_1) = ${f0(qout)}$ kJ/kg\n` +
          `$\\eta = 1 - r^{1-\\gamma} = ${pyFormatFixed(eta * 100, 1)}\\,\\%$`,
        { size: 13 },
      )
      .at(110.0, 540.0, "top_left");
    diag.caption("**Figure 8:** Air-standard Otto cycle on P-v and T-s diagrams with computed state points and thermal efficiency", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
