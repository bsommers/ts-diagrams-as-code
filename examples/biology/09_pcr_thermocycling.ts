/** PCR: the three steps of a cycle, and the thermocycler's temperature trace. */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyFormatThousandsInt } from "../../src/py/format.js";

type Pt = [number, number];
const INK = "#1F2F57";
const [RED, BLUE, GREEN] = ["#B03A3A", "#2F5FA8", "#2E6B3F"];
const BOX = new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.6, radius: 8 });
const [DENAT_T, ANNEAL_T, EXTEND_T, HOLD_T] = [95.0, 58.0, 72.0, 4.0];
const PERIOD = 2.9; // minutes per cycle
const T0 = 3.6; // end of initial denaturation
const BREAK: Pt = [T0 + 3 * PERIOD, 14.2]; // trace resumes after the cycles that are not drawn

/** Trace points of one cycle starting at time t (min) at 95 C, with colour per hold. */
function cycle(t: number): [Pt, Pt, string][] {
  return [
    [[t, DENAT_T], [t + 0.5, DENAT_T], RED],
    [[t + 0.5, DENAT_T], [t + 0.8, ANNEAL_T], INK],
    [[t + 0.8, ANNEAL_T], [t + 1.3, ANNEAL_T], BLUE],
    [[t + 1.3, ANNEAL_T], [t + 1.5, EXTEND_T], INK],
    [[t + 1.5, EXTEND_T], [t + 2.5, EXTEND_T], GREEN],
    [[t + 2.5, EXTEND_T], [t + 2.9, DENAT_T], INK],
  ];
}

/** A tiny 5'/3' schematic of the two template strands in the given step. */
function strands(diag: Diagram, x: number, y: number, state: string): void {
  const w = 200.0;
  const gap = state === "denature" ? 14.0 : 46.0;
  const [top, bot] = [y, y + gap];
  const line = new Style({ stroke: "#444444", strokeWidth: 2.2 });
  diag.polyline([[x, top], [x + w, top]], { style: line });
  diag.polyline([[x, bot], [x + w, bot]], { style: line });
  if (state === "denature") {
    // shown as the intact duplex that is about to melt: rungs
    for (let k = 0; k < 11; k++) {
      diag.polyline([[x + 10 + k * 18, top], [x + 10 + k * 18, bot]], { style: new Style({ stroke: "#8A93A8", strokeWidth: 1.2 }) });
    }
  }
  diag.text("5'", { size: 10 }).at(x - 6, top, "right_center");
  diag.text("3'", { size: 10 }).at(x + w + 6, top, "left_center");
  diag.text("3'", { size: 10 }).at(x - 6, bot, "right_center");
  diag.text("5'", { size: 10 }).at(x + w + 6, bot, "left_center");
  if (state === "anneal") {
    // Forward primer pairs with the bottom strand (left); reverse primer pairs with the top strand (right).
    diag.polyline([[x + 6, bot - 7], [x + 54, bot - 7]], { style: new Style({ stroke: RED, strokeWidth: 4.0 }) });
    diag.polyline([[x + w - 6, top + 7], [x + w - 54, top + 7]], { style: new Style({ stroke: RED, strokeWidth: 4.0 }) });
  }
  if (state === "extend") {
    diag.connect([x + 6, bot - 7], [x + w - 8, bot - 7], { routing: "direct", width: 3.4, color: GREEN, head: "stealth" });
    diag.connect([x + w - 6, top + 7], [x + 8, top + 7], { routing: "direct", width: 3.4, color: GREEN, head: "stealth" });
    diag.polyline([[x + 6, bot - 7], [x + 54, bot - 7]], { style: new Style({ stroke: RED, strokeWidth: 4.0 }), z: 2 });
    diag.polyline([[x + w - 6, top + 7], [x + w - 54, top + 7]], { style: new Style({ stroke: RED, strokeWidth: 4.0 }), z: 2 });
  }
}

