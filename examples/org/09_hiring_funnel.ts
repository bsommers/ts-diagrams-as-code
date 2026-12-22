/**
 * Example: Hiring funnel (ORGANISATION domain, plot kit).
 *
 * Candidates remaining at each stage of an engineering hiring pipeline, drawn as
 * horizontal bars on a linear axis so the drop-off is read at true scale, with the
 * stage-to-stage conversion alongside.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const STAGES: [string, number][] = [
  ["Applications", 1200],
  ["Recruiter screen", 320],
  ["Hiring manager interview", 140],
  ["Onsite loop", 60],
  ["Offer", 18],
  ["Accepted", 14],
];
const FILLS = ["#8FB3DE", "#8FB3DE", "#8FB3DE", "#8FB3DE", "#A9D3B0", "#E3A9A0"];
const XMAX = 1500;
const ORIGIN: [number, number] = [300.0, 400.0];
const SIZE: [number, number] = [620.0, 300.0];

/** Python `f"{n:,}"` for an int. */
const commas = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function diagram(): Diagram {
  const n = STAGES.length;
  return Diagram.run("Hiring funnel", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, XMAX], y: [0, n], origin: ORIGIN, size: SIZE });
    p.grid({ xstep: 300 });
    p.axes({ xlabel: "Candidates", xstep: 300, throughZero: false, arrows: false, ylabels: false, ystep: 1 });
    diag.text("**Stage-to-stage conversion**", { size: 12 }).at(ORIGIN[0] + SIZE[0] + 40, p.px(0, n)[1] - 18, "left_center");
    STAGES.forEach(([name, count], i) => {
      const yc = n - i - 0.5;
      const half = 0.32;
      const pts = [p.px(0, yc - half), p.px(0, yc + half), p.px(count, yc + half), p.px(count, yc - half)];
      diag.polygon(pts, { style: new Style({ fill: FILLS[i]!, stroke: INK, strokeWidth: 0.9 }), z: 0 });
      const [x, y] = p.px(0, yc);
      diag.text(name, { size: 13 }).at(x - 14, y, "right_center");
      diag.text(`**${commas(count)}**`, { size: 13 }).at(p.px(count, yc)[0] + 8, y, "left_center");
      if (i) {
        const prev = STAGES[i - 1]![1];
        diag
          .text(`${pyFormatFixed((count / prev) * 100, 0)}% of ${STAGES[i - 1]![0].toLowerCase()}`, { size: 12 })
          .at(ORIGIN[0] + SIZE[0] + 40, y, "left_center");
      }
    });
    const total = STAGES[STAGES.length - 1]![1] / STAGES[0]![1];
    diag.caption(
      "**Figure:** Hiring funnel for one quarter of engineering hiring. " +
        `${STAGES[STAGES.length - 1]![1]} of ${commas(STAGES[0]![1])} applicants joined (${pyFormatFixed(total * 100, 1)}% overall); ` +
        "the recruiter screen is the largest cut.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
