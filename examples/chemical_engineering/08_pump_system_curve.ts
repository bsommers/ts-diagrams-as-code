/**
 * A centrifugal pump curve against the system curve: the operating point.
 *
 * Pump: H = 48 - 4.0e-4 Q^2 (Q in m3/h, H in m of water) with efficiency
 * eta = 0.78 (1 - ((Q - 240)/240)^2), best efficiency at 240 m3/h. System:
 * H = 15 + 3.0e-4 Q^2, a 15 m static lift plus friction. The operating point is
 * where the two heads are equal; closing the discharge valve raises the system
 * friction coefficient, which slides the point left along the pump curve. Shaft
 * power follows from P = rho g Q H / eta. Every number on the figure is computed
 * from these constants.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [H0, A_P] = [48.0, 4.0e-4]; // pump shutoff head (m) and curvature
const [H_ST, K_S] = [15.0, 3.0e-4]; // system static head (m) and friction coefficient
const [Q_BEP, ETA_MAX] = [240.0, 0.78];
const Q_THR = 150.0; // throttled flow, m3/h
const [BLUE, RED, GREEN, GREY] = ["#1F4E8C", "#A33A3A", "#2E6B3F", "#777777"];

/** Python `format(x, "g")`: six significant digits, trailing zeros dropped. */
function fmtG(x: number): string {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const exp = Number(x.toExponential(5).split("e")[1]);
  if (exp < -4 || exp >= 6) {
    const [m, e] = x.toExponential(5).split("e") as [string, string];
    const mant = m.includes(".") ? m.replace(/0+$/, "").replace(/\.$/, "") : m;
    const en = Number(e);
    return `${mant}e${en < 0 ? "-" : "+"}${String(Math.abs(en)).padStart(2, "0")}`;
  }
  const s = x.toFixed(Math.max(0, 5 - exp));
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

function pumpHead(q: number): number {
  return H0 - A_P * q * q;
}

function eta(q: number): number {
  return ETA_MAX * (1.0 - pyPow((q - Q_BEP) / Q_BEP, 2));
}

export function diagram(): Diagram {
  const qOp = Math.sqrt((H0 - H_ST) / (A_P + K_S));
  const hOp = pumpHead(qOp);
  const power = (1000.0 * 9.81 * (qOp / 3600.0) * hOp) / eta(qOp) / 1000.0; // kW shaft
  const kThr = (pumpHead(Q_THR) - H_ST) / pyPow(Q_THR, 2);
  const hThr = pumpHead(Q_THR);
  const etaScale = 60.0 / 0.9; // efficiency 0.9 maps to the top of the head axis

  return Diagram.run("Pump Curve against System Curve", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 300], y: [0, 60], origin: [110.0, 500.0], size: [600.0, 380.0] });
    p.grid({ xstep: 50, ystep: 10 });
    p.axes({ xlabel: "flow $Q$ (m$^3$/h)", ylabel: "head $H$ (m)", xstep: 50, ystep: 10, throughZero: false });
    // Efficiency on a secondary scale drawn on the right.
    p.function((q) => eta(q) * etaScale, 0, 300, { stroke: GREEN, width: 1.8, dash: "6,4" });
    for (const e of [20, 40, 60, 80]) {
      p.label(300, (e / 100.0) * etaScale, `${e}`, { dx: 8, size: 11, color: GREEN });
    }
    p.label(300, 60, "$\\eta$ (%)", { dx: 8, dy: -14, anchor: "left_center", size: 12, color: GREEN });
    // Curves.
    p.function(pumpHead, 0, 300, { stroke: BLUE, width: 2.8 });
    p.function((q) => H_ST + K_S * q * q, 0, 300, { stroke: RED, width: 2.8 });
    p.function((q) => H_ST + kThr * q * q, 0, 300, { stroke: RED, width: 1.8, dash: "6,4" });
    p.label(10, pumpHead(10), "pump curve", { dx: 10, dy: -16, anchor: "bottom_left", size: 13, color: BLUE });
    p.label(280, H_ST + K_S * 280 ** 2, "system curve", { dx: -4, dy: -10, anchor: "bottom_right", size: 13, color: RED });
    p.label(192, 56.5, "valve throttled", { dx: -4, dy: 0, anchor: "right_center", size: 12, color: RED });
    // Operating points.
    p.vline(qOp, { stroke: GREY, dash: "3,3", width: 0.8 });
    p.hline(hOp, { stroke: GREY, dash: "3,3", width: 0.8 });
    p.dot(qOp, hOp, { radius: 5, label: "A", dx: 10, dy: -6, anchor: "bottom_left", size: 14 });
    p.label(222, 9, `A: operating point\n$Q$ = ${pyFormatFixed(qOp, 0)} m$^3$/h, $H$ = ${pyFormatFixed(hOp, 1)} m`, { anchor: "left_center", size: 12 });
    p.dot(Q_THR, hThr, { radius: 4, fill: "#FFFFFF", stroke: RED });
    p.label(Q_THR, hThr, "B", { dx: -8, dy: -6, anchor: "bottom_right", size: 14, color: RED });
    p.dot(Q_BEP, eta(Q_BEP) * etaScale, { radius: 4, fill: "#FFFFFF", stroke: GREEN });
    p.label(Q_BEP, eta(Q_BEP) * etaScale, `BEP, $\\eta$ = ${pyFormatFixed(ETA_MAX * 100, 0)}%`, { dy: 14, anchor: "top_center", size: 12, color: GREEN });
    p.label(0, H_ST, "static head", { dx: 8, dy: -8, anchor: "bottom_left", size: 11, color: RED });
    diag
      .text(
        `Pump $H = ${fmtG(H0)} - ${fmtG(A_P * 1e4)}\\times 10^{-4}\\,Q^2$     System $H = ${fmtG(H_ST)} + ${fmtG(K_S * 1e4)}\\times 10^{-4}\\,Q^2$     ` +
          `Throttled $k = ${pyFormatFixed(kThr * 1e4, 1)}\\times 10^{-4}$`,
        { size: 13 },
      )
      .at(110, 570, "top_left");
    diag
      .text(
        `At A $\\eta$ = ${pyFormatFixed(eta(qOp) * 100, 1)}%; hydraulic power $\\rho g Q H$ = ${pyFormatFixed(power * eta(qOp), 1)} kW, ` +
          `shaft power = ${pyFormatFixed(power, 1)} kW.   Throttling to B (${fmtG(Q_THR)} m$^3$/h, ${pyFormatFixed(hThr, 1)} m) burns ` +
          `${pyFormatFixed(hThr - (H_ST + K_S * pyPow(Q_THR, 2)), 1)} m of head across the valve.`,
        { size: 12, font: "serif", italic: true },
      )
      .at(110, 600, "top_left");
    diag.caption("**Figure 8:** Pump characteristic and system curve with the operating point and the effect of throttling", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
