/**
 * A 4-layer PCB stackup in cross-section, with three via types and a microstrip impedance.
 *
 * The stack is signal / ground / power / signal (1.6 mm). Layer thicknesses are
 * data, so the total, the copper weights and the microstrip impedance
 * (IPC-2141 formula, trace over the 0.2 mm prepreg) are computed from them. The
 * drawing is not to scale: thin layers are drawn at least 10 px tall so they stay legible.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pySum, pyFormatG } from "../../src/py/format.js";
import { pyLog } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { INK, seg } from "./_symbols.js";

const [MASK_F, CU_F, PRE_F, CORE_F] = ["#6FAE74", "#C98A3C", "#F0E6B8", "#E3D18F"];
const LAYERS: [string, string, number, number, string][] = [
  ["mask_t", "Solder mask", 0.025, 14, MASK_F],
  ["L1", "L1 top: signal", 0.035, 18, CU_F],
  ["pre_t", "Prepreg 1080, $\\varepsilon_r$ = 4.2", 0.2, 44, PRE_F],
  ["L2", "L2: GND plane", 0.0175, 16, CU_F],
  ["core", "Core FR-4, $\\varepsilon_r$ = 4.5", 1.045, 130, CORE_F],
  ["L3", "L3: PWR plane", 0.0175, 16, CU_F],
  ["pre_b", "Prepreg 1080, $\\varepsilon_r$ = 4.2", 0.2, 44, PRE_F],
  ["L4", "L4 bottom: signal", 0.035, 18, CU_F],
  ["mask_b", "Solder mask", 0.025, 14, MASK_F],
];
const COPPER_OZ: Record<string, number> = { L1: 1.0, L2: 0.5, L3: 0.5, L4: 1.0 }; // 1 oz = 35 um
const [X0, X1, Y0] = [110.0, 560.0, 100.0];
const [PAD, HOLE, CLEAR] = [22.0, 10.0, 26.0]; // pad / hole half widths, antipad half width
const [INK_L, GREY] = ["#333333", "#555555"];
const [EPS_PRE, W_TRACE, DRILL] = [4.2, 0.35, 0.3]; // relative permittivity, trace width mm, via drill mm
// (name, x, first layer, last layer, plane layers it touches)
const VIAS: [string, number, string, string, Set<string>][] = [
  ["through via", 200.0, "L1", "L4", new Set(["L1", "L4"])],
  ["blind via to GND", 300.0, "L1", "L2", new Set(["L1", "L2"])],
  ["blind via to PWR", 400.0, "L1", "L3", new Set(["L1", "L3"])],
];
const fx = (x: number, d: number): string => pyFormatFixed(x, d);

function microstripZ0(h: number, w: number, t: number, er: number): number {
  return (87 / Math.sqrt(er + 1.41)) * pyLog((5.98 * h) / (0.8 * w + t));
}

export function diagram(): Diagram {
  const total = pySum(LAYERS.map(([, , t]) => t));
  const ys: Record<string, [number, number]> = {};
  let y = Y0;
  for (const [key, , , h] of LAYERS) {
    ys[key] = [y, y + h];
    y += h;
  }
  const [hPre, tCu] = [0.2, 0.035];
  const z0 = microstripZ0(hPre, W_TRACE, tCu, EPS_PRE);
  const stackOrder = LAYERS.map(([k]) => k);
  return Diagram.run("Four-layer PCB stackup and via types", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 13): void => {
      diag.text(s, { size }).at(x, yy, anchor);
    };

    const rect = (xa: number, ya: number, xb: number, yb: number, fill: string, stroke = INK_L, width = 1.0, z = 0): void => {
      diag.polygon([[xa, ya], [xb, ya], [xb, yb], [xa, yb]], { style: new Style({ fill, stroke, strokeWidth: width }), z });
    };

    const traceX: [number, number] = [450.0, 540.0];
    for (const [key, label, thick, , fill] of LAYERS) {
      const [ya, yb] = ys[key]!;
      if (key === "L1" || key === "L4") {
        // signal layers: a pad at each via that reaches the layer, plus one trace on L1
        const spans: [number, number][] = VIAS.filter(([, , , , ends]) => ends.has(key)).map(([, vx]) => [vx - PAD, vx + PAD]);
        if (key === "L1") spans.push([traceX[0], traceX[1]]);
        for (const [xa, xb] of spans) rect(xa, ya, xb, yb, fill);
      } else if (key === "L2" || key === "L3") {
        // planes: full width, except an antipad where a via passes through without touching
        const gaps: [number, number][] = VIAS.filter(
          ([, , a, b]) => stackOrder.indexOf(a) < stackOrder.indexOf(key) && stackOrder.indexOf(key) < stackOrder.indexOf(b),
        )
          .map(([, vx]): [number, number] => [vx - CLEAR, vx + CLEAR])
          .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        let edge = X0;
        for (const [ga, gb] of [...gaps, [X1, X1] as [number, number]]) {
          if (ga > edge) rect(edge, ya, ga, yb, fill);
          edge = gb;
        }
      } else {
        rect(X0, ya, X1, yb, fill);
      }
      // label with a short leader
      const yc = (ya + yb) / 2;
      diag.path(seg([X1 + 4, yc], [X1 + 24, yc]), { style: new Style({ fill: "none", stroke: GREY, strokeWidth: 0.8 }), obstacle: false });
      const tag = key in COPPER_OZ
        ? `${label}: Cu ${pyFormatG(COPPER_OZ[key]!)} oz, ${pyFormatG(thick * 1e3)} $\\mu$m`
        : `${label}, ${pyFormatG(thick)} mm`;
      text(tag, X1 + 30, yc, "left_center", 12);
    }
    // vias: hole, then the two plated walls
    for (const [name, vx, a, b] of VIAS) {
      const [top, bot] = [ys[a]![0], ys[b]![1]];
      rect(vx - HOLE, top, vx + HOLE, bot, "#FFFFFF", "none", 0.0, 2);
      rect(vx - HOLE, top, vx - HOLE + 3.5, bot, CU_F, "none", 0.0, 3);
      rect(vx + HOLE - 3.5, top, vx + HOLE, bot, CU_F, "none", 0.0, 3);
      text(name, vx, Y0 - 24, "center", 12);
      diag.path(seg([vx, Y0 - 14], [vx, top]), {
        style: new Style({ fill: "none", stroke: GREY, strokeWidth: 0.8, dash: "2,3" }), obstacle: false,
      });
    }
    // microstrip dimensions
    const tx = (traceX[0] + traceX[1]) / 2;
    text(`$w$ = ${pyFormatG(W_TRACE)} mm`, tx, ys["L1"]![0] - 22, "bottom_center", 12);
    const [ya, yb] = [ys["L1"]![1], ys["L2"]![0]];
    const dx = traceX[1] - 14;
    diag.path(
      seg([dx, ya], [dx, yb]) +
        ` M ${pyRepr(dx - 3)} ${pyRepr(ya + 7)} L ${pyRepr(dx)} ${pyRepr(ya)} L ${pyRepr(dx + 3)} ${pyRepr(ya + 7)}` +
        ` M ${pyRepr(dx - 3)} ${pyRepr(yb - 7)} L ${pyRepr(dx)} ${pyRepr(yb)} L ${pyRepr(dx + 3)} ${pyRepr(yb - 7)}`,
      { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }), z: 5, obstacle: false },
    );
    text(`$h$ = ${pyFormatG(hPre)} mm`, traceX[1] - 22, (ya + yb) / 2, "right_center", 12);

    text(
      `**Stackup:** ${Object.keys(COPPER_OZ).length} copper layers, total thickness = ${fx(total, 3)} mm\n` +
        `mask ${fx(2 * 0.025, 3)} + copper ${fx(pySum(Object.keys(COPPER_OZ).map((k) => COPPER_OZ[k]! * 0.035)), 3)} + prepreg ${fx(2 * 0.2, 3)} + core ${fx(1.045, 3)} mm\n` +
        `**Microstrip on L1** over the L2 ground plane (IPC-2141):\n` +
        `$Z_0 = \\dfrac{87}{\\sqrt{\\varepsilon_r + 1.41}} \\ln \\dfrac{5.98\\,h}{0.8\\,w + t}` +
        ` = ${fx(z0, 1)}\\,\\Omega$ with $h$ = ${pyFormatG(hPre)}, $w$ = ${pyFormatG(W_TRACE)}, $t$ = ${pyFormatG(tCu)} mm, $\\varepsilon_r$ = ${pyFormatG(EPS_PRE)}\n` +
        `Through-via aspect ratio = ${fx(total, 1)} mm / ${pyFormatG(DRILL)} mm drill = ${fx(total / DRILL, 1)}:1\n` +
        "A buried L2-L3 via would short GND to PWR, so this stack uses none.",
      X0, ys["mask_b"]![1] + 40, "top_left", 13,
    );
    diag.caption("**Figure 9:** A signal / ground / power / signal 4-layer stackup with through and blind vias (not to scale)", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
