/**
 * Multi-head scaled dot-product attention, with tensor shapes on every arrow.
 *
 * The input is projected into queries, keys and values, split into $h$ heads of
 * width $d_k = d_{model} / h$, and each head computes
 * $\mathrm{softmax}(QK^T / \sqrt{d_k})\,V$. The heads are concatenated and mixed
 * by an output projection.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const PROJ = new Style({ fontSize: 13, fill: "#DCE6F2", stroke: "#1F2F57" });
const OP = new Style({ fontSize: 13 });
const DATA = new Style({ fontSize: 13, fill: "#EFE3CF", stroke: "#5A4520" });
const LINE = { width: 1.2 };
const SHAPE = { size: 12 };

// The attention weights of one head: a row-stochastic matrix, darker is larger.
const WEIGHTS = [
  ["#2F5799", "#C9D3E6", "#E9EDF5", "#E9EDF5"],
  ["#7F99C4", "#2F5799", "#E9EDF5", "#C9D3E6"],
  ["#C9D3E6", "#7F99C4", "#2F5799", "#E9EDF5"],
  ["#7F99C4", "#C9D3E6", "#7F99C4", "#2F5799"],
];

export function diagram(): Diagram {
  return Diagram.run("Multi-head scaled dot-product attention", { theme: "paper" }, (diag) => {
    const Y = 250.0;

    const box = (label: string, x: number, y: number, w = 130, h = 56, style: Style = OP) =>
      diag.shape(label, { width: w, height: h, style }).at(x, y, "center");

    const note = (body: string, x: number, y: number, anchor = "top_center") =>
      diag.text(body, { align: "center", ...SHAPE }).at(x, y, anchor);

    const xIn = box("**Input** $X$\n$(B, n, d_{model})$", 90, Y, 140, 60, DATA);
    const q = box("$Q = X W^Q$\n$(B, h, n, d_k)$", 290, 130, undefined, undefined, PROJ);
    const k = box("$K = X W^K$\n$(B, h, n, d_k)$", 290, Y, undefined, undefined, PROJ);
    const v = box("$V = X W^V$\n$(B, h, n, d_k)$", 290, 500, undefined, undefined, PROJ);
    diag.fanOut(xIn, [q, k, v], { trunk: 40, ...LINE });

    const score = box("**MatMul**\n$S = QK^T$", 500, Y);
    const scale = box("**Scale**\n$S / \\sqrt{d_k}$", 650, Y, 120);
    const mask = box("**Mask**\n$S + M$ (optional)", 800, Y, 130);
    const soft = box("**Softmax**\n$\\mathrm{softmax}_j$", 950, Y, 120);
    const wv = box("**MatMul**\n$A V$", 1110, Y, 110);
    const cat = box("**Concat** heads\n$(B, n, h \\cdot d_k)$", 1290, Y, 150);
    const wo = box("**Linear** $W^O$\n$(d_{model}, d_{model})$", 1290, 370, 150, undefined, PROJ);
    const out = box("**Output**\n$(B, n, d_{model})$", 1290, 490, 150, 60, DATA);

    diag.connect(q.anchor("right", 0.5), score.anchor("top", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(k, score, LINE);
    diag.connect(score, scale, LINE);
    diag.connect(scale, mask, LINE);
    diag.connect(mask, soft, LINE);
    diag.connect(soft, wv, LINE);
    diag.connect(v.anchor("right", 0.5), wv.anchor("bottom", 0.5), { cornerRadius: 8, via: [[1110, 500]], ...LINE });
    diag.connect(wv, cat, LINE);
    diag.connect(cat, wo, LINE);
    diag.connect(wo, out, LINE);

    note("$(B, h, n, n)$", 575, Y - 36, "bottom_center");
    note("one score per\nquery-key pair", 650, Y + 45);
    note("$M_{ij} = -\\infty$, $j > i$", 810, Y + 45);

    // The weights of one head, drawn as a heat map under the softmax.
    const cell = 22;
    const [gx, gy] = [950 - 2 * cell, 325];
    WEIGHTS.forEach((row, r) => {
      row.forEach((colour, c) => {
        diag
          .shape("", { width: cell, height: cell, style: new Style({ fill: colour, stroke: "#FFFFFF", strokeWidth: 1 }) })
          .at(gx + c * cell, gy + r * cell);
      });
    });
    note("$A$: $(n, n)$ per head,\nrows sum to 1", 950, gy + 4 * cell + 6);

    // Every head runs the same computation on its own slice of $d_{model}$.
    diag
      .text(
        "$\\mathrm{head}_i = \\mathrm{softmax}\\!\\left(Q_i K_i^T / \\sqrt{d_k}\\right) V_i$,  " +
          "$\\mathrm{MHA}(X) = \\mathrm{Concat}(\\mathrm{head}_1, \\ldots, \\mathrm{head}_h)\\, W^O$,  " +
          "$d_k = d_{model} / h$",
        { size: 13 },
      )
      .at(60, 40, "top_left");
    diag.caption("**Figure 2:** Multi-head attention; each head attends over all $n$ positions in a $d_k$-wide subspace", {
      smallCaps: true,
    });
  });
}

runIfMain(import.meta.url, diagram);
