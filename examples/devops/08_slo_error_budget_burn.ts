/**
 * A 99.9% availability SLO over 30 days: error budget remaining and daily burn rate.
 *
 * The budget is computed in the script: 0.1% of 30 days is 43.2 minutes of
 * allowed unavailability. Five incidents and a small constant background error
 * rate consume it. The left chart is the budget left as the window advances,
 * against the straight line a budget spent evenly would follow. The right chart
 * is the burn rate per day (budget consumed relative to the even pace); the
 * usual multi-window alert thresholds are 1x (spent evenly, ticket) and 6x (page).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [DAYS, SLO] = [30, 0.999];
const BUDGET = DAYS * 24 * 60 * (1 - SLO); // minutes of allowed downtime: 43.2
const BACKGROUND = 0.2; // minutes of errors per day
const INCIDENTS: [number, number][] = [[3.2, 5.0], [8.6, 14.0], [14.1, 3.0], [18.4, 6.0], [24.7, 4.0]]; // (day, minutes)
const [GOOD, WARN, BAD] = ["#8FB3DE", "#E8C26A", "#D9776A"];
const EVEN = BUDGET / DAYS; // minutes per day if spent evenly

/** (day, minutes remaining): a slow slope with a vertical drop at every incident. */
function budgetPath(): [number, number][] {
  const pts: [number, number][] = [[0.0, BUDGET]];
  let left = BUDGET;
  let t = 0.0;
  for (const [day, minutes] of [...INCIDENTS, [DAYS, 0.0] as [number, number]]) {
    left -= BACKGROUND * (day - t);
    pts.push([day, left]);
    left -= minutes;
    pts.push([day, left]);
    t = day;
  }
  return pts;
}

function dailyBurn(): [number, number][] {
  const spent: number[] = new Array<number>(DAYS).fill(BACKGROUND);
  for (const [day, minutes] of INCIDENTS) spent[Math.trunc(day)]! += minutes;
  return spent.map((s, d): [number, number] => [d + 0.5, s / EVEN]);
}

export function diagram(): Diagram {
  const path = budgetPath();
  const remaining = path[path.length - 1]![1];
  const burn = dailyBurn();
  return Diagram.run("SLO error budget and burn rate", { theme: "paper" }, (diag) => {
    // Left: budget remaining.
    const a = new Plot(diag, { x: [0, DAYS], y: [0, 45], origin: [90, 400], size: [520, 280] });
    a.grid({ xstep: 5, ystep: 10 });
    a.axes({ xlabel: "Day", ylabel: "Budget left (min)", xstep: 5, ystep: 10, throughZero: false, arrows: false });
    a.line([0, BUDGET], [DAYS, 0], { stroke: "#8A5A00", width: 1.2, dash: "6,4" });
    a.polyline(path, { stroke: "#2F6DB5", width: 2.4 });
    a.hline(0, { stroke: "#B03A2E", dash: "", width: 1.2 });
    INCIDENTS.forEach(([day, minutes], i) => {
      const k = i + 1;
      const top = path.find(([x]) => x === day)![1];
      a.dot(day, top - minutes, { radius: 3.5, fill: "#B03A2E", stroke: "#B03A2E" });
      // `{minutes:g}`: the minutes are whole or short decimals, which String prints the same way.
      a.label(day, top - minutes, `INC-${k}: ${String(minutes)} min`, { size: 11, anchor: "top_center", dy: 9 });
    });
    a.label(0.5, 0, "budget exhausted at 0", { size: 11, anchor: "bottom_left", dy: -4 });
    a.legend([["budget left", "#2F6DB5", ""], ["even pace", "#8A5A00", "6,4"]], a.px(21, 43));
    diag.text("**Budget remaining**", { size: 14 }).at(90, 80, "bottom_left");

    // Right: burn rate per day.
    const b = new Plot(diag, { x: [0, DAYS], y: [0, 12], origin: [730, 400], size: [520, 280] });
    b.grid({ xstep: 5, ystep: 2 });
    b.axes({ xlabel: "Day", ylabel: "Burn rate (x)", xstep: 5, ystep: 2, throughZero: false, arrows: false });
    for (const [x, v] of burn) {
      b.barChart([[x, v]], { width: 0.7, fill: v >= 6 ? BAD : v >= 1 ? WARN : GOOD, stroke: INK });
    }
    b.hline(1, { stroke: "#8A5A00" });
    b.hline(6, { stroke: "#B03A2E" });
    b.label(DAYS, 1, "1x: ticket", { size: 11, anchor: "bottom_right", dx: -4, dy: -3 });
    b.label(DAYS, 6, "6x: page", { size: 11, anchor: "bottom_right", dx: -4, dy: -3 });
    let worst = burn[0]!;
    for (const p of burn) if (p[1] > worst[1]) worst = p;
    b.label(worst[0], worst[1], `${pyFormatFixed(worst[1], 1)}x`, { size: 11, anchor: "bottom_center", dy: -4 });
    b.legend([["under pace", GOOD, "fill"], ["above even pace", WARN, "fill"], ["page", BAD, "fill"]], b.px(21, 11.8));
    diag.text("**Burn rate per day**", { size: 14 }).at(730, 80, "bottom_left");

    diag.caption(
      `**Figure:** ${pyFormatFixed(SLO * 100, 1)}% availability over ${DAYS} days allows ${pyFormatFixed(BUDGET, 1)} minutes of downtime. ` +
        `Five incidents leave ${pyFormatFixed(remaining, 1)} minutes (${pyFormatFixed((remaining / BUDGET) * 100, 0)}%) of the budget.`,
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
