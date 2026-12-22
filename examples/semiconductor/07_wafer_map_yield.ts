/** A 300 mm wafer map with reticle shots and a synthetic sort-bin map (the failure pattern is generated, not measured). */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyFormatFixed, pyInt } from "../../src/py/format.js";
import { pyHypot, pyPow } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const MM = 1.7; // pixels per millimetre
const [CX, CY] = [330.0, 330.0];
const [R_WAFER, R_EDGE] = [150.0, 147.0]; // mm: wafer radius and edge-exclusion radius
const [SHOT_W, SHOT_H] = [26.0, 33.0];
const [DIE_W, DIE_H] = [13.0, 16.5];
const [GOOD, MARGINAL, FAIL, PARTIAL] = ["#7DBE7D", "#F2D45C", "#D9534F", "#E4E4E4"];

/** A tiny seeded generator so the map is identical on every run. */
class Lcg {
  s: bigint;

  constructor(seed: number) {
    this.s = BigInt(seed);
  }

  next(): number {
    // Python ints are exact; the product exceeds 2**53, so use BigInt.
    this.s = (1103515245n * this.s + 12345n) % 2147483648n;
    return Number(this.s) / 2147483648;
  }
}

const f2 = (v: number): string => pyFormatFixed(v, 2);

function rectPath(x0: number, y0: number, x1: number, y1: number): string {
  return `M ${f2(x0)} ${f2(y0)} L ${f2(x1)} ${f2(y0)} L ${f2(x1)} ${f2(y1)} L ${f2(x0)} ${f2(y1)} Z`;
}

/** Die lower-left corners (mm from wafer centre) by bin, plus the incomplete edge dies. */
function sortDies(): [Map<string, Pt[]>, Pt[]] {
  const rng = new Lcg(20240607);
  const bins = new Map<string, Pt[]>([["good", []], ["marginal", []], ["fail", []]]);
  const partial: Pt[] = [];
  const [nx, ny] = [pyInt((2 * R_WAFER) / DIE_W) + 2, pyInt((2 * R_WAFER) / DIE_H) + 2];
  for (let i = Math.floor(-nx / 2); i < Math.floor(nx / 2) + 1; i++) {
    for (let j = Math.floor(-ny / 2); j < Math.floor(ny / 2) + 1; j++) {
      const [x0, y0] = [i * DIE_W, j * DIE_H];
      const corners: Pt[] = [[x0, y0], [x0 + DIE_W, y0], [x0, y0 + DIE_H], [x0 + DIE_W, y0 + DIE_H]];
      const far = Math.max(...corners.map(([x, y]) => pyHypot(x, y)));
      const near = Math.min(...corners.map(([x, y]) => pyHypot(x, y)));
      if (near > R_WAFER) continue;
      if (far > R_WAFER) continue; // not a whole die on the wafer
      if (far > R_EDGE) {
        partial.push([x0, y0]);
        continue;
      }
      const [mx, my] = [x0 + DIE_W / 2, y0 + DIE_H / 2];
      const r = pyHypot(mx, my) / R_WAFER;
      let pFail = 0.03 + 0.3 * pyPow(r, 4);
      if (pyHypot(mx + 62, my - 48) < 34) pFail += 0.7; // particle cluster
      if (Math.abs((mx - 20) * 0.5 + (my + 10) * 0.866 - 20) < 4 && mx > 10) pFail += 0.8; // scratch
      const u = rng.next();
      const kind = u < pFail ? "fail" : u < pFail + 0.07 ? "marginal" : "good";
      bins.get(kind)!.push([x0, y0]);
    }
  }
  return [bins, partial];
}

