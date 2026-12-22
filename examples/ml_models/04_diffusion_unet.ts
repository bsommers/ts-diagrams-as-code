/**
 * Diffusion: a fixed forward noising chain and a learned reverse chain.
 *
 * The forward process adds Gaussian noise until $x_T$ is pure noise; it has a
 * closed form, so training picks a random $t$ and regresses the noise. The reverse
 * process removes noise one step at a time, using a U-Net $\epsilon_\theta(x_t, t)$
 * whose encoder halves the resolution, whose decoder restores it, and whose skip
 * connections carry fine detail across.
 */
import type { Shape } from "../../src/elements.js";
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const LINE = { width: 1.3 };
const SKIP = { width: 1.0, style: "dashed", color: "#5A7DB4" };
const DOWN = new Style({ fontSize: 12, fill: "#DCE6F2", stroke: "#1F2F57" });
const UP = new Style({ fontSize: 12, fill: "#D9EAD3", stroke: "#2E6B2E" });
const MID = new Style({ fontSize: 12, fill: "#EFE3CF", stroke: "#5A4520" });
const NOISE = ["#FFFFFF", "#ECECEC", "#CFCFCF", "#9A9A9A"];

export function diagram(): Diagram {
  return Diagram.run("Diffusion forward and reverse process", { theme: "paper" }, (diag) => {
    const xs = [140, 400, 660, 920];
    const labels = ["$x_0$\ndata", "$x_1$", "$x_t$", "$x_T \\approx \\mathrm{N}(0, I)$"];

    const chain = (y: number, order: number, _tag: string): Shape[] => {
      const nodes: Shape[] = [];
      for (let i = 0; i < 4; i++) {
        nodes.push(diag.shape(labels[i]!, { width: 150, height: 54, style: new Style({ fontSize: 13, fill: NOISE[i]! }) }).at(xs[i]!, y, "center"));
      }
      const seq = order === 1 ? nodes : [...nodes].reverse();
      for (let i = 0; i + 1 < seq.length; i++) diag.connect(seq[i], seq[i + 1], LINE);
      return nodes;
    };

    // Forward process, left to right.
    chain(60, 1, "q");
    diag
      .text("**Forward** $q(x_t \\mid x_{t-1}) = \\mathrm{N}(\\sqrt{1 - \\beta_t}\\, x_{t-1},\\, \\beta_t I)$", { size: 13 })
      .at(60, 8, "left_center");
    diag
      .text("$x_t = \\sqrt{\\bar\\alpha_t}\\, x_0 + \\sqrt{1 - \\bar\\alpha_t}\\, \\epsilon$,  " + "$\\epsilon \\sim \\mathrm{N}(0, I)$", { size: 12 })
      .at(530, 108, "top_center");

    // The U-Net.
    diag
      .shape("", { width: 1010, height: 300, z: -1, obstacle: false, style: new Style({ fill: "#F8F8F8", radius: 10, dash: "6,4" }) })
      .at(530, 330, "center");
    diag.text("**U-Net** $\\epsilon_\\theta(x_t, t)$", { size: 14 }).at(50, 195, "left_center");
    const encX = [160, 280, 400];
    const decX = [660, 790, 920];
    const ys = [235, 305, 375];
    const sizes = ["$(B, 128, 64, 64)$", "$(B, 256, 32, 32)$", "$(B, 512, 16, 16)$"];
    const enc = sizes.map((s, i) =>
      diag.shape(`**Down ${i + 1}**\n${s}`, { width: 120, height: 46, style: DOWN }).at(encX[i]!, ys[i]!, "center"),
    );
    const dec = sizes.map((sz, i) =>
      diag.shape(`**Up ${i + 1}**\n${sz}`, { width: 120, height: 46, style: UP }).at(decX[2 - i]!, ys[i]!, "center"),
    );
    const bott = diag.shape("**Bottleneck**\n$(B, 1024, 8, 8)$", { width: 130, height: 46, style: MID }).at(530, 440, "center");
    for (let i = 0; i + 1 < enc.length; i++) {
      diag.connect(enc[i]!.anchor("bottom", 0.5), enc[i + 1]!.anchor("left", 0.5), { cornerRadius: 6, ...LINE });
    }
    diag.connect(enc[2]!.anchor("bottom", 0.5), bott.anchor("left", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(bott.anchor("right", 0.5), dec[2]!.anchor("bottom", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(dec[2]!.anchor("right", 0.5), dec[1]!.anchor("bottom", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(dec[1]!.anchor("right", 0.5), dec[0]!.anchor("bottom", 0.5), { cornerRadius: 6, ...LINE });
    for (let i = 0; i < 3; i++) diag.connect(enc[i]!.anchor("right", 0.5), dec[i]!.anchor("left", 0.5), SKIP);
    diag.text("skip connections: concatenate encoder features", { size: 11, color: "#5A7DB4" }).at(530, 285, "center");
    diag.text("input $x_t$, $t$\n$(B, 3, 64, 64)$", { size: 12, align: "center" }).at(60, 250, "top_center");
    diag.connect(diag.point(60, 235), enc[0]!.anchor("left", 0.5), { routing: "direct", arrowHead: true, width: 1.3 });
    diag
      .text("**$t$ embedding:** sinusoidal + MLP,\nadded in every block", { size: 12, align: "center" })
      .at(160, 440, "center");
    diag.text("predicted noise\n$(B, 3, 64, 64)$", { size: 12, align: "center" }).at(1010, 235, "left_center");
    diag.connect(dec[0]!.anchor("right", 0.5), diag.point(1005, 235), { routing: "direct", ...LINE });
    diag
      .text("**Training loss** $L = \\mathrm{E}_{t, x_0, \\epsilon}\\,\\|\\epsilon - \\epsilon_\\theta(x_t, t)\\|^2$", { size: 13 })
      .at(330, 195, "left_center");

    // Reverse process, right to left, calling the U-Net at each step.
    const rev = chain(590, -1, "p");
    diag
      .text(
        "**Reverse** $x_{t-1} = \\frac{1}{\\sqrt{\\alpha_t}}\\left(x_t - \\frac{\\beta_t}{\\sqrt{1 - \\bar\\alpha_t}}\\," +
          "\\epsilon_\\theta(x_t, t)\\right) + \\sigma_t z$",
        { size: 13 },
      )
      .at(60, 535, "left_center");
    diag.connect(rev[2]!.anchor("top", 0.5), diag.point(660, 480), { routing: "direct", style: "dashed", width: 1.0 });
    diag.caption("**Figure 4:** Forward noising, the denoising U-Net and ancestral sampling", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
