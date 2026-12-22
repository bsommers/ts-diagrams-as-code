/**
 * An idempotent backfill on a daily-partitioned table (DATA ENGINEERING domain).
 * A scheduled run loads one partition per day and fails on day 9, leaving a
 * partial partition and nothing after it. The backfill re-runs days 9-14 with
 * INSERT OVERWRITE on each date partition (delete + insert in one transaction),
 * so the result depends only on the source data. Re-running day 12 again, for
 * late-arriving events, changes nothing but its content: no duplicates.
 * Row counts are illustrative.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DAYS = 14;
const OK = new Style({ fill: "#BFE5C8", stroke: "#2E7D4F", fontSize: 11 });
const FAIL = new Style({ fill: "#F5C2C2", stroke: "#C0392B", fontSize: 11 });
const SKIP = new Style({ fill: "#E5E5E5", stroke: "#9A9A9A", fontSize: 11, dash: "3,3" });
const REDO = new Style({ fill: "#C9E7F5", stroke: "#1E88C7", fontSize: 11 });
const LATE = new Style({ fill: "#FDE9B5", stroke: "#C98A00", fontSize: 11 });
const [PX, CW, PITCH] = [252.0, 42.0, 46.0];
const BEFORE = [118, 121, 117, 125, 130, 98, 95, 122, 41, 0, 0, 0, 0, 0];
const AFTER = [118, 121, 117, 125, 130, 98, 95, 122, 119, 124, 126, 131, 127, 120];

function range(start: number, stop: number): number[] {
  const r: number[] = [];
  for (let i = start; i < stop; i++) r.push(i);
  return r;
}

function row(diag: Diagram, y: number, label: string, styles: Array<[number, Style, string]>): void {
  const nl = label.indexOf("\n");
  const head = nl < 0 ? label : label.slice(0, nl);
  const sub = nl < 0 ? "" : label.slice(nl + 1);
  diag.text(`**${head}**` + (sub ? `\n${sub}` : ""), { size: 12 }).at(40, y + 17, "left_center");
  for (const [day, style, text] of styles) {
    diag.shape(text, { width: CW, height: 34, style, fitLabel: false }).at(PX + (day - 1) * PITCH, y);
  }
}

export function diagram(): Diagram {
  return Diagram.run("Idempotent Backfill Timeline", { theme: "paper" }, (diag) => {
    for (let d = 1; d <= DAYS; d++) {
      diag.text(`Nov ${d}`, { size: 11 }).at(PX + (d - 1) * PITCH + CW / 2, 90, "center");
    }
    row(diag, 105, "1. Scheduled run", [
      ...range(1, 9).map((d): [number, Style, string] => [d, OK, "ok"]),
      [9, FAIL, "fail"],
      ...range(10, 15).map((d): [number, Style, string] => [d, SKIP, ""]),
    ]);
    row(diag, 155, "2. Backfill 9 to 14\nINSERT OVERWRITE", range(9, 15).map((d): [number, Style, string] => [d, REDO, "redo"]));
    row(diag, 205, "3. Re-run day 12\nlate events", [[12, LATE, "redo"]]);

    const p = new Plot(diag, { x: [0.5, DAYS + 0.5], y: [0, 160], origin: [PX - 2, 470], size: [DAYS * PITCH, 180] });
    p.grid({ xstep: 1, ystep: 40 });
    p.axes({ ylabel: "", xstep: 1, ystep: 40, throughZero: false, arrows: false, xlabels: false });
    p.barChart(range(1, DAYS + 1).map((d): [number, number] => [d - 0.2, BEFORE[d - 1]!]), { width: 0.36, fill: "#C9CDD6" });
    p.barChart(range(1, DAYS + 1).map((d): [number, number] => [d + 0.2, AFTER[d - 1]!]), { width: 0.36, fill: "#7FB38E" });
    diag.text("**Rows per partition**", { size: 12 }).at(40, 380, "left_center");
    diag.text("grey: after run 1\ngreen: after backfill", { size: 11 }).at(40, 410, "left_center");
    p.label(9, 41, "partial", { size: 10, dx: -16, dy: -12 });
    diag
      .text(
        "Why re-running is safe: each task writes only its own date partition, replacing it as one unit (an atomic\n" +
          "partition swap or a transaction), and reads a fixed event_date range, never now(). The same input gives the\n" +
          "same partition however many times the task runs. A plain INSERT would double the counts on every retry.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(40, 535);
  });
}

runIfMain(import.meta.url, diagram);
