/**
 * A convolutional backbone and its feature pyramid network.
 *
 * The backbone halves the resolution at each stage (stride 2) while the channels
 * double. The pyramid taps stages $C_2$ to $C_5$ with $1 \times 1$ lateral
 * convolutions, adds in the upsampled coarser level on the way down and smooths
 * the sum with a $3 \times 3$ convolution, giving 256 channels at every scale.
 * Cuboid sizes are schematic: thickness is channels, height is spatial size.
 */
import type { Shape } from "../../src/elements.js";
import { Diagram } from "../../src/diagram.js";
import { oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const PROJ = oblique(45, 0.5);
const MAP = new Style({ fill: "#DCE6F2", stroke: "#1F2F57" });
const IMG = new Style({ fill: "#EFE3CF", stroke: "#5A4520" });
const PYR = new Style({ fontSize: 12, fill: "#D9EAD3", stroke: "#2E6B2E" });
const HEAD = new Style({ fontSize: 12, fill: "#F2F2F2" });
const LINE = { width: 1.3 };
const Y_BACK = 400.0;
const Y_PYR = 190.0;
const DEPTH = 30.0;

// name, x, (thickness, height), shape, stride
const STAGES: [string, number, [number, number], string, number][] = [
  ["$C_2$", 320, [14, 120], "$256 \\times 128 \\times 128$", 4],
  ["$C_3$", 510, [22, 90], "$512 \\times 64 \\times 64$", 8],
  ["$C_4$", 700, [30, 66], "$1024 \\times 32 \\times 32$", 16],
  ["$C_5$", 890, [38, 46], "$2048 \\times 16 \\times 16$", 32],
];
const PYR_SHAPES = ["$256 \\times 128 \\times 128$", "$256 \\times 64 \\times 64$", "$256 \\times 32 \\times 32$", "$256 \\times 16 \\times 16$"];

export function diagram(): Diagram {
  return Diagram.run("CNN backbone with feature pyramid", { theme: "paper" }, (diag) => {
    diag.cuboid("", { width: 8, height: 150, depth: DEPTH, projection: PROJ, style: IMG }).at(90, Y_BACK, "center");
    diag.text("**Image**\n$3 \\times 512 \\times 512$", { size: 12, align: "center" }).at(90, Y_BACK + 110, "top_center");
    let prev = 90 + (8 + 10) / 2 + 8;
    const ops = [
      "conv $7 \\times 7$, s2\nmax-pool $3 \\times 3$, s2\n+ res. stage",
      "res. stage\nstride 2",
      "res. stage\nstride 2",
      "res. stage\nstride 2",
    ];
    const pyramid: Shape[] = [];
    STAGES.forEach(([name, x, [t, h], shape, stride], i) => {
      const op = ops[i]!;
      diag.cuboid("", { width: t, height: h, depth: DEPTH, projection: PROJ, style: MAP }).at(x, Y_BACK, "center");
      const left = x - (t + 10) / 2 - 8;
      diag.connect([prev, Y_BACK], [left, Y_BACK], { routing: "direct", ...LINE });
      diag.text(op, { size: 11, align: "center" }).at((prev + left) / 2, Y_BACK - 12, "bottom_center");
      prev = x + (t + 10) / 2 + 8;
      diag.text(`**${name}**  stride ${stride}\n${shape}`, { size: 12, align: "center" }).at(x, Y_BACK + 110, "top_center");
    });
    STAGES.forEach(([, x], i) => {
      const p = diag.shape(`**$P_${i + 2}$**\n${PYR_SHAPES[i]}`, { width: 130, height: 50, style: PYR }).at(x, Y_PYR, "center");
      pyramid.push(p);
    });
    STAGES.forEach(([, x, [, h]], i) => {
      diag.connect(diag.point(x, Y_BACK - h / 2 - 10), pyramid[i]!.anchor("bottom", 0.5), {
        routing: "direct",
        label: "$1 \\times 1$ conv, 256",
        ...LINE,
      });
    });
    for (let i = 3; i > 0; i--) {
      diag.connect(pyramid[i]!.anchor("left", 0.5), pyramid[i - 1]!.anchor("right", 0.5), LINE);
    }
    for (let i = 3; i > 0; i--) {
      const mid = (STAGES[i]![1] + STAGES[i - 1]![1]) / 2;
      diag.text("$\\times 2$ up\n+ add", { size: 11, align: "center" }).at(mid, Y_PYR - 32, "bottom_center");
    }
    const heads = diag
      .shape("**Shared head** (per level)\n$3 \\times 3$ conv, then class and box outputs", { width: 740, height: 40, style: HEAD })
      .at(605, 60, "center");
    STAGES.forEach(([, x], i) => {
      diag.connect(pyramid[i]!.anchor("top", 0.5), heads.anchor("bottom", (x - 235) / 740), { label: "$3 \\times 3$ conv", ...LINE });
    });
    diag.text("**Backbone** (bottom-up)", { size: 13 }).at(110, Y_BACK - 130, "center");
    diag.text("**Top-down pathway**", { size: 13 }).at(80, Y_PYR, "center");
    diag.caption("**Figure 7:** A strided backbone and a feature pyramid; spatial size halves as channels grow", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
