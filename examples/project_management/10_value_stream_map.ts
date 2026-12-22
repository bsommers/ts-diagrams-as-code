/**
 * A value-stream map of a software change, from request to release.
 *
 * Process boxes carry their data (cycle time, people, first-pass quality), the
 * triangles between them are queues, and the timeline ladder underneath steps up
 * over each wait and down over each process. A queue's length follows from its
 * wait and the takt time (one item per 8 hours), and the lead time, the value-added
 * share and the worst wait and slowest step are computed. Most of the lead time is
 * spent waiting, which is the usual finding and the reason to draw the map.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRound } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { fmtG } from "../calculus_math/_fmt.js";

const TAKT_H = 8.0; // one item arrives every 8 working hours
const pct0 = (x: number): string => `${pyFormatFixed(x * 100, 0)}%`;

// (process, cycle time in hours, people, first-pass quality %, wait before it in hours)
const STEPS: [string, number, number, number, number][] = [
  ["Refine", 4, 2, 90, 40],
  ["Develop", 16, 3, 85, 16],
  ["Review", 3, 2, 80, 24],
  ["Test", 6, 2, 92, 32],
  ["Release", 1, 1, 98, 8],
];
const [GAP, BOX_W] = [84, 120];
const [X0, Y_BOX] = [40, 150];
const [TITLE_H, DATA_H] = [32, 74];
const [INK, ALERT, MUTED] = ["#2F3B52", "#C0392B", "#6B7280"];

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** A straight horizontal or vertical arrow with a filled head. */
function arrow(diag: Diagram, x0: number, y0: number, x1: number, y1: number, colour: string = INK, width = 1.8): void {
  const [dx, dy] = [Number(x1 > x0) - Number(x1 < x0), Number(y1 > y0) - Number(y1 < y0)];
  const [hx, hy] = [x1 - dx * 9, y1 - dy * 9];
  diag.path(`M ${pyFormatFixed(x0, 2)} ${pyFormatFixed(y0, 2)} L ${pyFormatFixed(hx, 2)} ${pyFormatFixed(hy, 2)}`, {
    style: new Style({ fill: "none", stroke: colour, strokeWidth: width }),
    z: 1,
  });
  const [px, py] = [-dy * 5, dx * 5];
  diag.polygon([[x1, y1], [hx + px, hy + py], [hx - px, hy - py]], { style: new Style({ fill: colour, stroke: "none" }), z: 1 });
}

/** Index of the largest `key` (ties go to the lowest index, as Python `max` over `(value, -i)`). */
function argmax(values: number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i]! > values[best]!) best = i;
  return best;
}

