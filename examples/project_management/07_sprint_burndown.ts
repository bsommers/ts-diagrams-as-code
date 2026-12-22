/**
 * A sprint burndown chart: ideal line against actual remaining work, with a forecast.
 *
 * The sprint has 10 working days and 40 story points. Each day's completed points
 * are the only input; remaining work, the ideal line, the gap to ideal and the
 * forecast finish are all computed. A scope increase on day 4 shows as a vertical
 * step up. The dashed forecast extends today's average velocity to zero and lands
 * after the sprint's last day, so the chart says plainly that the sprint will
 * overrun.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const SPRINT_DAYS = 10;
const COMMITTED = 40;
const TODAY = 7;
const DONE_PER_DAY = [3, 4, 2, 5, 3, 4, 5]; // points completed on days 1..TODAY
const SCOPE_ADDED = new Map<number, number>([[4, 6]]); // day -> points added at the end of that day
const IDEAL = "#2E8B57";
const ACTUAL = "#1F4E9E";
const FORECAST = "#B8860B";
const ALERT = "#8A1C1C";

/** Remaining-work points; a scope increase adds a vertical step at its day. */
function remainingSeries(): Pt[] {
  const pts: Pt[] = [[0.0, COMMITTED]];
  let left: number = COMMITTED;
  DONE_PER_DAY.forEach((done, i) => {
    const day = i + 1;
    left -= done;
    pts.push([day, left]);
    if (SCOPE_ADDED.has(day)) {
      left += SCOPE_ADDED.get(day)!;
      pts.push([day, left]);
    }
  });
  return pts;
}

/** The remaining work just before a scope step on `day`. */
function leftAt(pts: Pt[], day: number): number {
  return pts.find(([x]) => x === day)![1];
}

export function diagram(): Diagram {
  const pts = remainingSeries();
  const left = pts[pts.length - 1]![1];
  const scope = COMMITTED + [...SCOPE_ADDED.values()].reduce((a, b) => a + b, 0);
  const velocity = DONE_PER_DAY.reduce((a, b) => a + b, 0) / TODAY;
  const finishDay = TODAY + left / velocity;
  const idealToday = COMMITTED * (1 - TODAY / SPRINT_DAYS);
  const behind = left - idealToday;
  const overrun = finishDay - SPRINT_DAYS;
  const leftover = left - velocity * (SPRINT_DAYS - TODAY);
  return Diagram.run("Sprint burndown chart", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 13], y: [0, 50], origin: [80, 380], size: [640, 320] });
    p.grid({ xstep: 1, ystep: 10 });
    p.axes({ xlabel: "Working day", ylabel: "Remaining points", xstep: 1, ystep: 10, throughZero: false });
    p.vline(SPRINT_DAYS, { stroke: "#6B7280", dash: "4,4" });
    p.label(SPRINT_DAYS, 50, "sprint ends", { size: 11, color: "#4B5563", anchor: "left_center", dx: 6, dy: 10 });
    p.polyline([[0, COMMITTED], [SPRINT_DAYS, 0]], { stroke: IDEAL, width: 2.0, dash: "7,4" });
    p.polyline(pts, { stroke: ACTUAL, width: 2.4 });
    for (const [x, y] of pts) {
      p.dot(x, y, { radius: 3.5, fill: ACTUAL, stroke: ACTUAL });
    }
    p.polyline([[TODAY, left], [finishDay, 0]], { stroke: FORECAST, width: 2.0, dash: "2,4" });
    p.dot(finishDay, 0, { radius: 4.5, fill: "#FFFFFF", stroke: FORECAST });
    p.label(finishDay, 0, `forecast: day ${pyFormatFixed(finishDay, 1)}`, {
      size: 12,
      color: FORECAST,
      anchor: "bottom_left",
      dx: 8,
      dy: -26,
    });
    p.vline(TODAY, { stroke: "#8A5A00", dash: "3,3" });
    p.label(TODAY, 50, "today", { size: 11, color: "#8A5A00", anchor: "right_center", dx: -6, dy: 10 });
    // Gap to ideal today.
    p.line([TODAY + 0.25, idealToday], [TODAY + 0.25, left], { stroke: ALERT, width: 1.8 });
    p.label(TODAY + 0.25, left + 5, `${pyFormatFixed(behind, 0)} pts behind`, { size: 12, color: ALERT, dx: 8 });
    // Scope step.
    const [day, add] = [...SCOPE_ADDED.entries()][0]!;
    p.label(day, leftAt(pts, day) + add, `+${add} scope`, { size: 12, color: ALERT, dy: -8, anchor: "bottom_center" });
    p.legend(
      [
        ["Ideal burndown", IDEAL, "7,4"],
        ["Actual remaining", ACTUAL, ""],
        ["Forecast at average velocity", FORECAST, "2,4"],
      ],
      [500, 100],
    );
    diag.text(`**Sprint status, day ${TODAY} of ${SPRINT_DAYS}**`, { size: 13 }).at(80, 432, "left_center");
    diag
      .text(
        `Committed ${COMMITTED} pts, scope now ${scope} pts, done ${pyFormatFixed(scope - left, 0)} pts, remaining ${pyFormatFixed(left, 0)} pts. ` +
          `Average velocity ${pyFormatFixed(velocity, 2)} pts per day.`,
        { size: 12 },
      )
      .at(80, 456, "left_center");
    diag
      .text(
        `At that pace ${pyFormatFixed(leftover, 0)} pts spill past day ${SPRINT_DAYS}; the work finishes on day ` +
          `${pyFormatFixed(finishDay, 1)}, ${pyFormatFixed(overrun, 1)} days late.`,
        { size: 12, color: ALERT },
      )
      .at(80, 480, "left_center");
    diag.caption(
      `**Figure 7:** Sprint burndown on day ${TODAY}: ${pyFormatFixed(behind, 0)} points behind the ideal line ` +
        `after a ${add}-point scope increase`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
