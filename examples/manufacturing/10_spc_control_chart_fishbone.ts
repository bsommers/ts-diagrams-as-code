/**
 * An X-bar control chart with two rule violations, and the fishbone used to find the cause.
 *
 * Twenty-seven subgroups of five bores each are plotted as the deviation of the
 * subgroup mean from the 25.000 mm nominal. The control limits are three sigma
 * of the mean, computed from the average range with the Shewhart constant
 * $A_2 = 0.577$ for $n = 5$; dashed lines mark the one- and two-sigma zones.
 * The script tests the data itself: subgroup 18 is beyond the upper limit, and
 * subgroups 20 to 27 are eight in a row above the centre line. Below the chart,
 * an Ishikawa (cause-and-effect) diagram lists the candidate causes of the
 * first signal under the six M's.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

// Subgroup mean minus nominal, in micrometres.
const MEANS = [-2, 3, 1, -4, 2, 0, -3, 5, -1, 2, -6, 1, 3, -2, 0, 4, -3, 13, -2, 2, 4, 3, 5, 2, 6, 4, 3];
const [R_AVG, A2] = [20.0, 0.577]; // average subgroup range (um) and the constant for n = 5
const LIMIT = A2 * R_AVG; // three sigma of the subgroup mean
const RUN = 8; // points in a row on one side of the centre line that signal a shift

const [X0, PITCH] = [150.0, 28.0]; // x of subgroup 1, and px between subgroups
const [TOP, SPAN, PX] = [90.0, 16.0, 8.75]; // top of the plot, +/- um shown, px per um
const CL_Y = TOP + SPAN * PX;
const X_END = X0 + (MEANS.length - 1) * PITCH + 30;
const LIMIT_LINE = new Style({ fill: "none", stroke: "#A33A3A", strokeWidth: 1.2 });
const CENTRE = new Style({ fill: "none", strokeWidth: 1.0 });
const ZONE = new Style({ fill: "none", stroke: "#999999", strokeWidth: 0.7, dash: "4,3" });
const DATA = new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 1.2 });
const BONE = new Style({ fill: "none", strokeWidth: 1.1 });
const HEAD = new Style({ fill: "#F1D3D3", fontSize: 13 });

const CAUSES: [string, string[]][] = [
  ["Machine", ["spindle thermal growth", "boring-bar wear"]],
  ["Method", ["tool offset not updated", "feed rate changed"]],
  ["Material", ["new bar-stock lot", "hardness variation"]],
  ["Measurement", ["air-gauge drift", "master not re-zeroed"]],
  ["Man", ["new operator", "warm-up cycle skipped"]],
  ["Environment", ["coolant temperature", "shop ambient swing"]],
];

const yOf = (um: number): number => CL_Y - um * PX;
const xOf = (j: number): number => X0 + j * PITCH;
const r = pyRepr;

/** Python `range(start, stop, step)` for ints. */
function range(start: number, stop: number, step = 1): number[] {
  const out: number[] = [];
  for (let i = start; i < stop; i += step) out.push(i);
  return out;
}

