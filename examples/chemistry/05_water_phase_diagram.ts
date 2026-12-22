/** Water phase diagram (chemistry domain). */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff, pyRepr } from "../../src/py/format.js";
import { pyExp, pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [TT, PT] = [273.16, 611.657]; // triple point: K, Pa
const [TC, PC] = [647.096, 22.064e6]; // critical point: K, Pa
const ATM = 101325.0;
const [R, H_SUB] = [8.314, 51100.0]; // J/(mol K), J/mol
const [BLUE, RED, GREEN] = ["#1F2F57", "#9C2F2F", "#2E6B3F"];
const WAGNER = [-7.85951783, 1.84408259, -11.7866497, 22.6807411, -15.9618719, 1.80122502];

/** Saturation pressure (Pa), IAPWS-IF97 Wagner form. */
function pVap(t: number): number {
  const th = 1 - t / TC;
  const [a1, a2, a3, a4, a5, a6] = WAGNER as [number, number, number, number, number, number];
  const s = a1 * th + a2 * pyPow(th, 1.5) + a3 * pyPow(th, 3) + a4 * pyPow(th, 3.5) + a5 * pyPow(th, 4) + a6 * pyPow(th, 7.5);
  return PC * pyExp((TC / t) * s);
}

function pSub(t: number): number {
  return PT * pyExp((-H_SUB / R) * (1 / t - 1 / TT));
}

/** Ice Ih melting pressure (Pa), IAPWS R14. */
function pMelt(t: number): number {
  const th = t / TT;
  return (
    PT *
    (1 + 1.19539337e6 * (1 - pyPow(th, 3)) + 8.08183159e4 * (1 - pyPow(th, 25.75)) + 3.3382686e3 * (1 - pyPow(th, 103.75)))
  );
}

function tBoil(p: number): number {
  let [lo, hi] = [TT, TC];
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (pVap(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function diagram(): Diagram {
  const tB = tBoil(ATM);
  const tIh3 = 251.165; // ice Ih / III / liquid triple point
  return Diagram.run("Water phase diagram", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [190, 800], y: [1e-1, 1e9], origin: [90, 440], size: [560, 350], yscale: "log" });
    for (let dec = 0; dec < 10; dec++) {
      p.line([190, pyPow(10.0, dec)], [800, pyPow(10.0, dec)], { stroke: "#E3E6EE", width: 0.8 });
    }
    p.axes({ xlabel: "temperature $T$ (K)", ylabel: "pressure $P$ (Pa)", xstep: 100, throughZero: false });

    // Supercritical region, shaded.
    const d = diag;
    const corner = [p.px(TC, PC), p.px(800, PC), p.px(800, 1e9), p.px(TC, 1e9)];
    d.polygon(corner, { style: new Style({ fill: "#F3E6D3", stroke: "none", opacity: 0.8 }), z: -3 });
    p.label(725, 3e8, "supercritical\nfluid", { size: 12, anchor: "center", color: "#8A5A00" });
    p.vline(TC, { stroke: "#8A5A00", width: 0.9 });
    p.line([TC, PC], [800, PC], { stroke: "#8A5A00", width: 0.9, dash: "5,4" });

    p.function(pSub, 190, TT, { stroke: GREEN, width: 2.6, n: 200 });
    p.function(pVap, TT, TC, { stroke: BLUE, width: 2.6, n: 300 });
    p.parametric((th) => th * TT, (th) => pMelt(th * TT), 0.9195, 1.0, { stroke: RED, width: 2.6, n: 200 });

    p.line([190, ATM], [800, ATM], { stroke: "#888888", width: 0.9, dash: "3,3" });
    p.label(795, ATM, "1 atm", { size: 11, anchor: "bottom_right", dy: -3, color: "#555555" });
    p.dot(TT, PT, { radius: 4.5 });
    p.dot(TC, PC, { radius: 4.5 });
    p.dot(tB, ATM, { radius: 4.0 });
    p.dot(tIh3, pMelt(tIh3), { radius: 3.5 });

    p.label(228, 5e5, "**solid**\n(ice $I_h$)", { size: 13, anchor: "center" });
    p.label(335, 3e6, "**liquid**", { size: 13, anchor: "center" });
    p.label(470, 1e1, "**gas**\n(vapour)", { size: 13, anchor: "center" });
    p.label(TT, PT, "triple point", { size: 12, anchor: "top_left", dx: 8, dy: 10 });
    p.label(TC, PC, "critical point", { size: 12, anchor: "right_center", dx: -9, dy: -14 });
    p.label(tB, ATM, "normal boiling point", { size: 12, anchor: "top_left", dx: 8, dy: 8 });
    p.label(215, 3e0, "sublimation", { size: 11, anchor: "bottom_left", color: GREEN, dx: 40, dy: -8 });
    p.label(tIh3, pMelt(tIh3), "melting", { size: 11, anchor: "right_center", dx: -9, color: RED });
    p.label(520, 8e5, "vaporisation", { size: 11, anchor: "center", color: BLUE });

    const x0 = 700;
    diag
      .text(
        "**Special points**\n" +
          `Triple point: ${pyRepr(TT)} K (${ff(TT - 273.15, 2)} $^{\\circ}$C),\n${pyRepr(PT)} Pa\n` +
          `Critical point: ${pyRepr(TC)} K (${ff(TC - 273.15, 1)} $^{\\circ}$C),\n${ff(PC / 1e6, 3)} MPa\n` +
          `Normal boiling point: ${ff(tB, 2)} K\n(${ff(tB - 273.15, 2)} $^{\\circ}$C) at 101.325 kPa`,
        { size: 13 },
      )
      .at(x0, 110, "top_left");
    diag
      .text(
        "Below 611.657 Pa liquid water cannot exist:\n" +
          "ice sublimes straight to vapour.\n" +
          "Above the critical point there is no boiling,\n" +
          "only a continuous change to a dense fluid.",
        { size: 13 },
      )
      .at(x0, 290, "top_left");
    diag.caption("**Figure 5:** Water phase diagram on a log pressure axis, with the triple point, critical point and normal boiling point marked", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