export function diagram(): Diagram {
  const waits = STEPS.map((s) => s[4]);
  const cycles = STEPS.map((s) => s[1]);
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  const lead = sum(waits) + sum(cycles);
  const pce = sum(cycles) / lead;
  const worstWait = argmax(waits);
  const slowest = argmax(cycles);
  let rolled = 1.0;
  for (const s of STEPS) rolled *= s[3] / 100;
  return Diagram.run("Value stream map", { theme: "pastel_light" }, (diag) => {
    const gapX = STEPS.map((_, i) => X0 + i * (GAP + BOX_W));
    const boxX = gapX.map((g) => g + GAP);
    const endX = boxX[boxX.length - 1]! + BOX_W;
    // Source and sink.
    diag.polygon(rect(X0, 40, X0 + 120, 84), { style: new Style({ fill: "#E4E8EF", stroke: INK, strokeWidth: 1.4 }), z: 0 });
    diag.text("**Product owner**", { size: 12 }).at(X0 + 60, 62, "center");
    diag.polygon(rect(endX - 100, 40, endX, 84), { style: new Style({ fill: "#E4E8EF", stroke: INK, strokeWidth: 1.4 }), z: 0 });
    diag.text("**Customers**", { size: 12 }).at(endX - 50, 62, "center");
    diag.text(`1 change per ${fmtG(TAKT_H)} h`, { size: 11, color: MUTED }).at(X0 + 128, 62, "left_center");
    arrow(diag, gapX[0]! + GAP / 2, 84, gapX[0]! + GAP / 2, 152);
    arrow(diag, boxX[boxX.length - 1]! + BOX_W / 2, Y_BOX, boxX[boxX.length - 1]! + BOX_W / 2, 84);
    STEPS.forEach(([name, ct, people, fpq, wait], i) => {
      const bx = boxX[i]!;
      const hot = i === slowest;
      diag.polygon(rect(bx, Y_BOX, bx + BOX_W, Y_BOX + TITLE_H), { style: new Style({ fill: hot ? ALERT : INK, stroke: "none" }), z: 0 });
      diag.text(`**${name}**`, { size: 13, color: "#FFFFFF" }).at(bx + BOX_W / 2, Y_BOX + TITLE_H / 2, "center");
      diag.polygon(rect(bx, Y_BOX + TITLE_H, bx + BOX_W, Y_BOX + TITLE_H + DATA_H), {
        style: new Style({ fill: "#FFFFFF", stroke: hot ? ALERT : INK, strokeWidth: 1.4 }),
        z: 0,
      });
      [`C/T ${ct} h`, `${people} people`, `%C&A ${fpq}%`].forEach((line, k) => {
        diag.text(line, { size: 12 }).at(bx + 12, Y_BOX + TITLE_H + 17 + k * 20, "left_center");
      });
      // Queue triangle in the gap before the box, and the push arrow beside it.
      const gx = gapX[i]!;
      const [tx, ty] = [gx + GAP / 2, Y_BOX + 58];
      const hotw = i === worstWait;
      diag.polygon([[tx, ty - 24], [tx + 20, ty + 10], [tx - 20, ty + 10]], {
        style: new Style({ fill: "#F6EDB2", stroke: hotw ? ALERT : INK, strokeWidth: hotw ? 1.8 : 1.2 }),
        z: 1,
      });
      diag.text(`**${pyRound(wait / TAKT_H)}**`, { size: 12, z: 3 }).at(tx, ty + 2, "center");
      diag.text(`wait ${wait} h`, { size: 11, color: hotw ? ALERT : MUTED }).at(tx, ty + 28, "center");
      if (i) {
        arrow(diag, gx - 4, Y_BOX + 16, gx + GAP / 2 - 26, Y_BOX + 16, MUTED, 1.4);
        arrow(diag, gx + GAP / 2 + 26, Y_BOX + 16, bx - 2, Y_BOX + 16, MUTED, 1.4);
      }
    });
    // Timeline ladder.
    const [top, bot] = [Y_BOX + TITLE_H + DATA_H + 56, Y_BOX + TITLE_H + DATA_H + 96];
    const pts: [number, number][] = [];
    for (let i = 0; i < STEPS.length; i++) {
      pts.push([gapX[i]!, top], [boxX[i]!, top], [boxX[i]!, bot], [boxX[i]! + BOX_W, bot], [boxX[i]! + BOX_W, top]);
    }
    const d = "M " + pts.map(([x, y]) => `${pyFormatFixed(x, 2)} ${pyFormatFixed(y, 2)}`).join(" L ");
    diag.path(d, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }), z: 1 });
    STEPS.forEach(([, ct], i) => {
      const hotw = i === worstWait;
      diag.text(`${waits[i]} h`, { size: 12, color: hotw ? ALERT : INK }).at(gapX[i]! + GAP / 2, top - 12, "center");
      diag.text(`${ct} h`, { size: 12, color: i === slowest ? ALERT : INK }).at(boxX[i]! + BOX_W / 2, bot + 14, "center");
    });
    const sy = bot + 52;
    diag.polygon(rect(X0, sy, endX, sy + 54), { style: new Style({ fill: "#F4F5F7", stroke: "#C9CED6", strokeWidth: 1.0 }), z: -1 });
    const stats = [
      `**Lead time** ${lead} h (${pyFormatFixed(lead / TAKT_H, 1)} takt periods)`,
      `**Process time** ${sum(cycles)} h`,
      `**Waiting** ${sum(waits)} h (${pct0(sum(waits) / lead)})`,
      `**Value-added share** ${pct0(pce)}`,
      `**Rolled first-pass yield** ${pct0(rolled)}`,
    ];
    const col = (endX - X0) / 3;
    stats.forEach((line, k) => {
      diag.text(line, { size: 12 }).at(X0 + 14 + (k % 3) * col, sy + 18 + Math.floor(k / 3) * 24, "left_center");
    });
    diag.caption(
      `**Figure 10:** Value-stream map of one change: ${lead} h lead time of which only ${sum(cycles)} h ` +
        `(${pct0(pce)}) is process; the longest wait is before ${STEPS[worstWait]![0]} and the slowest step is ${STEPS[slowest]![0]}`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
