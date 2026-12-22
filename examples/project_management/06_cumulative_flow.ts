/**
 * A cumulative flow diagram (CFD) of a four-week delivery, drawn with the plot kit.
 *
 * Four cumulative counts are tracked per working day: items arrived, started,
 * entered review and done. The bands between them are the columns of the board.
 * The vertical gap between the top and bottom of the in-progress stack at a day
 * is the work in progress, the horizontal gap between the "started" and "done"
 * curves is the cycle time. Both are measured from the data, not typed in. A band
 * that keeps widening (here, Review) is the bottleneck.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot, type Pt } from "../../src/plot.js";
import { pyFormatFixed, pyInt, pyRound } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const DAYS = 20;
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

// Cumulative item counts per working day, top curve first.
const ARRIVED = range(DAYS + 1).map((d) => pyRound(8 + 3.2 * d));
const STARTED = range(DAYS + 1).map((d) => pyRound(2 + 2.6 * d));
const REVIEW = range(DAYS + 1).map((d) => Math.max(0, pyRound(2.4 * (d - 2))));
const DONE = range(DAYS + 1).map((d) => Math.max(0, pyRound(2.0 * (d - 3))));
const BANDS: [string, number[], number[] | null, string][] = [
  // (name, upper curve, lower curve, fill)
  ["Backlog", ARRIVED, STARTED, "#D9DEE7"],
  ["In progress", STARTED, REVIEW, "#9CC3E6"],
  ["Review", REVIEW, DONE, "#F2B880"],
  ["Done", DONE, null, "#8FCB9B"],
];
const INK = "#1F2F57";

/** Piecewise-linear interpolation of a per-day series. */
function at(series: number[]): (x: number) => number {
  return (x0: number): number => {
    const x = Math.min(Math.max(x0, 0.0), DAYS);
    const i = Math.min(pyInt(x), DAYS - 1);
    return series[i]! + (series[i + 1]! - series[i]!) * (x - i);
  };
}

/** The (fractional) day on which a rising series first reaches `value`. */
function dayReaching(series: number[], value: number): number {
  for (let i = 0; i < DAYS; i++) {
    if (series[i]! < value && value <= series[i + 1]!) return i + (value - series[i]!) / (series[i + 1]! - series[i]!);
  }
  throw new Error("value not reached");
}

function check(): void {
  for (let d = 0; d <= DAYS; d++) {
    if (!(ARRIVED[d]! >= STARTED[d]! && STARTED[d]! >= REVIEW[d]! && REVIEW[d]! >= DONE[d]! && DONE[d]! >= 0)) throw new Error(String(d));
    if (d) {
      for (const s of [ARRIVED, STARTED, REVIEW, DONE]) {
        if (!(s[d]! >= s[d - 1]!)) throw new Error("assertion failed");
      }
    }
  }
}

export function diagram(): Diagram {
  check();
  return Diagram.run("Cumulative flow diagram", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, DAYS], y: [0, 80], origin: [80, 380], size: [600, 320] });
    for (const [, top, bottom, fill] of BANDS) {
      p.area(at(top), 0, DAYS, { g: bottom ? at(bottom) : null, fill, opacity: 1.0 });
    }
    p.grid({ xstep: 2, ystep: 10 });
    p.axes({ xlabel: "Working day", ylabel: "Cumulative items", xstep: 2, ystep: 10, throughZero: false });
    for (const series of [ARRIVED, STARTED, REVIEW, DONE]) {
      p.polyline(series.map((v, i): Pt => [i, v]), { stroke: INK, width: 1.4 });
    }
    // Band labels at the right edge, centred on each band's last height.
    for (const [name, top, bottom] of BANDS) {
      const [hi, lo] = [top[DAYS]!, bottom ? bottom[DAYS]! : 0];
      p.label(DAYS, (hi + lo) / 2, `**${name}**  ${hi - lo}`, { size: 12, dx: 10 });
    }
    // WIP at day 18: from the done curve to the started curve.
    const d = 18;
    const [lo, hi] = [DONE[d]!, STARTED[d]!];
    const wip = hi - lo;
    p.line([d, lo], [d, hi], { stroke: "#8A1C1C", width: 1.8 });
    for (const yy of [lo, hi]) {
      p.line([d - 0.25, yy], [d + 0.25, yy], { stroke: "#8A1C1C", width: 1.8 });
    }
    p.label(d, (lo + hi) / 2, `WIP = ${wip}`, { size: 12, color: "#8A1C1C", anchor: "right_center", dx: -8 });
    // Cycle time for the item started on day 6: how long until the done curve reaches that count.
    const ds = 6;
    const level = STARTED[ds]!;
    const doneDay = dayReaching(DONE, level);
    const ct = doneDay - ds;
    p.line([ds, level], [doneDay, level], { stroke: "#8A1C1C", width: 1.8, dash: "5,3" });
    for (const xx of [ds, doneDay]) {
      p.line([xx, level - 1.2], [xx, level + 1.2], { stroke: "#8A1C1C", width: 1.8 });
    }
    p.label((ds + doneDay) / 2, level, `cycle time = ${pyFormatFixed(ct, 1)} d`, {
      size: 12,
      color: "#8A1C1C",
      anchor: "bottom_center",
      dy: -6,
    });
    // Little's law over the second half of the period: average WIP / throughput.
    const span = range(DAYS + 1).slice(10);
    const avgWip = span.reduce((s, x) => s + (STARTED[x]! - DONE[x]!), 0) / span.length;
    const throughput = (DONE[DAYS]! - DONE[10]!) / (DAYS - 10);
    diag.text("**Flow metrics, days 10 to 20**", { size: 13 }).at(80, 430, "left_center");
    diag
      .text(
        `Average WIP ${pyFormatFixed(avgWip, 1)} items;  throughput ${pyFormatFixed(throughput, 1)} items per day;  ` +
          `Little's law gives an average cycle time of ${pyFormatFixed(avgWip / throughput, 1)} days`,
        { size: 12 },
      )
      .at(80, 454, "left_center");
    diag
      .text(
        `Review holds ${REVIEW[DAYS]! - DONE[DAYS]!} items and has grown every week: ` + "add reviewers before starting more work",
        { size: 12, color: "#8A1C1C" },
      )
      .at(80, 478, "left_center");
    diag.caption(
      `**Figure 6:** Cumulative flow of ${ARRIVED[DAYS]} items over ${DAYS} working days; ` +
        `${DONE[DAYS]} are done, and the widening Review band marks the bottleneck`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