export function diagram(): Diagram {
  const copies = 2 ** 30;
  return Diagram.run("PCR cycle and thermocycler trace", { theme: "paper" }, (diag) => {
    // ---------------------------------------------------------- the three steps
    const steps: [string, string, string][] = [
      ["**1  Denaturation**\n95 °C, 15-30 s", "denature", "heat separates the two strands"],
      ["**2  Annealing**\n55-65 °C, 15-30 s", "anneal", "primers (red) bind their target sites"],
      ["**3  Extension**\n72 °C, about 1 min per kb", "extend", "Taq polymerase extends each primer 5' to 3'"],
    ];
    const xs = [110.0, 410.0, 710.0];
    const boxes: Shape[] = [];
    steps.forEach(([label, state, note], i) => {
      const x = xs[i]!;
      const b = diag.shape(label, { width: 220, height: 56, style: BOX, fitLabel: false }).at(x + 100, 120, "center");
      boxes.push(b);
      strands(diag, x, state !== "denature" ? 195 : 205, state);
      diag.text(note, { size: 11, color: "#333333" }).at(x + 100, 270, "top_center");
    });
    diag.connect(boxes[0], boxes[1], { routing: "direct", width: 2.2, color: INK, head: "stealth" });
    diag.connect(boxes[1], boxes[2], { routing: "direct", width: 2.2, color: INK, head: "stealth" });
    diag.connect(boxes[2]!.anchor("top", 0.5), boxes[0]!.anchor("top", 0.5), {
      routing: "orthogonal", width: 2.2, color: INK, head: "stealth",
      via: [[xs[2]! + 100, 62], [xs[0]! + 100, 62]],
    });
    diag.text("repeat 25-35 cycles", { size: 12 }).at((xs[0]! + xs[2]!) / 2 + 100, 56, "bottom_center");
    diag
      .text(`Each cycle ideally doubles the target: $n$ cycles give $2^n$ copies ($2^{30} = ${pyFormatThousandsInt(copies)}$)`, { size: 12, color: "#333333" })
      .at(110, 300, "top_left");

    // ---------------------------------------------------------- temperature trace
    const p = new Plot(diag, { x: [0, 22.6], y: [0, 110], origin: [110, 640], size: [820, 270] });
    p.grid({ xstep: 2, ystep: 20 });
    p.axes({ ylabel: "Block temperature ($^\\circ$C)", ystep: 20, xstep: 2, throughZero: false, arrows: false, xlabels: false });
    for (let t = 2; t < 14; t += 2) {
      if (t <= BREAK[0] + 0.01) p.label(t, 0, String(t), { size: 11, anchor: "top_center", dy: 6 });
    }
    p.label(11.3, 0, "min", { size: 11, anchor: "top_left", dx: 40, dy: 6 });
    for (const temp of [DENAT_T, ANNEAL_T, EXTEND_T]) p.hline(temp, { stroke: "#C9CFDC", dash: "2,5" });
    // Initial denaturation.
    p.polyline([[0, 25], [0.6, DENAT_T]], { stroke: INK, width: 2.2 });
    p.polyline([[0.6, DENAT_T], [T0, DENAT_T]], { stroke: RED, width: 3.2 });
    p.label(1.9, DENAT_T, "initial denaturation 3 min", { size: 11, anchor: "bottom_center", dy: -6 });
    for (let n = 0; n < 3; n++) {
      for (const [a, b, colour] of cycle(T0 + n * PERIOD)) {
        p.polyline([a, b], { stroke: colour, width: colour !== INK ? 3.2 : 2.0 });
      }
    }
    // Break in the time axis for the undrawn cycles.
    p.polyline([[BREAK[0], DENAT_T], [BREAK[1], DENAT_T]], { stroke: INK, width: 1.6, dash: "3,4" });
    p.label((BREAK[0] + BREAK[1]) / 2, DENAT_T, "cycles 4 to n (time axis broken)", { size: 11, anchor: "bottom_center", dy: -6 });
    const bx = p.px((BREAK[0] + BREAK[1]) / 2, 0);
    for (const dx of [-4, 4]) {
      diag.polyline([[bx[0] + dx - 4, bx[1] - 8], [bx[0] + dx + 4, bx[1] + 8]], { style: new Style({ stroke: INK, strokeWidth: 1.4 }) });
    }
    // Final extension and hold.
    p.polyline([[BREAK[1], DENAT_T], [BREAK[1] + 0.4, EXTEND_T]], { stroke: INK, width: 2.0 });
    p.polyline([[BREAK[1] + 0.4, EXTEND_T], [19.4, EXTEND_T]], { stroke: GREEN, width: 3.2 });
    p.polyline([[19.4, EXTEND_T], [20.4, HOLD_T]], { stroke: INK, width: 2.0 });
    p.polyline([[20.4, HOLD_T], [22.4, HOLD_T]], { stroke: BLUE, width: 3.2 });
    p.label(16.9, EXTEND_T, "final extension 5 min", { size: 11, anchor: "bottom_center", dy: -6 });
    p.label(21.6, HOLD_T, "hold 4 °C", { size: 11, anchor: "bottom_center", dy: -8 });
    const c = T0 + PERIOD;
    p.label(c + 0.25, DENAT_T, "denature", { size: 11, anchor: "bottom_center", dy: -6, color: RED });
    p.label(c + 1.05, ANNEAL_T, "anneal", { size: 11, anchor: "top_center", dy: 8, color: BLUE });
    p.label(c + 2.0, EXTEND_T, "extend", { size: 11, anchor: "bottom_center", dy: -6, color: GREEN });
    diag.caption(
      "**Figure 9:** PCR. Repeated heat-anneal-extend cycles in a thermocycler double the target region each time;\n" +
        "the temperature trace shows the initial denaturation, three cycles, then final extension and a 4 °C hold",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
