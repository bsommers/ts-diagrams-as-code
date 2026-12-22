/** Neuron and action potential (medical domain): a myelinated neuron above the membrane potential of one point on its axon. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyRepr } from "../../src/py/format.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [RED, AMBER] = ["#B03A3A", "#8A5A00"];
const [CELL, MYELIN] = ["#DCE6F2", "#F3E3B3"];
const [REST, THRESH, PEAK, UNDER] = [-70.0, -55.0, 40.0, -80.0];

function sm(u: number): number {
  u = Math.min(Math.max(u, 0.0), 1.0);
  return u * u * (3 - 2 * u);
}

/** Membrane potential (mV) at time t (ms) after the stimulus begins. */
function membrane(t: number): number {
  if (t < 0.6) return REST;
  if (t < 1.0) return REST + (THRESH - REST) * sm((t - 0.6) / 0.4);
  if (t < 1.8) return THRESH + (PEAK - THRESH) * sm((t - 1.0) / 0.8);
  if (t < 3.0) return PEAK + (UNDER - PEAK) * sm((t - 1.8) / 1.2);
  return UNDER + (REST - UNDER) * sm((t - 3.0) / 2.0);
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

export function diagram(): Diagram {
  return Diagram.run("Neuron and action potential", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    const cy = 150.0;
    // Dendrites: branching open curves leaving the soma on the left.
    const dendrites: Pt[][] = [
      [[172, 140], [140, 110], [115, 85], [100, 60]], [[140, 110], [118, 112], [95, 105]],
      [[165, 128], [140, 95], [140, 65]], [[160, 165], [130, 175], [105, 168]],
      [[130, 175], [112, 195], [100, 215]], [[172, 180], [150, 205], [140, 235]],
      [[150, 205], [125, 215], [112, 232]],
    ];
    for (const pts of dendrites) k.smoothOpen(pts, { stroke: INK, width: 2.2 });
    // Soma, nucleus.
    const soma: Pt[] = range(10)
      .map((i) => (2 * Math.PI * i) / 10)
      .map((a): Pt => [190 + 40 * pyCos(a) * (1 + 0.07 * pySin(3 * a)), cy + 34 * pySin(a) * (1 + 0.07 * pySin(3 * a))]);
    k.smoothClosed(soma, { fill: CELL, width: 1.8, z: 1 });
    k.smoothClosed(
      range(8).map((i) => (2 * Math.PI * i) / 8).map((a): Pt => [190 + 13 * pyCos(a), cy + 12 * pySin(a)]),
      { fill: "#9DB3D6", width: 1.2, z: 2 },
    );
    // Axon hillock (a tapering wedge) and axon.
    diag.polygon([[222, cy - 20], [262, cy - 3], [262, cy + 3], [222, cy + 20]], { style: new Style({ fill: CELL, stroke: INK, strokeWidth: 1.6 }), z: 1 });
    diag.path(`M 262 ${pyRepr(cy)} H 650`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 3 }), z: 1 });
    // Myelin sheaths: rounded segments separated by nodes of Ranvier.
    const sheaths = [[280, 350], [362, 432], [444, 514], [526, 596]];
    for (const [a, b] of sheaths) {
      diag.polygon(
        [[a!, cy - 12], [b!, cy - 12], [b! + 4, cy - 6], [b! + 4, cy + 6], [b!, cy + 12], [a!, cy + 12], [a! - 4, cy + 6], [a! - 4, cy - 6]],
        { style: new Style({ fill: MYELIN, stroke: INK, strokeWidth: 1.4 }), z: 2 },
      );
    }
    // Axon terminals and boutons.
    const terminals: Pt[][] = [[[650, cy], [680, cy - 10], [705, cy - 38]], [[650, cy], [690, cy]], [[650, cy], [680, cy + 12], [705, cy + 40]]];
    for (const pts of terminals) {
      k.smoothOpen(pts, { stroke: INK, width: 2.2 });
      const [x, y] = pts[pts.length - 1]!;
      diag.polygon(
        range(14).map((i) => (2 * Math.PI * i) / 14).map((a): Pt => [x + 9 * pyCos(a), y + 9 * pySin(a)]),
        { style: new Style({ fill: CELL, stroke: INK, strokeWidth: 1.4 }), z: 2 },
      );
    }
    // Direction of the impulse.
    diag.connect([440, 28], [610, 28], { routing: "direct", width: 1.6, color: RED, head: "stealth" });
    diag.text("direction of impulse", { size: 12, color: RED }).at(525, 36, "top_center");
    // Labels.
    k.leader([112, 232], [60, 262], "Dendrites", { anchor: "top_center", dot: true });
    k.leader([160, cy + 24], [200, 262], "Soma (cell body)", { anchor: "top_center" });
    k.leader([190, cy], [245, 40], "Nucleus", { anchor: "bottom_center" });
    k.leader([240, cy + 12], [275, 262], "Axon hillock", { anchor: "top_center" });
    k.leader([316, cy + 12], [330, 218], "Myelin sheath", { anchor: "top_center" });
    k.leader([356, cy], [400, 90], "Node of Ranvier", { anchor: "bottom_center" });
    k.leader([670, cy - 8], [700, 90], "Axon terminals", { anchor: "bottom_left" });
    k.leader([480, cy], [480, 262], "Axon", { anchor: "top_center" });
    // Action potential plot.
    const pl = new Plot(diag, { x: [0, 5], y: [-100, 50], origin: [130, 570], size: [560, 230] });
    pl.grid({ xstep: 1, ystep: 40 });
    pl.axes({ xlabel: "Time (ms)", ylabel: "Membrane potential (mV)", xstep: 1, ystep: 40, throughZero: false, arrows: false });
    pl.hline(REST, { stroke: "#8890A8" });
    pl.hline(THRESH, { stroke: AMBER });
    pl.function(membrane, { stroke: RED, width: 2.6, n: 800 });
    pl.label(0, REST, "resting $-70$ mV", { size: 12, anchor: "top_left", dx: 6, dy: 6 });
    pl.label(0, THRESH, "threshold $-55$ mV", { size: 12, anchor: "bottom_left", dx: 6, dy: -4, color: AMBER });
    pl.dot(1.8, PEAK, { radius: 4.0 });
    pl.label(1.8, PEAK, "peak $+40$ mV", { size: 12, anchor: "left_center", dx: 10 });
    pl.dot(3.0, UNDER, { radius: 4.0 });
    pl.label(3.0, UNDER, "undershoot (hyperpolarisation) $-80$ mV", { size: 12, anchor: "top_left", dx: 2, dy: 10 });
    pl.label(1.2, -15, "depolarisation", { size: 12, anchor: "right_center", dx: -14 });
    pl.label(2.4, -15, "repolarisation", { size: 12, anchor: "left_center", dx: 14 });
    diag.caption(
      "**Figure 6:** A myelinated neuron (top) and the action potential at one point on its axon (bottom). Once depolarisation\n" +
        "reaches the threshold, the impulse travels from the axon hillock to the terminals, jumping between nodes of Ranvier",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
