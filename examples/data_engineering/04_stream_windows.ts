/**
 * Tumbling, sliding and session windows over one event stream (DATA ENGINEERING domain).
 * The same ten events are grouped three ways in event time. Tumbling windows
 * are fixed and disjoint (size 10 s); sliding windows have size 10 s and a
 * 5 s slide so each event lands in two windows; session windows close after a
 * 5 s gap with no event. Counts are computed from the event list.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const EVENTS = [1, 3, 4, 8, 9, 15, 16, 17, 24, 25]; // event times in seconds
const SPAN = 30;
const [SIZE, SLIDE, GAP] = [10, 5, 5];
const INK = "#1F2F57";
const FILLS = ["#9DC3E6", "#F6C98B", "#A9D9B1", "#E3B5D9", "#F2E39A"];
const [OX, W] = [190.0, 620.0];

function count(lo: number, hi: number): number {
  return EVENTS.filter((t) => lo <= t && t < hi).length;
}

function sessions(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = EVENTS[0]!;
  let last = EVENTS[0]!;
  for (const t of EVENTS.slice(1)) {
    if (t - last >= GAP) {
      out.push([start, last + GAP]);
      start = t;
    }
    last = t;
  }
  out.push([start, last + GAP]);
  return out;
}

function range(start: number, stop: number, step: number): number[] {
  const r: number[] = [];
  for (let i = start; i < stop; i += step) r.push(i);
  return r;
}

function window(diag: Diagram, p: Plot, lo: number, hi: number, y0: number, y1: number, fill: string, text: string): void {
  const pts = [p.px(lo, y0), p.px(lo, y1), p.px(Math.min(hi, SPAN), y1), p.px(Math.min(hi, SPAN), y0)];
  diag.polygon(pts, { style: new Style({ fill, stroke: INK, strokeWidth: 1.2, fillOpacity: 0.65 }), z: 0 });
  const [cx, cy] = p.px((lo + Math.min(hi, SPAN)) / 2, (y0 + y1) / 2);
  diag.text(text, { size: 11 }).at(cx, cy, "center");
}

function panel(diag: Diagram, title: string, sub: string, bottom: number, height: number, rows: number): Plot {
  const p = new Plot(diag, { x: [0, SPAN], y: [0, rows], origin: [OX, bottom], size: [W, height] });
  p.axes({ xstep: 5, ystep: 1, throughZero: false, arrows: false, size: 10, ylabels: false });
  diag.text(`**${title}**\n${sub}`, { size: 13 }).at(40, bottom - height / 2, "left_center");
  for (const t of EVENTS) p.dot(t, 0, { radius: 3.5 });
  return p;
}

export function diagram(): Diagram {
  return Diagram.run("Stream Windows: Tumbling, Sliding and Session", { theme: "paper" }, (diag) => {
    const ev = new Plot(diag, { x: [0, SPAN], y: [0, 1], origin: [OX, 120], size: [W, 40] });
    ev.axes({ xstep: 5, throughZero: false, arrows: false, size: 10, ylabels: false });
    diag.text("**Events**", { size: 13 }).at(40, 100, "left_center");
    for (const t of EVENTS) ev.dot(t, 0.5, { radius: 4.5 });

    const p1 = panel(diag, "Tumbling", "size 10 s", 240, 60, 1);
    range(0, SPAN, SIZE).forEach((lo, i) => {
      window(diag, p1, lo, lo + SIZE, 0.15, 0.9, FILLS[i]!, `[${lo}, ${lo + SIZE})  n=${count(lo, lo + SIZE)}`);
    });

    const starts = range(0, SPAN, SLIDE).slice(0, 5);
    const p2 = panel(diag, "Sliding", "size 10 s, slide 5 s", 420, 130, 5);
    starts.forEach((lo, i) => {
      window(diag, p2, lo, lo + SIZE, 4 - i + 0.1, 4 - i + 0.9, FILLS[i % 5]!, `[${lo}, ${lo + SIZE})  n=${count(lo, lo + SIZE)}`);
    });

    const p3 = panel(diag, "Session", "gap 5 s", 540, 60, 1);
    sessions().forEach(([lo, hi], i) => {
      window(diag, p3, lo, hi, 0.15, 0.9, FILLS[i]!, `[${lo}, ${hi})  n=${count(lo, hi)}`);
    });
    diag.text("event time (s)", { size: 12 }).at(OX + W / 2, 575, "top_center");
    diag
      .text(
        "Tumbling: every event is in exactly one window. Sliding: an event is in size / slide = 2 windows\n" +
          "(only 1 for events before 5 s: windows starting before 0 are omitted). Session: window length follows the data, and an\n" +
          "event within 5 s of the previous one extends the session.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(40, 620);
  });
}

runIfMain(import.meta.url, diagram);
