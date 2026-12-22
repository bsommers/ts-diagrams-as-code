/**
 * Tensor shapes through a small convolutional network.
 *
 * Each feature map is a cuboid in oblique projection: its thickness along the
 * row is the channel count, its front-to-back depth the width and its height the
 * height. Two strided convolutions halve the spatial size while the channels
 * grow; the last map is flattened into a vector and reduced to ten class scores.
 */
import { Diagram } from "../../src/diagram.js";
import type { Element } from "../../src/elements.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [ANGLE, DEPTH_SCALE] = [45.0, 0.5];
const KX = DEPTH_SCALE * pyCos(pyRadians(ANGLE)); // screen shift per unit of depth
const KY = DEPTH_SCALE * pySin(pyRadians(ANGLE));
const [MID_Y, SHAPE_Y, GAP] = [150.0, 262.0, 118.0];
const MAP = new Style({ fill: "#DCE6F2", stroke: "#1F2F57" });
const VECTOR = new Style({ fill: "#EFE3CF", stroke: "#5A4520" });
const DIM = { routing: "direct", width: 0.75, head: "bar", tail: "bar", twoWay: true, arrowSize: 0.8 };

// (thickness, height, depth) in px, the shape under it, and the operation that leads to the next one.
// Feature maps: 2 px per pixel and per channel (the 3-channel input is drawn 12 px thick to stay visible).
const STAGES: [[number, number, number], string, string, Style][] = [
  [[12, 128, 128], "$3 \\times 64 \\times 64$", "conv $3 \\times 3$\nstride 2", MAP],
  [[32, 64, 64], "$16 \\times 32 \\times 32$", "conv $3 \\times 3$\nstride 2", MAP],
  [[64, 32, 32], "$32 \\times 16 \\times 16$", "flatten", MAP],
  [[10, 150, 10], "$8192$", "linear", VECTOR],
  [[10, 44, 10], "$10$", "", VECTOR],
];

export function diagram(): Diagram {
  return Diagram.run("Tensor shapes through a small CNN", { theme: "paper" }, (diag) => {
    let left = 110.0;
    const solids: [ReturnType<typeof diag.cuboid>, number, number][] = [];
    const labels: Element[] = [];
    for (const [[w, h, d], shape, , style] of STAGES) {
      const extent = w + d * KX;
      const solid = diag.cuboid("", { width: w, height: h, depth: d, projection: oblique(ANGLE, DEPTH_SCALE), style });
      solid.at(left + extent / 2, MID_Y, "center");
      labels.push(diag.text(shape, { size: 13 }).at(left + extent / 2, SHAPE_Y, "top_center"));
      solids.push([solid, left, extent]);
      left += extent + GAP;
    }

    for (let i = 0; i < solids.length - 1; i++) {
      const [, aLeft, aExtent] = solids[i]!;
      const [, bLeft] = solids[i + 1]!;
      const operation = STAGES[i]![2];
      const [start, end]: [[number, number], [number, number]] = [[aLeft + aExtent + 10, MID_Y], [bLeft - 10, MID_Y]];
      diag.connect(start, end, { routing: "direct", width: 1.2 });
      diag.text(operation, { size: 11, align: "center" }).at((start[0] + end[0]) / 2, MID_Y - 8, "bottom_center");
    }

    // Dimension lines on the input: its front face is drawn true, the depth recedes at 45 degrees.
    const [[w, h, d], [cube, x0]] = [STAGES[0]![0], solids[0]!];
    const bottom = MID_Y + (h + d * KY) / 2;
    const top = bottom - h;
    diag.connect([x0 - 14, top], [x0 - 14, bottom], { ...DIM });
    diag.text("$H$", { size: 13 }).at(x0 - 22, (top + bottom) / 2, "right_center");
    diag.connect([x0, bottom + 12], [x0 + w, bottom + 12], { ...DIM });
    diag.text("$C$", { size: 13 }).at(x0 + w + 8, bottom + 12, "left_center");
    // The depth line runs 10 px off the receding edge, through the empty corner of the
    // cuboid's bounding box, so its ends and its letter are nested in the cuboid.
    const off = 10 / Math.sqrt(2);
    const near = diag.point(0, 0).inside(cube, "top_left", -off, d * KY - off);
    const far = diag.point(0, 0).inside(cube, "top_left", d * KX - off, -off);
    diag.connect(near, far, { ...DIM });
    diag.text("$W$", { size: 13 }).inside(cube, "top_left", (d * KX) / 2 - off - 18, (d * KY) / 2 - off - 20);

    const maps = diag.bracket("feature maps, $C \\times H \\times W$", { side: "bottom", shape: "square", depth: 6 });
    maps.spanning(labels[0]!, labels[2]!, 8);
    const vectors = diag.bracket("vectors", { side: "bottom", shape: "square", depth: 6 });
    vectors.spanning(labels[3]!, labels[4]!, 8);
    diag.caption(
      "**Figure 9:** Tensor shapes through a small convolutional network; " +
        "the spatial size halves as the channels grow",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
