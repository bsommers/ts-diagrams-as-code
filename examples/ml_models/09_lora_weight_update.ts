/**
 * LoRA at the weight level: a frozen matrix plus a trainable low-rank update.
 *
 * The pretrained weight $W_0 \in \mathbf{R}^{d \times k}$ is never changed. Its
 * update is factored as $\Delta W = B A$ with rank $r \ll \min(d, k)$, so only
 * $r(d + k)$ numbers are trained. $B$ starts at zero, so training begins exactly
 * at the pretrained model. Box proportions follow the matrix shapes.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const FROZEN = new Style({ fontSize: 13, fill: "#E4E4E4", stroke: "#777777", dash: "5,4" });
const TRAIN = new Style({ fontSize: 12, fill: "#D9EAD3", stroke: "#2E6B2E", strokeWidth: 1.8 });
const DATA = new Style({ fontSize: 13, fill: "#EFE3CF", stroke: "#5A4520" });
const OP = new Style({ fontSize: 13, fill: "#FFFFFF" });
const LINE = { width: 1.3 };

export function diagram(): Diagram {
  return Diagram.run("LoRA low-rank weight update", { theme: "paper" }, (diag) => {
    const out = diag.shape("**Output** $h$\n$(B, n, d)$", { width: 150, height: 54, style: DATA }).at(400, 40, "center");
    const add = diag.shape("+", { width: 34, height: 34, style: new Style({ radius: 17, fontSize: 18 }) }).at(400, 130, "center");
    const w0 = diag
      .shape("**Pretrained** $W_0$\n$d \\times k$\n**frozen**", { width: 220, height: 170, style: FROZEN })
      .at(230, 330, "center");
    const scale = diag.shape("$\\times\\, \\alpha / r$", { width: 90, height: 30, style: OP }).at(590, 190, "center");
    const b = diag.shape("$B$\n$d \\times r$", { width: 70, height: 170, style: TRAIN }).at(590, 330, "center");
    const a = diag.shape("**$A$**  $r \\times k$,  trainable", { width: 220, height: 34, style: TRAIN }).at(590, 480, "center");
    const x = diag.shape("**Input** $x$\n$(B, n, k)$", { width: 150, height: 54, style: DATA }).at(400, 590, "center");

    diag.connect(x.anchor("left", 0.5), w0.anchor("bottom", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(x.anchor("right", 0.5), a.anchor("bottom", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(a, b.anchor("bottom", 0.5), LINE);
    diag.connect(b, scale, LINE);
    diag.connect(w0.anchor("top", 0.5), add.anchor("left", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(scale.anchor("top", 0.5), add.anchor("right", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(add, out, LINE);

    diag.text("$(B, n, r)$", { size: 12 }).at(600, 440, "left_center");
    diag.text("$W_0 x$", { size: 12 }).at(235, 205, "left_center");
    diag.text("**Forward pass**\n$h = W_0 x + \\frac{\\alpha}{r}\\, B A x$", { size: 14, align: "left" }).at(760, 110, "left_center");
    diag
      .text("**Initialisation**\n$A \\sim \\mathrm{N}(0, \\sigma^2)$, $B = 0$\nso $\\Delta W = 0$ at step 0", { size: 13, align: "left" })
      .at(760, 235, "left_center");
    diag
      .text(
        "**Trainable parameters**\nfull: $d \\cdot k = 4096^2 \\approx 16.8$ M\n" +
          "LoRA: $r(d + k) = 8 \\cdot 8192 = 65{,}536$\n$\\approx 0.39\\%$ of the full matrix",
        { size: 13, align: "left" },
      )
      .at(760, 360, "left_center");
    diag
      .text("**After training**\nmerge: $W = W_0 + \\frac{\\alpha}{r} B A$\nno extra inference latency", { size: 13, align: "left" })
      .at(760, 495, "left_center");
    diag.caption("**Figure 9:** LoRA freezes $W_0$ and learns a rank-$r$ update; box sizes follow the matrix shapes", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
