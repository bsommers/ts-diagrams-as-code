/** Reaction energy profiles (chemistry domain): activation energy, reaction enthalpy and a catalysed pathway. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [INK, RED, BLUE, GREEN] = ["#111111", "#9C2F2F", "#1F2F57", "#2E6B3F"];
// name, reactants, transition state, products, catalysed transition state (kJ/mol)
const PANELS: [string, number, number, number, number][] = [
  ["Exothermic", 60.0, 120.0, 20.0, 85.0],
  ["Endothermic", 20.0, 100.0, 70.0, 88.0],
];
const XT = 0.5; // reaction coordinate of the transition state

/** Python `f"{x:g}"` for the whole-number energies used here. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

function smooth(t: number): number {
  t = Math.min(Math.max(t, 0.0), 1.0);
  return t * t * (3 - 2 * t);
}

function profile(er: number, et: number, ep: number): (x: number) => number {
  return (x: number): number => {
    if (x <= XT) return er + (et - er) * smooth(x / XT);
    return et + (ep - et) * smooth((x - XT) / (1 - XT));
  };
}

export function diagram(): Diagram {
  return Diagram.run("Reaction energy profiles", { theme: "paper" }, (diag) => {
    PANELS.forEach(([name, er, et, ep, ecat], k) => {
      const p = new Plot(diag, { x: [0, 1], y: [0, 140], origin: [100 + k * 440, 440], size: [330, 330] });
      p.axes({ ylabel: "energy", labels: false, throughZero: false, xstep: 10, ystep: 1000 });
      diag.text("reaction coordinate", { size: 12 }).at(p.px(0.5, 0)[0], 458, "top_center");
      p.function(profile(er, et, ep), 0, 1, { stroke: INK, width: 2.6 });
      p.function(profile(er, ecat, ep), 0, 1, { stroke: GREEN, width: 2.2, dash: "6,4" });
      const [ea, eaCat, dh] = [et - er, ecat - er, ep - er];

      p.line([0.0, er], [0.97, er], { stroke: "#888888", width: 0.8, dash: "3,3" });
      p.line([0.04, et], [XT, et], { stroke: "#888888", width: 0.8, dash: "3,3" });
      p.label(0.02, er, "reactants", { size: 12, anchor: "top_left", dy: 5 });
      p.label(0.92, ep, "products", { size: 12, anchor: "top_right", dy: 5 });
      p.label(XT, et, "transition state", { size: 12, anchor: "bottom_center", dy: -8 });

      const [a0, a1] = [p.px(0.04, er), p.px(0.04, et)];
      diag.connect(a0, a1, { routing: "direct", twoWay: true, width: 1.1, arrowSize: 0.7, color: RED });
      diag.text(`$E_a = ${g(ea)}$`, { size: 13, color: RED }).at(a0[0] + 7, a1[1] + 18, "left_center");
      const [c0, c1] = [p.px(XT, er), p.px(XT, ecat)];
      diag.connect(c0, c1, { routing: "direct", twoWay: true, width: 1.1, arrowSize: 0.7, color: GREEN });
      const yC = er + 0.2 * (ecat - er);
      diag.text(`$E_a' = ${g(eaCat)}$`, { size: 12, color: GREEN }).at(c0[0] - 7, p.px(XT, yC)[1], "right_center");
      const [d0, d1] = [p.px(0.97, er), p.px(0.97, ep)];
      diag.connect(d0, d1, { routing: "direct", width: 1.4, arrowSize: 0.8, color: BLUE });
      const sign = dh > 0 ? "+" : "\u2212";
      diag.text(`$\\Delta H = ${sign}${g(Math.abs(dh))}$`, { size: 13, color: BLUE }).at(d0[0] + 8, (d0[1] + d1[1]) / 2, "left_center");
      p.legend([["uncatalysed", INK, ""], ["catalysed", GREEN, "6,4"]], [p.ox + 215, 118], { size: 12 });

      diag.text(`**${name}**: $\\Delta H ${dh < 0 ? "<" : ">"} 0$`, { size: 15 }).at(p.px(0.5, 0)[0], 90, "center");
    });
    diag
      .text(
        "Energies in kJ/mol. A catalyst lowers $E_a$ for the forward and the reverse step alike,\n" +
          "so it changes how fast equilibrium is reached, not where it lies ($\\Delta H$ is unchanged).",
        { size: 13 },
      )
      .at(480, 495, "top_center");
    diag.caption("**Figure 1:** Reaction energy profiles: activation energy $E_a$, reaction enthalpy $\\Delta H$ and a catalysed pathway", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
