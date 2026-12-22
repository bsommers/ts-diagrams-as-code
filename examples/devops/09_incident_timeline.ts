/**
 * An incident timeline on a time axis: detect, respond, mitigate, resolve.
 *
 * The axis is built by hand: minute offsets from 14:00 UTC become x positions, the
 * coloured bar is the sequence of response phases, and each event hangs off the bar
 * on a leader line, alternating above and below on two levels so the labels do not
 * collide. The four summary metrics are computed from the event times in the script.
 */
import { Diagram } from "../../src/diagram.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [X0, PX_PER_MIN] = [110.0, 13.2];
const [BAR_Y, BAR_H] = [360.0, 40.0];
const [CARD_W, CARD_H] = [158.0, 52.0];
const INK = "#1F2F57";

const START = 14 * 60; // 14:00, minutes since midnight

function hhmm(text: string): number {
  const [h, m] = text.split(":") as [string, string];
  return Number.parseInt(h, 10) * 60 + Number.parseInt(m, 10) - START;
}

// (time, title, kind)
const EVENTS: [string, string, string][] = [
  ["14:02", "Deploy v2.31 reaches 100%", "cause"],
  ["14:07", "5xx rate passes 5%: customer impact begins", "impact"],
  ["14:12", "Burn-rate alert pages on-call", "detect"],
  ["14:15", "On-call acknowledges", "detect"],
  ["14:20", "SEV2 declared, comms lead joins", "respond"],
  ["14:31", "Cause found: bad config in v2.31", "respond"],
  ["14:38", "Rollback to v2.30 started", "respond"],
  ["14:46", "Error rate back under 0.1%", "resolve"],
  ["15:10", "Incident resolved after watch window", "resolve"],
  ["15:25", "Blameless review scheduled", "resolve"],
];
const FILL: Record<string, string> = { cause: "#F2C7C0", impact: "#F2C7C0", detect: "#F6E2A8", respond: "#BCD3EE", resolve: "#BFE3C0" };
const PHASES: [string, string, string, string][] = [
  ["14:00", "14:07", "Healthy", "#E4E6EC"],
  ["14:07", "14:12", "Silent", "#E3A9A0"],
  ["14:12", "14:31", "Triage and diagnose", "#EBCB6A"],
  ["14:31", "14:46", "Mitigate", "#8FB3DE"],
  ["14:46", "15:10", "Watch window", "#9FD3A2"],
  ["15:10", "15:30", "Follow-up", "#E4E6EC"],
];

function xOf(t: string): number {
  return X0 + hhmm(t) * PX_PER_MIN;
}

export function diagram(): Diagram {
  return Diagram.run("Incident timeline: checkout 5xx after a bad deploy", { theme: "paper" }, (diag) => {
    // Phase bar.
    for (const [start, end, name, fill] of PHASES) {
      const w = (hhmm(end) - hhmm(start)) * PX_PER_MIN - 1.0;
      diag
        .shape(w < 80 ? name : `${name}\n${start}-${end}`, {
          width: w, height: BAR_H, fitLabel: false,
          style: new Style({ fill, stroke: INK, radius: 0, shadow: false, fontSize: 10 }),
        })
        .at(xOf(start), BAR_Y);
    }
    diag.text("**14:00**", { size: 11 }).at(X0, BAR_Y + BAR_H + 8, "top_center");
    diag.text("**15:30**", { size: 11 }).at(X0 + 90 * PX_PER_MIN, BAR_Y + BAR_H + 8, "top_center");

    const above = EVENTS.filter((_, i) => i % 2 === 0);
    const below = EVENTS.filter((_, i) => i % 2 === 1);
    for (const [side, group] of [[-1, above], [1, below]] as const) {
      group.forEach(([t, title, kind], k) => {
        const level = k % 2;
        const x = xOf(t);
        let top: number;
        let edgeA: [number, number];
        let edgeB: [number, number];
        if (side < 0) {
          top = BAR_Y - 40 - CARD_H - level * (CARD_H + 22);
          [edgeA, edgeB] = [[x, top + CARD_H], [x, BAR_Y - 11]];
        } else {
          top = BAR_Y + BAR_H + 40 + level * (CARD_H + 22);
          [edgeA, edgeB] = [[x, BAR_Y + BAR_H + 11], [x, top]];
        }
        diag.connect(edgeA, edgeB, { routing: "direct", arrowHead: false, width: 1.1, color: "#5A6478" });
        diag
          .shape(`**${t}** ${title}`, {
            width: CARD_W, height: CARD_H, fitLabel: false,
            style: new Style({ fill: FILL[kind], stroke: INK, radius: 6, shadow: false, fontSize: 11 }),
          })
          .at(Math.min(Math.max(x - CARD_W / 2, 30.0), X0 + 90 * PX_PER_MIN - CARD_W + 40), top);
        const dotY = side < 0 ? BAR_Y - 6 : BAR_Y + BAR_H + 6;
        diag
          .shape("", {
            width: 10, height: 10, fitLabel: false,
            style: new Style({ fill: INK, stroke: "#FFFFFF", strokeWidth: 1.5, radius: 5, shadow: false }),
          })
          .at(x, dotY, "center");
      });
    }

    // Metrics derived from the event times.
    const [impact, alert, ack] = [hhmm("14:07"), hhmm("14:12"), hhmm("14:15")];
    const [mitigated, resolved] = [hhmm("14:46"), hhmm("15:10")];
    const rows: [string, string, string][] = [
      ["Time to detect", `${alert - impact} min`, "impact to alert"],
      ["Time to acknowledge", `${ack - alert} min`, "alert to on-call"],
      ["Time to mitigate", `${mitigated - impact} min`, "impact to rollback done"],
      ["Time to resolve", `${resolved - impact} min`, "impact to closed"],
    ];
    const ty = BAR_Y + BAR_H + 40 + 2 * (CARD_H + 22) + 30;
    const cols = [190.0, 90.0, 190.0];
    diag.text("**Response metrics**", { size: 13 }).at(X0, ty - 10, "bottom_left");
    rows.forEach((row, r) => {
      row.forEach((text, c) => {
        diag
          .shape(c === 1 ? `**${text}**` : text, {
            width: cols[c]!, height: 26, fitLabel: false,
            style: new Style({ fill: r % 2 ? "#FFFFFF" : "#EEF1F7", stroke: "#C9CFDB", radius: 0, shadow: false, fontSize: 12 }),
          })
          .at(X0 + pySum(cols.slice(0, c)), ty + r * 26);
      });
    });
    diag.caption("**Figure:** One incident from deploy to review; times are UTC, phases are coloured on the axis", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
