/**
 * Overall equipment effectiveness (OEE) for one shift, as a loss waterfall.
 *
 * Each bar is drawn to scale from the shift's numbers. Planned stops are taken
 * off the shift to give planned production time; downtime then gives run time
 * (availability); slow and small stops give net run time (performance); and
 * rejected parts give fully productive time (quality). OEE is the product of
 * the three ratios, which equals fully productive time over planned production
 * time. The bars and the numbers in the formulas are computed from the same
 * inputs, so they always agree.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyMod, pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

// One eight-hour shift.
const [SHIFT, PLANNED_STOPS, DOWNTIME] = [480.0, 60.0, 47.0]; // minutes
const [IDEAL_CYCLE, TOTAL, GOOD] = [1.0, 19271, 18848]; // seconds per part, parts made, good parts

const [X0, Y0, SCALE] = [260.0, 110.0, 1.5]; // left of the bars, top of the first bar, px per minute
const [BAR, PITCH] = [34.0, 58.0];
const VALUE = new Style({ fill: "#9DB8DA", strokeWidth: 0.8 });
const LOSS = new Style({ fill: "#F1D3D3", stroke: "#A33A3A", strokeWidth: 0.8, dash: "3,2" });
const STOP = new Style({ fill: "#E2E2E2", stroke: "#777777", strokeWidth: 0.8, dash: "3,2" });
const AXIS = new Style({ fill: "none", strokeWidth: 0.9 });

/** Python's `format(x, "g")` for a float. */
function g(x: number): string {
  return String(Number(x.toPrecision(6)));
}
const f1 = (x: number): string => pyFormatFixed(x, 1);
const f3 = (x: number): string => pyFormatFixed(x, 3);

export function diagram(): Diagram {
  const planned = SHIFT - PLANNED_STOPS;
  const run = planned - DOWNTIME;
  const net = (IDEAL_CYCLE * TOTAL) / 60.0;
  const productive = (IDEAL_CYCLE * GOOD) / 60.0;
  const [a, p, q] = [run / planned, net / run, GOOD / TOTAL];
  const rows: [string, number, Style | null, string][] = [
    ["Shift length", SHIFT, null, ""],
    ["Planned production time", planned, STOP, `planned stops ${g(PLANNED_STOPS)} min`],
    ["Run time", run, LOSS, `availability loss ${g(DOWNTIME)} min`],
    ["Net run time", net, LOSS, `performance loss ${f1(run - net)} min`],
    ["Fully productive time", productive, LOSS, `quality loss ${f1(net - productive)} min`],
  ];

  return Diagram.run("OEE Loss Waterfall for One Shift", { theme: "paper" }, (diag) => {
    const rect = (x0: number, x1: number, y: number, style: Style): void => {
      diag.polygon([[x0, y], [x1, y], [x1, y + BAR], [x0, y + BAR]], { style });
    };

    let previous = SHIFT;
    rows.forEach(([name, minutes, lossStyle, lossText], k) => {
      const y = Y0 + k * PITCH;
      const end = X0 + minutes * SCALE;
      rect(X0, end, y, VALUE);
      diag.text(pyMod(minutes, 1) ? `${f1(minutes)} min` : `${g(minutes)} min`, { size: 12 }).at(
        end - 8, y + BAR / 2, "right_center");
      if (lossStyle !== null) {
        rect(end, X0 + previous * SCALE, y, lossStyle);
        diag.text(lossText, { size: 12, italic: true, color: "#7A2A2A" }).at(
          X0 + SHIFT * SCALE + 16, y + BAR / 2, "left_center");
      }
      diag.text(`**${name}**`, { size: 13 }).at(X0 - 14, y + BAR / 2, "right_center");
      previous = minutes;
    });

    // Time axis under the bars.
    const axisY = Y0 + rows.length * PITCH - 6;
    const minutesRange: number[] = [];
    for (let m = 0; m < Math.trunc(SHIFT) + 1; m += 60) minutesRange.push(m);
    const ticks = minutesRange.map((m) => `M ${pyRepr(X0 + m * SCALE)} ${pyRepr(axisY)} v 5`).join(" ");
    diag.path(`M ${pyRepr(X0)} ${pyRepr(axisY)} H ${pyRepr(X0 + SHIFT * SCALE)} ${ticks}`, { style: AXIS });
    for (const m of minutesRange) {
      diag.text(String(m), { size: 11, color: "#444444" }).at(X0 + m * SCALE, axisY + 8, "top_center");
    }
    diag.text("minutes", { size: 11, italic: true }).at(X0 + SHIFT * SCALE + 16, axisY + 8, "top_left");

    // The three ratios and their product.
    const eqY = axisY + 50;
    const lines = [
      `$A = t_{\\mathrm{run}} / t_{\\mathrm{plan}} = ${g(run)} / ${g(planned)} = ${f3(a)}$`,
      `$P = (t_{\\mathrm{ideal}} \\cdot n_{\\mathrm{total}}) / t_{\\mathrm{run}}` +
        ` = ${f1(net)} / ${g(run)} = ${f3(p)}$`,
      `$Q = n_{\\mathrm{good}} / n_{\\mathrm{total}} = ${GOOD} / ${TOTAL} = ${f3(q)}$`,
    ];
    lines.forEach((line, k) => {
      diag.text(line, { size: 15 }).at(X0, eqY + k * 32, "top_left");
    });
    const terms = [
      "$t_{\\mathrm{plan}}$  planned production time",
      "$t_{\\mathrm{run}}$  run time",
      "$t_{\\mathrm{ideal}}$  ideal cycle time per part",
      "$n_{\\mathrm{total}}, n_{\\mathrm{good}}$  parts made, good parts",
    ];
    diag.text("**Where**\n" + terms.join("\n"), { size: 12, lineHeight: 1.5 }).at(
      X0 + 460, eqY, "top_left");
    diag.text(
      `$\\mathrm{OEE} = A \\times P \\times Q = ${f3(a)} \\times ${f3(p)} \\times ${f3(q)} = ${f3(a * p * q)}$`,
      { size: 17 },
    ).at(X0, eqY + 3 * 32 + 12, "top_left");
    diag.text(
      `Check: fully productive / planned = ${f1(productive)} / ${g(planned)} = ${f3(productive / planned)}. ` +
        `Ideal cycle time ${g(IDEAL_CYCLE)} s per part.`,
      { size: 12, font: "serif", italic: true },
    ).at(X0, eqY + 4 * 32 + 30, "top_left");

    diag.caption("**Figure 9:** OEE as availability, performance and quality losses over one shift",
      { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