export function diagram(): Diagram {
  const beyond = MEANS.map((m, j) => [j, m] as const).filter(([, m]) => Math.abs(m) > LIMIT).map(([j]) => j);
  let runEnd = -1;
  for (let j = RUN - 1; j < MEANS.length; j++) {
    if (MEANS.slice(j - RUN + 1, j + 1).every((m) => m > 0)) {
      runEnd = j;
      break;
    }
  }
  const runStart = runEnd - RUN + 1;

  return Diagram.run("SPC X-bar Chart and Ishikawa Root-Cause Diagram", { theme: "paper" }, (diag) => {
    // Limits, centre line and sigma zones.
    const limits: [number, Style, string][] = [[LIMIT, LIMIT_LINE, "UCL"], [-LIMIT, LIMIT_LINE, "LCL"], [0.0, CENTRE, "CL"]];
    for (const [um, style, name] of limits) {
      diag.polyline([[X0 - 20, yOf(um)], [X_END, yOf(um)]], { style });
      diag.text(`${name} = ${pyFormatFixed(25 + um / 1000, 4)} mm`, { size: 11 }).at(X_END + 8, yOf(um), "left_center");
    }
    for (const k of [1, 2]) {
      for (const sign of [1, -1]) {
        const um = (sign * k * LIMIT) / 3;
        diag.polyline([[X0 - 20, yOf(um)], [X_END, yOf(um)]], { style: ZONE });
      }
    }

    // Highlight the run before drawing the data over it.
    const topRun = yOf(Math.max(...MEANS.slice(runStart, runEnd + 1))) - 12;
    diag.polygon([[xOf(runStart) - 10, topRun], [xOf(runEnd) + 10, topRun],
      [xOf(runEnd) + 10, CL_Y], [xOf(runStart) - 10, CL_Y]],
    { style: new Style({ fill: "#F5E6C8", stroke: "none" }), z: -1 });
    diag.text(`rule 2: ${RUN} in a row above CL`, { size: 11, italic: true, color: "#8A5A00" }).at(
      (xOf(runStart) + xOf(runEnd)) / 2, topRun - 4, "bottom_center");

    diag.polyline(MEANS.map((m, j) => [xOf(j), yOf(m)] as [number, number]), { style: DATA });
    MEANS.forEach((m, j) => {
      diag.point(xOf(j), yOf(m), { dot: true, radius: 3.0 });
    });
    for (const j of beyond) {
      diag.path(`M ${r(xOf(j) - 8)} ${r(yOf(MEANS[j]!))} a 8 8 0 1 0 16 0 a 8 8 0 1 0 -16 0`,
        { style: new Style({ fill: "none", stroke: "#A33A3A", strokeWidth: 1.4 }) });
      diag.text(`rule 1: subgroup ${j + 1} beyond UCL`, { size: 11, italic: true, color: "#A33A3A" }).at(
        xOf(j) - 14, yOf(MEANS[j]!), "right_center");
    }

    // Axes.
    const bottom = TOP + 2 * SPAN * PX;
    let ticks = range(-15, 16, 5).map((u) => `M ${r(X0 - 20)} ${r(yOf(u))} h -5`).join(" ");
    ticks += " " + range(0, MEANS.length, 2).map((j) => `M ${r(xOf(j))} ${r(bottom)} v 5`).join(" ");
    diag.path(`M ${r(X0 - 20)} ${r(TOP)} V ${r(bottom)} H ${r(X_END)} ${ticks}`, { style: CENTRE });
    for (const u of range(-15, 16, 5)) {
      diag.text(u ? (u > 0 ? `+${u}` : String(u)) : "0", { size: 11 }).at(X0 - 28, yOf(u), "right_center");
    }
    for (const j of range(0, MEANS.length, 2)) {
      diag.text(String(j + 1), { size: 11 }).at(xOf(j), bottom + 8, "top_center");
    }
    diag.text("subgroup $j$", { size: 12 }).at((X0 + X_END) / 2, bottom + 26, "top_center");
    diag.text("$m_j - 25.000$ mm, in $\\mu$m", { size: 12 }).at(X0 - 20, TOP - 12, "bottom_center");
    diag.text(
      `$\\mathrm{UCL}, \\mathrm{LCL} = \\mu_0 \\pm A_2 R_{\\mathrm{avg}}$, ` +
        `$A_2 = ${r(A2)}$, $R_{\\mathrm{avg}} = ${String(Number(R_AVG.toPrecision(6)))}\\,\\mu\\mathrm{m}$, $n = 5$`,
      { size: 12 },
    ).at(X_END, TOP - 12, "bottom_right");

    // Ishikawa diagram for the rule 1 signal.
    const spineY = bottom + 210;
    const [spineL, spineR] = [X0 + 20, X_END - 10];
    diag.text(`**Cause and effect: subgroup ${beyond[0]! + 1} beyond UCL**`, { size: 13 }).at(
      X0 - 20, bottom + 62, "top_left");
    const head = diag.shape("**Bore diameter**\n**oversize**", { width: 150, height: 56, style: HEAD }).at(spineR, spineY, "left_center");
    diag.connect([spineL, spineY], head.anchor("left", 0.5), { routing: "direct", width: 2.0 });
    const [reach, rise] = [70.0, 110.0];
    CAUSES.forEach(([category, causes], k) => {
      const above = k < 3;
      const bx = spineL + 90 + (k % 3) * 210;
      const endY = above ? spineY - rise : spineY + rise;
      diag.polyline([[bx, endY], [bx + reach, spineY]], { style: BONE });
      diag.text(`**${category}**`, { size: 12 }).at(
        bx, above ? endY - 4 : endY + 4, above ? "bottom_center" : "top_center");
      [0.35, 0.7].slice(0, causes.length).forEach((t, i) => {
        const cause = causes[i]!;
        const cx = bx + reach * t;
        const cy = endY + (spineY - endY) * t;
        diag.polyline([[cx - 12, cy], [cx, cy]], { style: BONE });
        diag.text(cause, { size: 11 }).at(cx - 16, cy, "right_center");
      });
    });

    diag.caption(
      "**Figure 10:** Western Electric rule signals on an X-bar chart, " +
        "and the cause-and-effect diagram for the first one",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
