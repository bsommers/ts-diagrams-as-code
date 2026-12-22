/**
 * Timing diagram of a valid/ready handshake carrying three bytes.
 *
 * A clock and four signals share one time grid. Dashed guides mark the rising
 * clock edges; the data bus is drawn as hexagonal cells holding its value; and
 * two dimension arrows mark the setup and hold time of one byte about the edge
 * that samples it.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [X0, PERIOD, EDGES] = [160.0, 80.0, 6];
const X1 = X0 + PERIOD * EDGES + 20;
const [TOP, PITCH, AMP] = [80.0, 48.0, 22.0]; // first row, row spacing, waveform height
const SLOPE = 4.0; // width of a transition
const DELAY = 28.0; // clock edge to output change
const WAVE = new Style({ strokeWidth: 1.5 });
const HAIR = new Style({ strokeWidth: 0.7, stroke: "#666666" });
const GUIDE = new Style({ strokeWidth: 0.7, stroke: "#666666", dash: "3,3" });
const CELL = new Style({ fill: "#E4E4E8", strokeWidth: 1.5, fontSize: 11 });
const SMALL = 11.0;

/** x of rising clock edge number k (from 0). */
function edge(k: number): number {
  return X0 + PERIOD * (k + 0.5);
}

/** Points of a two-level waveform that toggles at each x in `changes`. */
function wave(row: number, changes: number[], level = 0): [number, number][] {
  const y = (lv: number): number => TOP + row * PITCH + (lv ? 0.0 : AMP);

  const points: [number, number][] = [[X0, y(level)]];
  for (const x of changes) {
    points.push([x - SLOPE / 2, y(level)], [x + SLOPE / 2, y(1 - level)]);
    level = 1 - level;
  }
  return [...points, [X1, y(level)]];
}

export function diagram(): Diagram {
  return Diagram.run("Valid/ready handshake timing", { theme: "paper" }, (diag) => {
    const names = ["clk", "valid", "ready", "valid $\\land$ ready", "data[7:0]"];
    names.forEach((name, row) => {
      diag.text(name, { size: 13 }).at(X0 - 16, TOP + row * PITCH + AMP / 2, "right_center");
    });

    // Guides first, so the waveforms are painted over them.
    const bottom = TOP + 4 * PITCH + AMP + 40;
    for (let k = 0; k < EDGES; k++) {
      diag.polyline([[edge(k), TOP - 12], [edge(k), bottom]], { style: GUIDE, obstacle: false });
      diag.text(String(k + 1), { size: SMALL, color: "#555555" }).at(edge(k), TOP - 16, "bottom_center");
    }

    const clock: number[] = [];
    for (let k = 0; k < EDGES; k++) clock.push(edge(k), edge(k) + PERIOD / 2);
    const after: number[] = [];
    for (let k = 0; k < EDGES; k++) after.push(edge(k) + DELAY);
    diag.polyline(wave(0, clock), { style: WAVE });
    diag.polyline(wave(1, [after[0]!, after[4]!]), { style: WAVE });
    diag.polyline(wave(2, [after[1]!, after[4]!]), { style: WAVE });
    diag.polyline(wave(3, [after[1]!, after[4]!]), { style: WAVE });

    // The bus: idle on the centre line, then one hexagonal cell per byte.
    const y0 = TOP + 4 * PITCH;
    const [mid, y1, h] = [y0 + AMP / 2, y0 + AMP, SLOPE];
    diag.polyline([[X0, mid], [after[0]!, mid]], { style: WAVE });
    const bytes: [string, number, number][] = [["0xA5", after[0]!, after[2]!], ["0x3C", after[2]!, after[3]!], ["0x7E", after[3]!, after[4]!]];
    for (const [value, a, b] of bytes) {
      diag.polygon([[a, mid], [a + h, y0], [b - h, y0], [b, mid], [b - h, y1], [a + h, y1]], value, { style: CELL });
    }
    diag.polyline([[after[4]!, mid], [X1, mid]], { style: WAVE });

    // Setup and hold of the second byte about edge 4, which samples it.
    const dim = y1 + 22;
    for (const x of [after[2]!, after[3]!]) {
      diag.polyline([[x, y1 + 2], [x, dim + 6]], { style: HAIR, obstacle: false });
    }
    const arrow = { routing: "direct", twoWay: true, width: 0.75, arrowSize: 0.6 };
    diag.connect([after[2]!, dim], [edge(3), dim], { ...arrow });
    diag.connect([edge(3), dim], [after[3]!, dim], { ...arrow });
    diag.text("$t_{su}$", { size: 13 }).at((after[2]! + edge(3)) / 2, dim + 5, "top_center");
    diag.text("$t_h$", { size: 13 }).at(after[3]! + 6, dim, "left_center");

    diag.text(
      "A byte is taken on each rising edge at which *valid* and *ready* are both high: " +
        "edges 3, 4 and 5. At edge 2 the receiver is not ready, so the sender holds 0xA5 for a second cycle.",
      { size: 12, maxWidth: X1 - X0, font: "serif", italic: true },
    ).at(X0, bottom + 14);
    diag.caption("**Figure 7:** Valid/ready handshake with setup and hold times of the data bus",
      { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
