/** A unity-feedback loop and its underdamped closed-loop step response with overshoot and settling time. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyCos, pyExp, pyPow, pySin, pyAcos } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [WN, ZETA] = [4.0, 0.4];
const [BLUE, GREEN, INK] = ["#1F2F57", "#2E6B3F", "#111111"];

function step(t: number): number {
  const wd = WN * Math.sqrt(1 - pyPow(ZETA, 2));
  return 1 - (pyExp(-ZETA * WN * t) / Math.sqrt(1 - pyPow(ZETA, 2))) * pySin(wd * t + pyAcos(ZETA));
}

function box(diag: Diagram, x: number, y: number, w: number, h: number, text: string | [string, string], fill = "#DCE6F2"): void {
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  diag.polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { style: new Style({ fill, stroke: INK, strokeWidth: 1.6 }), z: 1 });
  if (Array.isArray(text)) {
    // numerator / denominator drawn by hand (math markup has no fractions)
    const [num, den] = text;
    const [cx, cy] = [x + w / 2, y + h / 2];
    diag.text(num, { size: 15, z: 3 }).at(cx, cy - 4, "bottom_center");
    diag.path(`M ${f1(x + 18)} ${f1(cy)} L ${f1(x + w - 18)} ${f1(cy)}`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.2 }), z: 3 });
    diag.text(den, { size: 15, z: 3 }).at(cx, cy + 4, "top_center");
    return;
  }
  diag.text(text, { size: 15, z: 3 }).at(x + w / 2, y + h / 2, "center");
}

function arrow(diag: Diagram, p: Pt, q: Pt, color = INK): void {
  diag.connect(p, q, { routing: "direct", width: 1.8, color, head: "stealth" });
}

export function diagram(): Diagram {
  const wd = WN * Math.sqrt(1 - pyPow(ZETA, 2));
  const mp = pyExp((-Math.PI * ZETA) / Math.sqrt(1 - pyPow(ZETA, 2)));
  const tp = Math.PI / wd;
  const ts = 4 / (ZETA * WN);
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  const f2 = (v: number): string => pyFormatFixed(v, 2);
  return Diagram.run("Feedback loop and step response", { theme: "paper" }, (diag) => {
    // Block diagram: R -> (+) -> G(s) -> Y, unity feedback.
    const cy = 150.0;
    const [sx, sr] = [190.0, 16.0];
    const ring: Pt[] = [];
    for (let i = 0; i < 24; i++) ring.push([sx + sr * pyCos((2 * Math.PI * i) / 24), cy + sr * pySin((2 * Math.PI * i) / 24)]);
    diag.polygon(ring, { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.6 }), z: 1 });
    diag.path(`M ${f1(sx - 8)} ${f1(cy - 8)} L ${f1(sx + 8)} ${f1(cy + 8)} M ${f1(sx - 8)} ${f1(cy + 8)} L ${f1(sx + 8)} ${f1(cy - 8)}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }),
      z: 2,
    });
    diag.text("$+$", { size: 12 }).at(sx - 24, cy - 14, "center");
    diag.text("$-$", { size: 14 }).at(sx - 8, cy + 30, "center");
    const [gx, gw, gh] = [300.0, 190.0, 60.0];
    box(diag, gx, cy - gh / 2, gw, gh, ["$\\omega_n^2$", "$s\\,(s + 2\\zeta\\omega_n)$"]);
    arrow(diag, [90, cy], [sx - sr, cy]);
    diag.text("$R(s)$", { size: 15 }).at(70, cy, "right_center");
    diag.text("$E(s)$", { size: 14 }).at((sx + sr + gx) / 2, cy - 14, "bottom_center");
    arrow(diag, [sx + sr, cy], [gx, cy]);
    arrow(diag, [gx + gw, cy], [gx + gw + 90, cy]);
    diag.text("$Y(s)$", { size: 15 }).at(gx + gw + 98, cy, "left_center");
    // Feedback path.
    const fx = gx + gw + 45;
    const fy = cy + 70;
    diag.polyline([[fx, cy], [fx, fy], [sx, fy]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 }), z: 0 });
    arrow(diag, [sx, fy], [sx, cy + sr]);
    diag.polygon([[fx - 3.5, cy - 3.5], [fx + 3.5, cy - 3.5], [fx + 3.5, cy + 3.5], [fx - 3.5, cy + 3.5]], {
      style: new Style({ fill: INK, stroke: INK, strokeWidth: 1.0 }),
      z: 2,
    });
    diag.text("unity feedback", { size: 12 }).at((sx + fx) / 2, fy + 12, "top_center");

    // Step response.
    const p = new Plot(diag, { x: [0, 4], y: [0, 1.5], origin: [140.0, 560.0], size: [560.0, 280.0] });
    p.grid({ xstep: 0.5, ystep: 0.25 });
    p.axes({ xlabel: "$t$ (s)", ylabel: "$y(t)$", xstep: 0.5, ystep: 0.25, throughZero: false });
    p.area(() => 1.02, 0, 4, { g: () => 0.98, fill: "#E3EDE3", opacity: 0.9 });
    p.hline(1.0, { stroke: "#8A8A8A", dash: "5,4", width: 1.0 });
    p.function(step, 0, 4, { stroke: BLUE, width: 2.6 });
    const ymax = step(tp);
    p.dot(tp, ymax, { radius: 4, label: `$M_p = ${f1(mp * 100)}\\,\\%$ at $t_p = ${f2(tp)}$ s`, dx: 12, dy: -6, anchor: "bottom_left", size: 13 });
    p.vline(tp, { stroke: "#8A8A8A", dash: "3,3", width: 0.8 });
    p.dot(ts, step(ts), { radius: 3.5, fill: "#FFFFFF", stroke: GREEN });
    p.label(ts, 0.98, `$t_s \\approx 4/\\zeta\\omega_n = ${f2(ts)}$ s (2 %)`, { dx: 10, dy: 40, anchor: "top_left", size: 12, color: GREEN });
    p.vline(ts, { stroke: GREEN, dash: "3,3", width: 0.8 });
    p.label(0.02, 1.05, "$y_{ss} = 1$", { dx: 6, dy: -8, anchor: "bottom_left", size: 12 });
    diag
      .text(`$\\omega_n = ${String(WN)}$ rad/s, $\\zeta = ${String(ZETA)}$, $\\omega_d = \\omega_n\\sqrt{1-\\zeta^2} = ${f2(wd)}$ rad/s`, { size: 13 })
      .at(140.0, 640.0, "left_center");
    diag.caption("**Figure 9:** Unity-feedback loop and its underdamped closed-loop step response with overshoot and settling time", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
