/**
 * Projectile motion from a cliff, with the velocity resolved at five instants.
 *
 * A ball is launched from a 8 m cliff at 30 m/s and 50 degrees. The horizontal velocity stays
 * constant; the vertical one falls linearly. At each instant the velocity vector (red) is shown
 * with its horizontal (blue) and vertical (green) components.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { pyCos, pyDegrees, pyRadians, pySin } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyG } from "./_fmt.js";

type Pt = [number, number];

const [V0, THETA, H0, G] = [30.0, pyRadians(50.0), 8.0, 9.81];
const VX = V0 * pyCos(THETA);
const VY0 = V0 * pySin(THETA);
const SCALE = 2.2; // px per m/s
const [INK, BLUE, GREEN, RED] = ["#111111", "#1F2F57", "#2E6B3F", "#9C2F2F"];
const f1 = (x: number): string => pyFormatFixed(x, 1);
const f2 = (x: number): string => pyFormatFixed(x, 2);

function height(t: number): number {
  return H0 + VY0 * t - (G * t * t) / 2;
}

export function diagram(): Diagram {
  const tApex = VY0 / G;
  const tLand = (VY0 + Math.sqrt(VY0 * VY0 + 2 * G * H0)) / G;
  const hMax = height(tApex);
  const rng = VX * tLand;

  return Diagram.run("Projectile motion", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-10, 115], y: [0, 40], origin: [80, 320], size: [775, 248] });
    p.grid({ xstep: 10, ystep: 10 });
    diag.polygon([p.px(-10, 0), p.px(0, 0), p.px(0, H0), p.px(-10, H0)], {
      style: new Style({ fill: "#E6E8EE", stroke: INK, strokeWidth: 1.2 }), z: 0,
    });
    p.axes({ xlabel: "$x$ (m)", ylabel: "$y$ (m)", throughZero: false, xstep: 10, ystep: 10, labels: false });
    for (let tx = -10; tx < 111; tx += 10) {
      const q = p.px(tx, 0);
      diag.text(String(tx).replace("-", "\u2212"), { size: 11 }).at(q[0], q[1] + 6, "top_center");
    }
    for (let ty = 10; ty < 41; ty += 10) {
      const q = p.px(-10, ty);
      diag.text(String(ty), { size: 11 }).at(q[0] - 7, q[1], "right_center");
    }
    p.parametric((t) => VX * t, (t) => height(t), 0, tLand, { width: 2.0, dash: "6,4" });
    p.hline(hMax, { stroke: "#888888", dash: "3,3" });
    p.dot(rng, 0, { label: `$R = ${f1(rng)}$ m`, dx: 8, dy: -4, anchor: "bottom_left" });
    p.label(-9.5, hMax, `$H = ${f1(hMax)}$ m`, { dy: -10, anchor: "bottom_left" });

    const arrow = (a: Pt, b: Pt, color: string, width = 1.8, dash = false): void => {
      const opts: Record<string, unknown> = { routing: "direct", width, color, head: "stealth" };
      if (dash) opts["style"] = "dashed";
      diag.connect(a, b, opts);
    };

    for (const t of [0.0, 1.5, tApex, 3.5, 4.6]) {
      const [x, y] = [VX * t, height(t)];
      const vy = VY0 - G * t;
      const o = p.px(x, y);
      diag.point(o[0], o[1], { dot: true, radius: 3 });
      const tip: Pt = [o[0] + VX * SCALE, o[1] - vy * SCALE];
      if (Math.abs(vy) > 1.0) {
        arrow(o, [o[0] + VX * SCALE, o[1]], BLUE, 1.0);
        arrow(o, [o[0], o[1] - vy * SCALE], GREEN, 1.0);
        diag.polyline([[o[0] + VX * SCALE, o[1]], tip], { style: new Style({ stroke: "#888888", strokeWidth: 0.7, dash: "2,2" }) });
        diag.polyline([[o[0], o[1] - vy * SCALE], tip], { style: new Style({ stroke: "#888888", strokeWidth: 0.7, dash: "2,2" }) });
      }
      arrow(o, tip, RED, 2.2);
    }

    // Labels for the launch and the apex.
    const [o0, oa] = [p.px(0, H0), p.px(VX * tApex, hMax)];
    diag.text("$v_0$", { size: 14, color: RED }).at(o0[0] + VX * SCALE - 6, o0[1] - VY0 * SCALE - 2, "bottom_right");
    diag.text("$v_{0x}$", { size: 12, color: BLUE }).at(o0[0] + (VX * SCALE) / 2, o0[1] + 6, "top_center");
    diag.text("$v_{0y}$", { size: 12, color: GREEN }).at(o0[0] - 6, o0[1] - (VY0 * SCALE) / 2, "right_center");
    diag.text("$v = v_x$", { size: 12, color: RED }).at(oa[0] + (VX * SCALE) / 2, oa[1] - 10, "bottom_center");
    const r = 52.0;
    const a1: Pt = [o0[0] + r * pyCos(THETA), o0[1] - r * pySin(THETA)];
    diag.path(`M ${f2(o0[0] + r)} ${f2(o0[1])} A ${pyRepr(r)} ${pyRepr(r)} 0 0 0 ${f2(a1[0])} ${f2(a1[1])}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.9 }),
    });
    diag.text("$\\theta$", { size: 13 }).at(o0[0] + r + 10, o0[1] - 12, "center");

    const vyEnd = VY0 - G * 4.6;
    const at = p.px(28, 17);
    diag
      .text(
        `$v_0 = ${pyG(V0)}$ m/s, $\\theta = ${pyG(pyDegrees(THETA))}^\\circ$, $h_0 = ${pyG(H0)}$ m\n` +
          `$v_x = v_0\\cos\\theta = ${f1(VX)}$ m/s (constant)\n` +
          `$v_y = v_0\\sin\\theta - g t$: from ${f1(VY0)} m/s to \u2212${f1(Math.abs(vyEnd))} m/s at $t = 4.6$ s\n` +
          `Apex at $t = ${f2(tApex)}$ s; lands at $t = ${f2(tLand)}$ s`,
        { size: 12 },
      )
      .at(at[0], at[1], "top_left");
    diag.caption(
      "**Figure 2:** Projectile motion from a cliff; the horizontal velocity is constant while the vertical one falls linearly",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
