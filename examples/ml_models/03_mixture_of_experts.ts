/**
 * A sparse mixture-of-experts layer with a top-$k$ router.
 *
 * A linear router scores every token against $N$ experts, keeps the $k$ largest
 * scores and renormalises them with a softmax. Only those $k$ expert networks run
 * for the token; their outputs are combined with the gate weights. Parameters grow
 * with $N$ while the compute per token grows only with $k$.
 */
import type { Shape } from "../../src/elements.js";
import { Diagram } from "../../src/diagram.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DATA = new Style({ fontSize: 13, fill: "#EFE3CF", stroke: "#5A4520" });
const ROUTER = new Style({ fontSize: 13, fill: "#DCE6F2", stroke: "#1F2F57" });
const ACTIVE = new Style({ fontSize: 13, fill: "#D9EAD3", stroke: "#2E6B2E", strokeWidth: 1.8 });
const IDLE = new Style({ fontSize: 13, fill: "#F2F2F2", stroke: "#999999", dash: "5,4", textColor: "#777777" });
const SUM = new Style({ radius: 18, fontSize: 18 });
const LINE = { width: 1.3 };

// (expert index, gate weight or None when the router did not pick it)
const EXPERTS: [number, number | null][] = [[1, null], [2, 0.62], [3, null], [4, 0.38]];

export function diagram(): Diagram {
  return Diagram.run("Mixture-of-experts layer", { theme: "paper" }, (diag) => {
    const Y = 280.0;
    const xIn = diag.shape("**Tokens** $x$\n$(T, d_{model})$", { width: 140, height: 60, style: DATA }).at(90, Y, "center");
    const router = diag.shape("**Router**\n$z = x W_r$\n$(T, N)$", { width: 130, height: 80, style: ROUTER }).at(310, Y, "center");
    const topk = diag
      .shape("**Top-$k$ + softmax**\n$g = \\mathrm{softmax}(\\mathrm{top}_k(z))$", { width: 190, height: 70, style: ROUTER })
      .at(540, Y, "center");

    const experts: Shape[] = [];
    EXPERTS.forEach(([idx, gate], i) => {
      const y = 90 + i * 130;
      const style = gate ? ACTIVE : IDLE;
      const tag = `$E_{${idx}}$`;
      const body = gate ? "FFN" : "FFN, idle";
      experts.push(
        diag
          .shape(`**Expert** ${tag}\n${body}\n$d_{model} \\to d_{ff} \\to d_{model}$`, { width: 170, height: 66, style })
          .at(800, y, "center"),
      );
    });
    diag.text("$\\vdots$", { size: 20 }).at(800, 90 + 4 * 130 - 60, "center");
    diag.text("$N = 8$ experts, $k = 2$ active", { size: 12 }).at(800, 20, "center");

    const total = diag.shape("$\\Sigma$", { width: 38, height: 38, style: SUM }).at(1040, Y, "center");
    const out = diag.shape("**Output** $y$\n$(T, d_{model})$", { width: 140, height: 60, style: DATA }).at(1210, Y, "center");

    diag.connect(xIn, router, LINE);
    diag.connect(router, topk, LINE);
    EXPERTS.forEach(([idx, gate], i) => {
      const e = experts[i]!;
      if (gate) {
        diag.connect(topk, e, { label: `$g_${idx} = ${pyRepr(gate)}$`, cornerRadius: 8, ...LINE });
        diag.connect(e, total, { cornerRadius: 8, ...LINE });
      } else {
        diag.connect(topk, e, { style: "dashed", color: "#999999", width: 0.9, cornerRadius: 8 });
      }
    });
    diag.connect(total, out, LINE);

    // The token also bypasses the router, as the layer sits inside a residual block.
    diag.text("$y = \\sum_{i \\in \\mathrm{TopK}} g_i\\, E_i(x)$", { size: 14 }).at(1040, Y - 70, "bottom_center");
    diag.text("$(T, N)$ scores,\n$k$ non-zero per row", { size: 12, align: "center" }).at(540, Y + 50, "top_center");
    diag
      .text(
        "Load balance: $L_{aux} = \\alpha N \\sum_{i=1}^{N} f_i P_i$, " +
          "$f_i$ = share of tokens sent to $E_i$, $P_i$ = mean router probability",
        { size: 12 },
      )
      .at(60, 575, "left_center");
    diag
      .text("Per-expert tokens $T_i \\approx k T / N$, capped at a capacity factor; overflow tokens skip the layer", { size: 12 })
      .at(60, 600, "left_center");
    diag.caption("**Figure 3:** A top-$k$ routed mixture-of-experts layer; unselected experts do no work for the token", {
      smallCaps: true,
    });
  });
}

runIfMain(import.meta.url, diagram);
