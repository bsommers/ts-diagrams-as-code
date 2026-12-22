/** Pharmacokinetic concentration-time curves (medical domain): IV bolus versus oral dosing on a log axis. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyExp, pyLog } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [RED, BLUE, AMBER] = ["#B03A3A", "#2F5FA8", "#8A5A00"];
const [D, V, F] = [500.0, 50.0, 0.8]; // mg, L, oral bioavailability
const T_HALF = 4.0; // h
const K = pyLog(2) / T_HALF; // 1/h
const KA = 0.5; // 1/h
const C0 = D / V; // mg/L at t = 0 after the bolus

const iv = (t: number): number => C0 * pyExp(-K * t);

const oral = (t: number): number => ((F * D * KA) / (V * (KA - K))) * (pyExp(-K * t) - pyExp(-KA * t));

export function diagram(): Diagram {
  const tmax = pyLog(KA / K) / (KA - K); // time of peak oral concentration
  const cmax = oral(tmax);
  return Diagram.run("Pharmacokinetic concentration-time curves", { theme: "paper" }, (diag) => {
    const pl = new Plot(diag, { x: [0, 24], y: [0.1, 20], origin: [110, 440], size: [620, 330], yscale: "log" });
    pl.grid({ xstep: 4 });
    pl.axes({
      xlabel: "Time (h)", ylabel: "Plasma concentration $C$ (mg/L)", xstep: 4, throughZero: false, arrows: false,
      ytickLabels: new Map([[0.1, "0.1"], [0.2, "0.2"], [0.5, "0.5"], [1, "1"], [2, "2"], [5, "5"], [10, "10"], [20, "20"]]),
    });
    pl.function(iv, { lo: 0, hi: 24, stroke: RED, width: 2.4 });
    pl.function(oral, { lo: 0, hi: 24, stroke: BLUE, width: 2.4 });
    // Half-life: C falls from C0 to C0/2 in T_HALF (read off the IV curve at two successive halvings).
    for (let n = 0; n < 3; n++) {
      const t = n * T_HALF;
      pl.dot(t, iv(t), { radius: 3.5 });
      pl.line([t, iv(t)], [t + T_HALF, iv(t)], { stroke: AMBER, dash: "5,4" });
      pl.line([t + T_HALF, iv(t)], [t + T_HALF, iv(t) / 2], { stroke: AMBER, dash: "5,4" });
    }
    pl.dot(3 * T_HALF, iv(3 * T_HALF), { radius: 3.5 });
    pl.label(T_HALF, C0 * 0.71, "$t_{1/2} = 4$ h", { size: 12, anchor: "left_center", dx: 6, color: AMBER });
    pl.label(0, C0, `$C_0 = D/V = ${String(C0)}$ mg/L`, { size: 12, anchor: "bottom_left", dx: 8, dy: -8 });
    pl.dot(tmax, cmax, { radius: 4.0 });
    pl.label(tmax, cmax, "$C_{\\max}$", { size: 12, anchor: "bottom_right", dx: -6, dy: -6, color: BLUE });
    pl.label(19, iv(19), "IV bolus", { size: 13, anchor: "top_right", dx: 0, dy: 12, color: RED });
    pl.label(14, oral(14), "Oral", { size: 13, anchor: "bottom_right", dx: 0, dy: -10, color: BLUE });
    diag
      .text(
        "IV: $C = (D/V)\\,e^{-kt}$\n" +
          "Oral: $C = F D k_a (e^{-kt} - e^{-k_a t}) / [V (k_a - k)]$\n" +
          `$D = ${String(D)}$ mg, $V = ${String(V)}$ L, $F = ${String(F)}$\n` +
          `$k = \\ln 2 / t_{1/2} = ${ff(K, 3)}$ h$^{-1}$, $k_a = ${String(KA)}$ h$^{-1}$\n` +
          `$C_{\\max} = ${ff(cmax, 1)}$ mg/L at $t_{\\max} = ${ff(tmax, 1)}$ h\n` +
          `AUC (oral) $= F D / (V k) = ${ff((F * D) / (V * K), 0)}$ mg$\\cdot$h/L`,
        { size: 12 },
      )
      .at(770, 140, "top_left");
    diag.caption(
      "**Figure 4:** One-compartment pharmacokinetics on a log axis. After an IV bolus concentration halves every\n" +
        "$t_{1/2}$ = 4 h; after oral dosing it rises at rate $k_a$ to $C_{\\max}$, then declines parallel to the IV curve",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
