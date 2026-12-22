/**
 * A pre-norm decoder-only transformer block with residual connections.
 *
 * Normalisation comes before each sub-layer, so the residual stream is never
 * normalised and gradients reach the embeddings unattenuated. The block keeps the
 * tensor shape $(B, n, d_{model})$ throughout and is stacked $L$ times.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const CX = 330.0;
const SKIP_X = 190.0;
const NOTE_X = 500.0;
const LAYER = new Style({ fontSize: 13 });
const NORM = new Style({ fontSize: 13, fill: "#EDEDED" });
const SUM = new Style({ radius: 15, fontSize: 16 });
const LINE = { width: 1.2 };

export function diagram(): Diagram {
  return Diagram.run("Pre-norm decoder block", { theme: "paper" }, (diag) => {
    const layer = (label: string, y: number, style: Style = LAYER, h = 50) =>
      diag.shape(label, { width: 230, height: h, style }).at(CX, y, "center");

    const note = (body: string, y: number, x: number = NOTE_X) => diag.text(body, { size: 12 }).at(x, y, "left_center");

    const plus = (y: number) => diag.shape("+", { width: 30, height: 30, style: SUM }).at(CX, y, "center");

    const block = diag
      .shape("", { width: 320, height: 545, z: -1, obstacle: false, style: new Style({ fill: "#F8F8F8", radius: 10, dash: "6,4" }) })
      .at(CX - 5, 352, "center");

    const add2 = plus(110);
    const ffn = layer("**SwiGLU feed-forward**\n$W_2(\\mathrm{SiLU}(x W_1) \\odot x W_3)$", 190, LAYER, 56);
    const norm2 = layer("RMSNorm", 275, NORM, 36);
    const add1 = plus(365);
    const attn = layer("**Causal self-attention**\nGQA, RoPE on $Q, K$", 450, LAYER, 56);
    const norm1 = layer("RMSNorm", 535, NORM, 36);
    const embed = layer("Token embedding $E$", 650);
    const tokens = diag.text("Token ids $(B, n)$", { size: 13, padding: 3 }).at(CX, 735, "center");
    const out = diag.text("to block $l + 1$", { size: 13, padding: 3 }).at(CX, 35, "center");

    diag.connect(tokens, embed.anchor("bottom", 0.5), LINE);
    diag.connect(embed.anchor("top", 0.5), norm1.anchor("bottom", 0.5), LINE);
    diag.connect(norm1.anchor("top", 0.5), attn.anchor("bottom", 0.5), LINE);
    diag.connect(attn.anchor("top", 0.5), add1.anchor("bottom", 0.5), LINE);
    diag.connect(add1.anchor("top", 0.5), norm2.anchor("bottom", 0.5), LINE);
    diag.connect(norm2.anchor("top", 0.5), ffn.anchor("bottom", 0.5), LINE);
    diag.connect(ffn.anchor("top", 0.5), add2.anchor("bottom", 0.5), LINE);
    diag.connect(add2.anchor("top", 0.5), out, LINE);

    // Residual stream: tapped before the norm, added after the sub-layer.
    for (const [tapY, target, y] of [[595, add1, 365], [320, add2, 110]] as const) {
      const tap = diag.point(CX, tapY, { dot: true });
      diag.connect(tap, target.anchor("left", 0.5), { cornerRadius: 8, via: [[SKIP_X, tapY], [SKIP_X, y]], ...LINE });
    }
    diag.text("$x$", { size: 13 }).at(SKIP_X - 10, 470, "right_center");

    diag.bracket("$L \\times$", { side: "left", fontSize: 15 }).spanning(block, block, 10);

    note("$(B, n, d_{model})$", 58, CX + 12);
    note("residual stream $x$ carried unchanged", 595, CX + 12);
    note("$x_{l+1} = x' + \\mathrm{FFN}(\\mathrm{RMSNorm}(x'))$", 190);
    note("$d_{model} \\to d_{ff} \\to d_{model}$, $d_{ff} \\approx \\frac{8}{3} d_{model}$", 225);
    note("$x' = x + \\mathrm{Attn}(\\mathrm{RMSNorm}(x))$", 365);
    note("$\\mathrm{softmax}(QK^T / \\sqrt{d_k} + M)\\, V$", 440);
    note("$M_{ij} = -\\infty$ for $j > i$ (causal mask)", 472);
    note("$h_q$ query heads share $h_{kv}$ key/value heads", 504);
    note("$\\mathrm{RMSNorm}(x) = g \\odot x / \\sqrt{\\mathrm{mean}(x^2) + \\epsilon}$", 535);
    note("$E \\in \\mathbf{R}^{|V| \\times d_{model}}$", 650);

    diag.caption("**Figure 1:** Pre-norm decoder block; the residual stream bypasses both sub-layers", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
