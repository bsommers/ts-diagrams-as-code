/** A spur gear pair with pitch circles, centre distance and a 2:1 speed reduction. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyCos, pyHypot, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [MOD, N1, N2, K] = [4.0, 20, 40, 2.0];
const [INK, BLUE, RED] = ["#1F2F57", "#1F2F57", "#9C2F2F"];

/** Closed polygon of a trapezoidal-tooth gear; a tooth is centred at angle `phase`. */
function gearOutline(cx: number, cy: number, n: number, mod: number, phase: number): Pt[] {
  const rp = ((mod * n) / 2) * K;
  const [ra, rf] = [rp + mod * K, rp - 1.25 * mod * K];
  const step = (2 * Math.PI) / n;
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = phase + i * step;
    for (const [frac, rad] of [[-0.5, rf], [-0.26, rf], [-0.14, ra], [0.14, ra], [0.26, rf], [0.5, rf]] as const) {
      const a = t + frac * step;
      pts.push([cx + rad * pyCos(a), cy - rad * pySin(a)]);
    }
  }
  return pts;
}

function circle(cx: number, cy: number, r: number, n = 72): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) out.push([cx + r * pyCos((2 * Math.PI * i) / n), cy - r * pySin((2 * Math.PI * i) / n)]);
  return out;
}

export function diagram(): Diagram {
  const c = (MOD * N1) / 2 + (MOD * N2) / 2; // centre distance, mm
  const [r1, r2] = [((MOD * N1) / 2) * K, ((MOD * N2) / 2) * K];
  const c1: Pt = [190.0, 360.0];
  const c2: Pt = [c1[0] + c * K, c1[1]];
  const ratio = N2 / N1;
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  const g = String; // `:g` of these whole-number values
  return Diagram.run("Spur gear pair", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 13 });
    // Gear 1 has a tooth at angle 0 (toward gear 2); gear 2 has a gap at angle pi.
    const g1 = gearOutline(c1[0], c1[1], N1, MOD, 0.0);
    const g2 = gearOutline(c2[0], c2[1], N2, MOD, Math.PI + Math.PI / N2);
    diag.polygon(g1, { style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.6 }), z: 0 });
    diag.polygon(g2, { style: new Style({ fill: "#F0E4D6", stroke: INK, strokeWidth: 1.6 }), z: 0 });
    for (const [cc, dia] of [[c1, 24.0], [c2, 32.0]] as const) {
      diag.polygon(circle(cc[0], cc[1], dia, 36), { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.4 }), z: 2 });
    }
    // Pitch circles (dashed), tangent at the pitch point.
    for (const [cc, r] of [[c1, r1], [c2, r2]] as const) {
      diag.polygon(circle(cc[0], cc[1], r, 120), { style: new Style({ fill: "none", stroke: RED, strokeWidth: 1.1, dash: "6,3" }), z: 3 });
    }
    for (const [cc, r] of [[c1, r1], [c2, r2]] as const) {
      k.centerline([cc[0] - r - 40, cc[1]], [cc[0] + r + 40, cc[1]]);
      k.centerline([cc[0], cc[1] - r - 40], [cc[0], cc[1] + r + 40]);
    }
    const pp: Pt = [c1[0] + r1, c1[1]];
    diag.polygon(circle(pp[0], pp[1], 3.5, 12), { style: new Style({ fill: RED, stroke: RED, strokeWidth: 1.0 }), z: 4 });
    k.leader(pp, [pp[0], c1[1] - r1 - 52], "pitch point", { anchor: "bottom_center", dot: false });

    // Rotation arrows: an arc outside each gear with an arrowhead.
    const spin = (cc: Pt, r: number, ccw: boolean): void => {
      const [a0, a1] = ccw ? [pyRadians(60), pyRadians(125)] : [pyRadians(120), pyRadians(55)];
      const pts: Pt[] = [];
      for (let i = 0; i < 21; i++) pts.push([cc[0] + r * pyCos(a0 + ((a1 - a0) * i) / 20), cc[1] - r * pySin(a0 + ((a1 - a0) * i) / 20)]);
      diag.polyline(pts, { style: new Style({ fill: "none", stroke: BLUE, strokeWidth: 2.0 }), z: 3 });
      const [tx, ty] = pts[pts.length - 1]!;
      let [ux, uy] = [tx - pts[pts.length - 4]![0], ty - pts[pts.length - 4]![1]];
      const n = pyHypot(ux, uy);
      [ux, uy] = [ux / n, uy / n];
      const head: Pt[] = [[tx + ux * 9, ty + uy * 9], [tx - uy * 5, ty + ux * 5], [tx + uy * 5, ty - ux * 5]];
      diag.polygon(head, { style: new Style({ fill: BLUE, stroke: BLUE, strokeWidth: 1.0 }), z: 3 });
    };
    spin(c1, r1 + 26, true);
    spin(c2, r2 + 26, false);
    diag.text("$\\omega_1$", { size: 15, color: BLUE }).at(c1[0] + 4, c1[1] - r1 - 44, "bottom_center");
    diag.text("$\\omega_2$", { size: 15, color: BLUE }).at(c2[0] + 4, c2[1] - r2 - 44, "bottom_center");
    diag.text(`**Pinion**, $N_1 = ${String(N1)}$, $d_1 = mN_1 = ${g(MOD * N1)}$ mm`, { size: 13 }).at(c1[0], c1[1] + r1 + 56, "top_center");
    diag.text(`**Gear**, $N_2 = ${String(N2)}$, $d_2 = mN_2 = ${g(MOD * N2)}$ mm`, { size: 13 }).at(c2[0] + 18, c2[1] + r2 + 60, "top_left");
    // Centre distance, with its extension lines drawn through both centres.
    const yd = c1[1] + r2 + 100;
    for (const cc of [c1, c2]) {
      diag.path(`M ${f1(cc[0])} ${f1(cc[1] + r2 + 46)} L ${f1(cc[0])} ${f1(yd + 4)}`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.7 }) });
    }
    k.dimension([c1[0], yd], [c2[0], yd], `$C = (d_1 + d_2)/2 = ${g(c)}$ mm`, { offset: 0 });
    diag
      .text(`Speed ratio $\\omega_1/\\omega_2 = N_2/N_1 = ${g(ratio)}$:1\n` + `Module $m = ${g(MOD)}$ mm; addendum $m$, dedendum $1.25\\,m$`, { size: 14 })
      .at(c2[0] + r2 + 30, c1[1] - 150, "top_left");
    diag.caption("**Figure 7:** Spur gear pair with pitch circles, centre distance and a 2:1 speed reduction", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
