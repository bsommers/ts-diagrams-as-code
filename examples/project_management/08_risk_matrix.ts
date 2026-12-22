/**
 * A 5x5 risk matrix: likelihood against impact, with the project's risks plotted.
 *
 * Each cell is scored `likelihood x impact` and coloured by rating band (low up
 * to 4, medium up to 9, high up to 14, critical from 15). Risks are numbered dots
 * placed in their cell; the register on the right is sorted by score and every
 * score and rating is computed from the two inputs, so moving a risk is a
 * one-number change.
 */
import { Diagram } from "../../src/diagram.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { textWidth } from "../../src/text/metrics.js";
import { runIfMain } from "../_run.js";

const LIKELIHOOD = ["Rare", "Unlikely", "Possible", "Likely", "Almost certain"]; // 1..5
const IMPACT = ["Minor", "Moderate", "Serious", "Major", "Severe"]; // 1..5
const BANDS: [number, string, string, string][] = [
  // (maximum score, name, cell fill, ink)
  [4, "Low", "#CDE8D2", "#2E6B3F"],
  [9, "Medium", "#F6EDB2", "#7A6200"],
  [14, "High", "#F7C99A", "#9A4A00"],
  [25, "Critical", "#EE9C97", "#8A1C1C"],
];

// (title, likelihood, impact)
const RISKS: [string, number, number][] = [
  ["Requirement ambiguity", 5, 4],
  ["Scope creep", 5, 3],
  ["Security audit finding", 3, 5],
  ["Key engineer leaves", 3, 4],
  ["Vendor API deprecation", 4, 3],
  ["Data migration corrupts records", 2, 5],
  ["Cloud cost overrun", 4, 2],
  ["Test environment unstable", 4, 2],
  ["Legal review delay", 2, 3],
  ["Licence cost rise", 2, 2],
  ["Office move disrupts team", 1, 2],
];
const [CELL_W, CELL_H] = [80, 62];
const [GX, GY] = [180, 70]; // top-left of the grid
const TX = GX + 5 * CELL_W + 50; // register column

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

function band(score: number): [number, string, string, string] {
  return BANDS.find((b) => score <= b[0])!;
}

export function diagram(): Diagram {
  return Diagram.run("Risk matrix", { theme: "pastel_light" }, (diag) => {
    // Cells: likelihood 5 on the top row, impact 1 on the left column.
    for (let li = 1; li < 6; li++) {
      for (let im = 1; im < 6; im++) {
        const [, , fill, ink] = band(li * im);
        const [x0, y0] = [GX + (im - 1) * CELL_W, GY + (5 - li) * CELL_H];
        diag.polygon(rect(x0, y0, x0 + CELL_W, y0 + CELL_H), {
          style: new Style({ fill, stroke: "#FFFFFF", strokeWidth: 2.0 }),
          z: -2,
        });
        diag.text(String(li * im), { size: 10, color: ink }).at(x0 + CELL_W - 6, y0 + 10, "right_center");
      }
    }
    LIKELIHOOD.forEach((name, k) => {
      const i = k + 1;
      diag.text(`${name} (${i})`, { size: 12 }).at(GX - 10, GY + (5 - i) * CELL_H + CELL_H / 2, "right_center");
    });
    IMPACT.forEach((name, k) => {
      const i = k + 1;
      diag.text(`${name} (${i})`, { size: 12 }).at(GX + (i - 1) * CELL_W + CELL_W / 2, GY + 5 * CELL_H + 16, "center");
    });
    diag.text("**Likelihood**", { size: 13 }).at(GX - 10, GY - 20, "right_center");
    diag.text("**Impact**", { size: 13 }).at(GX + (5 * CELL_W) / 2, GY + 5 * CELL_H + 40, "center");

    // Risk dots, spread across their cell without overlapping.
    const cellRisks = new Map<string, [number, number, number[]]>();
    RISKS.forEach(([, li, im], k) => {
      const key = `${li},${im}`;
      if (!cellRisks.has(key)) cellRisks.set(key, [li, im, []]);
      cellRisks.get(key)![2].push(k + 1);
    });
    for (const [li, im, ids] of cellRisks.values()) {
      const [cx0, cy0] = [GX + (im - 1) * CELL_W, GY + (5 - li) * CELL_H];
      const step = 26;
      ids.forEach((n, k) => {
        const cx = cx0 + CELL_W / 2 + (k - (ids.length - 1) / 2) * step;
        const cy = cy0 + CELL_H / 2 + 6;
        const ring: [number, number][] = [];
        for (let a = 0; a < 24; a++) ring.push([cx + 11 * pyCos((a * Math.PI) / 12), cy + 11 * pySin((a * Math.PI) / 12)]);
        diag.polygon(ring, { style: new Style({ fill: "#FFFFFF", stroke: "#1F2F57", strokeWidth: 1.6 }), z: 2 });
        diag.text(`**${n}**`, { size: 11, z: 3 }).at(cx, cy, "center");
      });
    }

    // Register sorted by score.
    diag.text("**Risk register**", { size: 14 }).at(TX, GY - 20, "left_center");
    const ranked = RISKS.map((r, k) => [k + 1, r] as const).sort((a, b) => {
      const ka = -a[1][1] * a[1][2];
      const kb = -b[1][1] * b[1][2];
      return ka !== kb ? ka - kb : a[0] - b[0];
    });
    const titleW = Math.max(...RISKS.map((r) => textWidth(r[0], 12)));
    const colScore = TX + 30 + titleW + 16;
    const counts = new Map(BANDS.map((b) => [b[1], 0] as [string, number]));
    ranked.forEach(([n, [title, li, im]], row) => {
      const y = GY + 14 + row * 26;
      const score = li * im;
      const [, name, fill, ink] = band(score);
      counts.set(name, counts.get(name)! + 1);
      const ring: [number, number][] = [];
      for (let a = 0; a < 24; a++) ring.push([TX + 9 + 9 * pyCos((a * Math.PI) / 12), y + 9 * pySin((a * Math.PI) / 12)]);
      diag.polygon(ring, { style: new Style({ fill: "#FFFFFF", stroke: "#1F2F57", strokeWidth: 1.3 }), z: 2 });
      diag.text(String(n), { size: 10, z: 3 }).at(TX + 9, y, "center");
      diag.text(title, { size: 12 }).at(TX + 30, y, "left_center");
      diag.polygon(rect(colScore, y - 10, colScore + 92, y + 10), { style: new Style({ fill, stroke: "none" }), z: 1 });
      diag.text(`${li}x${im} = ${score}  ${name}`, { size: 11, color: ink, z: 3 }).at(colScore + 46, y, "center");
    });
    const summary = [...BANDS].reverse().map((b) => `${counts.get(b[1])} ${b[1].toLowerCase()}`).join(", ");
    diag
      .text("Score bands: low 1-4, medium 5-9, high 10-14, critical 15-25.", { size: 11, color: "#4B5563" })
      .at(TX, GY + 14 + ranked.length * 26 + 6, "left_center");
    diag.caption(
      `**Figure 8:** Risk matrix with ${RISKS.length} risks: ${summary}. ` +
        `Highest score ${Math.max(...RISKS.map(([, li, im]) => li * im))} of 25`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
