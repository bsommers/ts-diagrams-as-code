/**
 * One transformer encoder block, drawn bottom to top as in the original paper.
 *
 * Token embeddings plus a positional encoding enter a block of two sub-layers,
 * multi-head self-attention and a position-wise feed-forward network. Each
 * sub-layer is wrapped by a residual connection and layer normalisation; the
 * block is repeated $N$ times and keeps the tensor shape $(B, n, d)$ throughout.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const CX = 330.0; // the axis the data flows up
const SKIP_X = 195.0; // the residual connections run up this line
const NOTE_X = 485.0;
const LAYER = new Style({ fontSize: 13 });
const NORM = new Style({ fontSize: 13, fill: "#EDEDED" });
const LINE = { width: 1.2 };
const NOTE = { size: 12 };

export function diagram(): Diagram {
  return Diagram.run("Transformer encoder block", { theme: "paper" }, (diag) => {
    const layer = (label: string, y: number, style: Style = LAYER, height = 50) =>
      diag.shape(label, { width: 210, height, style }).at(CX, y, "center");

    const note = (body: string, y: number, x: number = NOTE_X) =>
      diag.text(body, { ...NOTE }).at(x, y, "left_center");

    // The repeated block: a backdrop the lines may cross.
    const block = diag.shape("", {
      width: 300, height: 420, z: -1, obstacle: false, style: new Style({ fill: "#F8F8F8", radius: 10, dash: "6,4" }),
    }).at(CX - 15, 290, "center");

    const norm2 = layer("Add & Norm", 125, NORM, 40);
    const ffn = layer("**Feed-Forward**\n$\\mathrm{ReLU}(x W_1 + b_1) W_2 + b_2$", 205);
    const norm1 = layer("Add & Norm", 315, NORM, 40);
    const attention = layer("**Multi-Head Self-Attention**\n$Q = K = V = x$", 395);
    const add = diag.shape("+", { width: 30, height: 30, style: new Style({ radius: 15, fontSize: 16 }) }).at(CX, 555, "center");
    const embed = layer("Input Embedding", 640);
    const encoding = diag.shape("Positional\nEncoding", { width: 110, height: 50, style: LAYER }).at(SKIP_X - 35, 555, "center");
    const tokens = diag.text("Tokens $(B, n)$", { size: 13, padding: 3 }).at(CX, 720, "center");
    const out = diag.text("to block $l + 1$", { size: 13, padding: 3 }).at(CX, 35, "center");

    // The data path, bottom to top.
    diag.edge({ ...LINE }).connect(tokens, embed.anchor("bottom", 0.5));
    diag.edge({ ...LINE }).connect(embed.anchor("top", 0.5), add.anchor("bottom", 0.5));
    diag.edge({ ...LINE }).connect(encoding.anchor("right", 0.5), add.anchor("left", 0.5));
    diag.edge({ ...LINE }).connect(add.anchor("top", 0.5), attention.anchor("bottom", 0.5));
    diag.edge({ ...LINE }).connect(attention.anchor("top", 0.5), norm1.anchor("bottom", 0.5));
    diag.edge({ ...LINE }).connect(norm1.anchor("top", 0.5), ffn.anchor("bottom", 0.5));
    diag.edge({ ...LINE }).connect(ffn.anchor("top", 0.5), norm2.anchor("bottom", 0.5));
    diag.edge({ ...LINE }).connect(norm2.anchor("top", 0.5), out);

    // Residual connections: tapped below each sub-layer, routed round it.
    for (const [tapY, target, y] of [[455, norm1, 315], [265, norm2, 125]] as const) {
      const tap = diag.point(CX, tapY, { dot: true });
      diag.connect(tap, target.anchor("left", 0.5), {
        cornerRadius: 8,
        via: [[SKIP_X, tapY], [SKIP_X, y]],
        ...LINE,
      });
    }

    diag.bracket("$N \\times$", { side: "left", fontSize: 15 }).spanning(block, block, 10);

    // Tensor shapes: two beside the line they describe, the rest beside their layer.
    note("$(B, n, d_{\\mathrm{model}})$", 60, CX + 12);
    note("$d_{\\mathrm{model}} \\to d_{\\mathrm{ff}} \\to d_{\\mathrm{model}}$", 205);
    note("$\\mathrm{LayerNorm}(x + \\mathrm{Sublayer}(x))$", 315);
    note("$h$ heads, $d_k = d_{\\mathrm{model}} / h$", 395);
    note("$x \\in \\mathbf{R}^{B \\times n \\times d_{\\mathrm{model}}}$", 522, CX + 12);
    note("lookup in $E \\in \\mathbf{R}^{|V| \\times d_{\\mathrm{model}}}$", 640);

    diag.caption(
      "**Figure 3:** A transformer encoder block; residual connections bypass both sub-layers",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
