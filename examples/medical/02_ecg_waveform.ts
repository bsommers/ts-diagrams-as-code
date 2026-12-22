/** ECG waveform and intervals (medical domain): one cardiac cycle on ECG paper. */
import { Diagram } from "../../src/diagram.js";
import { Draft, ecgBeat } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const CYCLE = 0.8; // seconds per beat
const [BX, BY] = [34.0, 22.0]; // pixels per small box: 0.04 s wide, 0.1 mV high
const [OX, BASE] = [140.0, 330.0];
const WIDTH = 20 * BX; // 0.8 s
const AMP = 10 * BY; // 1.0 mV

const tx = (phase: number): number => OX + WIDTH * phase;
const ty = (phase: number): number => BASE - AMP * ecgBeat(phase);

export function diagram(): Diagram {
  return Diagram.run("ECG waveform and intervals", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    const [top, bot] = [BASE - 11 * BY, BASE + 7 * BY];
    // ECG paper.
    const minor: string[] = [];
    const major: string[] = [];
    for (let i = 0; i < 21; i++) {
      (i % 5 === 0 ? major : minor).push(`M ${ff(OX + i * BX, 1)} ${ff(top, 1)} V ${ff(bot, 1)}`);
    }
    for (let j = -7; j < 12; j++) {
      const y = BASE - j * BY;
      (((j % 5) + 5) % 5 === 0 ? major : minor).push(`M ${ff(OX, 1)} ${ff(y, 1)} H ${ff(OX + WIDTH, 1)}`);
    }
    diag.path(minor.join(" "), { style: new Style({ fill: "none", stroke: "#F0D4D4", strokeWidth: 0.6 }), z: -3 });
    diag.path(major.join(" "), { style: new Style({ fill: "none", stroke: "#DDA9A9", strokeWidth: 1.0 }), z: -2 });
    // Axis ticks.
    for (let i = 0; i < 21; i += 5) {
      diag.text(ff(i * 0.04, 1), { size: 11 }).at(OX + i * BX, bot + 12, "center");
    }
    diag.text("Time (s)", { size: 12 }).at(OX + WIDTH / 2, bot + 32, "center");
    for (const [mv, label] of [[-0.5, "-0.5"], [0.0, "0"], [0.5, "0.5"], [1.0, "1"]] as const) {
      diag.text(label, { size: 11 }).at(OX - 8, BASE - mv * AMP, "right_center");
    }
    diag.text("Voltage (mV)", { size: 12 }).at(OX - 50, top - 14, "left_center");
    // Trace.
    k.wave([OX, BASE], WIDTH, AMP, ecgBeat, { beats: 1, samples: 400, stroke: "#111111", line: 2.0 });
    // Wave labels.
    k.leader([tx(0.16), ty(0.16)], [tx(0.10), BASE - 120], "P", { anchor: "bottom_center", dot: true });
    k.leader([tx(0.285), ty(0.285)], [tx(0.215), BASE + 85], "Q", { anchor: "center", dot: true });
    k.leader([tx(0.31), ty(0.31)], [tx(0.40), top + 10], "R", { anchor: "left_center", dot: true });
    k.leader([tx(0.335), ty(0.335)], [tx(0.395), BASE + 85], "S", { anchor: "center", dot: true });
    k.leader([tx(0.55), ty(0.55)], [tx(0.62), BASE - 150], "T", { anchor: "bottom_left", dot: true });
    // Intervals (phases of onset / offset read from the Gaussian components).
    const [pOn, qOn, qrsOff, tOff] = [0.10, 0.26, 0.36, 0.65];
    const rows = [bot + 58, bot + 92, bot + 126];
    diag.text("PR segment", { size: 11 }).at(tx(0.225), BASE - 70, "bottom_center");
    diag.path(`M ${ff(tx(0.225), 1)} ${ff(BASE - 68, 1)} V ${ff(BASE - 2, 1)}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.8 }), z: 2,
    });
    diag.text("ST segment", { size: 11 }).at(tx(0.40), BASE - 14, "bottom_center");
    const spans: [number, number, string][] = [
      [pOn, qOn, `PR interval ${ff((qOn - pOn) * CYCLE, 2)} s`],
      [qOn, qrsOff, `QRS duration ${ff((qrsOff - qOn) * CYCLE, 2)} s`],
      [qOn, tOff, `QT interval ${ff((tOff - qOn) * CYCLE, 2)} s`],
    ];
    const guides: string[] = [];
    for (const ph of [pOn, qOn, qrsOff, tOff]) {
      guides.push(`M ${ff(tx(ph), 1)} ${ff(BASE, 1)} V ${ff(rows[rows.length - 1]!, 1)}`);
    }
    diag.path(guides.join(" "), { style: new Style({ fill: "none", stroke: "#555555", strokeWidth: 0.7, dash: "3,3" }), z: 1 });
    spans.forEach(([a, b, text], i) => {
      const y = rows[i]!;
      const p1: Pt = [tx(a), y];
      const p2: Pt = [tx(b), y];
      k.dimension(p1, p2, text, { offset: 0, side: -1, extGap: 0, extOver: 0 });
    });
    diag.caption(
      "**Figure 2:** One cardiac cycle on ECG paper (0.8 s, 75 beats/min). The P wave is atrial\n" +
        "depolarisation, the QRS complex ventricular depolarisation and the T wave ventricular\n" +
        "repolarisation; intervals are measured from wave onsets",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