export function diagram(): Diagram {
  const [bins, partial] = sortDies();
  let total = 0;
  for (const v of bins.values()) total += v.length;
  return Diagram.run("300 mm wafer map: reticle shots and sort yield (synthetic data)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });

    const px = (xMm: number, yMm: number): Pt => [CX + xMm * MM, CY - yMm * MM];

    const dieD = (x0: number, y0: number, w = DIE_W, h = DIE_H): string => {
      const [a, b] = [px(x0, y0 + h), px(x0 + w, y0)];
      return rectPath(a[0], a[1], b[0], b[1]);
    };

    const rw = R_WAFER * MM;
    const notchW = 4.0 * MM;
    diag.path(
      `M ${f2(CX - rw)} ${f2(CY)} a ${f2(rw)} ${f2(rw)} 0 1 0 ${f2(2 * rw)} 0 ` + `a ${f2(rw)} ${f2(rw)} 0 1 0 ${f2(-2 * rw)} 0 Z`,
      { style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.4 }), z: -1 },
    );
    diag.path(`M ${f2(CX - notchW)} ${f2(CY + rw)} L ${f2(CX)} ${f2(CY + rw - notchW)} L ${f2(CX + notchW)} ${f2(CY + rw)} Z`, {
      style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.6 }),
      z: -1,
    });
    diag.path(partial.map(([x, y]) => dieD(x, y)).join(" "), { style: new Style({ fill: PARTIAL, stroke: "#9A9A9A", strokeWidth: 0.5 }), z: -4 });
    const colours: Record<string, string> = { good: GOOD, marginal: MARGINAL, fail: FAIL };
    for (const [name, pts] of bins) {
      if (pts.length) {
        diag.path(pts.map(([x, y]) => dieD(x, y)).join(" "), { style: new Style({ fill: colours[name]!, stroke: "#4A4A4A", strokeWidth: 0.5 }), z: -4 });
      }
    }
    // reticle shot grid, drawn only where a shot touches the wafer
    const shots: string[] = [];
    for (let i = -7; i < 7; i++) {
      for (let j = -6; j < 6; j++) {
        const [x0, y0] = [i * SHOT_W, j * SHOT_H];
        const cs: Pt[] = [[x0, y0], [x0 + SHOT_W, y0], [x0, y0 + SHOT_H], [x0 + SHOT_W, y0 + SHOT_H]];
        if (Math.min(...cs.map(([x, y]) => pyHypot(x, y))) < R_WAFER) {
          shots.push(dieD(x0, y0, SHOT_W, SHOT_H));
        }
      }
    }
    diag.path(shots.join(" "), { style: new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 1.5 }), z: -3 });

    // edge exclusion ring
    const re = R_EDGE * MM;
    diag.path(
      `M ${f2(CX - re)} ${f2(CY)} a ${f2(re)} ${f2(re)} 0 1 0 ${f2(2 * re)} 0 ` + `a ${f2(re)} ${f2(re)} 0 1 0 ${f2(-2 * re)} 0 Z`,
      { style: new Style({ fill: "none", stroke: "#6B4FA0", strokeWidth: 1.0, dash: "5,4" }), z: -2 },
    );
    k.dimension([CX - rw, CY + rw + 6], [CX + rw, CY + rw + 6], "$\\emptyset 300$ mm", { offset: 26, side: 1 });

    // legend and statistics
    const [lx, ly] = [700.0, 90.0];
    diag.text("Sort bins", { size: 15 }).at(lx, ly, "left_center");
    const legend: [string, string, number][] = [
      ["pass (bin 1)", GOOD, bins.get("good")!.length],
      ["marginal (bin 2)", MARGINAL, bins.get("marginal")!.length],
      ["fail", FAIL, bins.get("fail")!.length],
      ["edge-exclusion dies, not sorted", PARTIAL, partial.length],
    ];
    legend.forEach(([label, col, count], n) => {
      const y = ly + 30 + n * 28;
      diag.polygon([[lx, y], [lx + 22, y], [lx + 22, y + 16], [lx, y + 16]], { style: new Style({ fill: col, stroke: "#4A4A4A", strokeWidth: 0.8 }) });
      diag.text(`${label}: ${String(count)}`, { size: 12.5 }).at(lx + 32, y + 8, "left_center");
    });
    const yieldPct = (100.0 * bins.get("good")!.length) / total;
    diag
      .text(
        `Tested dies: ${String(total)}\nPass yield: ${pyFormatFixed(yieldPct, 1)}%\n` +
          "Edge-weighted random failures, one\nparticle cluster (upper left) and\none scratch (right of centre).",
        { size: 12.5 },
      )
      .at(lx, ly + 160, "top_left");
    // one reticle field, enlarged
    const [ix, iy, s] = [lx + 20, ly + 330, 5.0];
    diag.text("One reticle field (shot)", { size: 13 }).at(ix, iy - 18, "left_center");
    for (let a = 0; a < 2; a++) {
      for (let b = 0; b < 2; b++) {
        diag.polygon(
          [
            [ix + a * DIE_W * s, iy + b * DIE_H * s],
            [ix + (a + 1) * DIE_W * s, iy + b * DIE_H * s],
            [ix + (a + 1) * DIE_W * s, iy + (b + 1) * DIE_H * s],
            [ix + a * DIE_W * s, iy + (b + 1) * DIE_H * s],
          ],
          { style: new Style({ fill: "#CFE0F3", stroke: INK, strokeWidth: 1.0 }), z: -3 },
        );
      }
    }
    k.dimension([ix, iy + 2 * DIE_H * s], [ix + 2 * DIE_W * s, iy + 2 * DIE_H * s], "$26$ mm", { offset: 22, side: 1 });
    k.dimension([ix, iy], [ix, iy + 2 * DIE_H * s], "$33$ mm", { offset: 22, side: 1 });
    diag.text("2 x 2 dies of 13 x 16.5 mm", { size: 11.5, color: "#444444" }).at(ix + DIE_W * s, iy + 2 * DIE_H * s + 52, "top_center");
    diag.caption(
      "**Figure 7:** Wafer map with reticle shots and a synthetic sort-bin map. Schematic geometry; " + "the failure pattern is generated, not measured.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
