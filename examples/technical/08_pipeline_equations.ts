/**
 * One iteration of gradient-descent training, with the equation each stage computes.
 *
 * Five stages in a row, each naming its operation and the equation that governs
 * it; the quantity handed on labels each arrow, and a feedback line carries the
 * updated parameters back to the start. Side notes say what stays fixed.
 */
import { distribute } from "../../src/arrange.js";
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const BLOCK = new Style({ fill: "#ECECEF", fontSize: 13 });
const [W, H, GAP] = [146.0, 70.0, 48.0];

// The math subset has no accents, so the prediction is p rather than y-hat.
const STAGES: [string, string][] = [
  ["Sample batch", "$(x_i, y_i) \\sim D$"],
  ["Forward pass", "$p_i = f_\\theta(x_i)$"],
  ["Loss", "$L = \\sum_i (y_i - p_i)^2$"],
  ["Backward pass", "$g = \\nabla_\\theta L$"],
  ["Optimizer step", "$\\theta \\leftarrow \\theta - \\eta\\,g$"],
];
const HANDED_ON = ["$x_i$", "$p_i$", "$L$", "$g$"];

export function diagram(): Diagram {
  return Diagram.run("Training pipeline", { theme: "paper" }, (diag) => {
    diag.band(
      "Training iteration $t$",
      {
        notes: [
          "The data set $D$ and the learning rate $\\eta$ are fixed.",
          "Only the parameters $\\theta$ change between iterations.",
          "Stop when $L$ no longer falls.",
        ],
        noteWidth: 170,
      },
      () => {
        const blocks = STAGES.map(([name, equation]) => diag.shape(`**${name}**\n${equation}`, { width: W, height: H, style: BLOCK }));
        blocks[0]!.at(70, 100);
        distribute(blocks, "right", GAP);
        HANDED_ON.forEach((carried, i) => {
          diag.edge({ label: carried, width: 1.2 }).connect(blocks[i]!, blocks[i + 1]!);
        });

        // Feedback: under the row, from the last stage back to the first.
        const [left, right] = [70 + W / 2, 70 + 4 * (W + GAP) + W / 2];
        const low = 100 + H + 46;
        diag.connect(blocks[blocks.length - 1]!.anchor("bottom", 0.5), blocks[0]!.anchor("bottom", 0.5), {
          routing: "direct",
          via: [[right, low], [left, low]],
          width: 1.2,
          style: "dashed",
        });
        diag.text("updated $\\theta$;  $t \\leftarrow t + 1$", { size: 12 }).at(
          (left + right) / 2, low + 6, "top_center");
      },
    );
    diag.caption("**Figure 8:** One iteration of gradient-descent training and the equation of each stage",
      { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
