/**
 * Preference tuning two ways: RLHF with a reward model, and DPO without one.
 *
 * Both start from a supervised fine-tuned model and a dataset of preference pairs
 * $(x, y_w, y_l)$. RLHF fits a reward model with the Bradley-Terry loss and then
 * optimises the policy with PPO under a KL penalty to a frozen reference. DPO
 * folds the reward into the policy's log-ratios and trains on the pairs directly.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DATA = new Style({ fontSize: 13, fill: "#EFE3CF", stroke: "#5A4520" });
const MODEL = new Style({ fontSize: 13, fill: "#DCE6F2", stroke: "#1F2F57" });
const FROZEN = new Style({ fontSize: 13, fill: "#F2F2F2", stroke: "#777777", dash: "5,4" });
const LOSS = new Style({ fontSize: 12, fill: "#FFFFFF", stroke: "#2E6B2E", strokeWidth: 1.6 });
const OUT = new Style({ fontSize: 13, fill: "#D9EAD3", stroke: "#2E6B2E", strokeWidth: 1.8 });
const LINE = { width: 1.3 };

export function diagram(): Diagram {
  return Diagram.run("RLHF and DPO preference-tuning pipelines", { theme: "paper" }, (diag) => {
    for (const [y, name] of [[135, "RLHF: reward model, then PPO"], [465, "DPO: direct preference optimisation"]] as const) {
      diag
        .shape("", { width: 780, height: 215, z: -1, obstacle: false, style: new Style({ fill: "#F8F8F8", radius: 10, dash: "6,4" }) })
        .at(880, y, "center");
      diag.text(`**${name}**`, { size: 14 }).at(510, y - 92, "left_center");
    }

    const base = diag.shape("**Base LM**\npre-trained\n$(B, n) \\to (B, n, |V|)$", { width: 140, height: 76, style: MODEL }).at(70, 300, "center");
    const sft = diag.shape("**SFT model**\n$\\pi_{SFT}$\ninstruction data", { width: 130, height: 76, style: MODEL }).at(275, 300, "center");
    const prefs = diag
      .shape("**Preference pairs**\n$(x, y_w, y_l)$\nsampled completions,\n$y_w \\succ y_l$ by human or AI label", { width: 200, height: 96, style: DATA })
      .at(500, 300, "center");
    const ref = diag.shape("**Reference** $\\pi_{ref}$\nfrozen copy of $\\pi_{SFT}$", { width: 190, height: 60, style: FROZEN }).at(880, 300, "center");
    const rm = diag
      .shape("**Reward model** $r_\\phi(x, y)$\nscalar head, $(B, n) \\to (B, 1)$", { width: 210, height: 70, style: MODEL })
      .at(660, 135, "center");
    const ppo = diag
      .shape("**PPO** on $\\pi_\\theta$\nreward $r_\\phi - \\beta\\,\\mathrm{KL}(\\pi_\\theta \\| \\pi_{ref})$", { width: 250, height: 70, style: MODEL })
      .at(1000, 135, "center");
    diag
      .shape("$L_{RM} = -\\log \\sigma(r_\\phi(x, y_w) - r_\\phi(x, y_l))$", { width: 270, height: 36, style: LOSS })
      .at(660, 195, "center");
    const dpo = diag
      .shape("**DPO step** on $\\pi_\\theta$\nno reward model, no sampling", { width: 230, height: 70, style: MODEL })
      .at(760, 440, "center");
    const dpoLoss = diag
      .shape(
        "$L_{DPO} = -\\log \\sigma\\left(\\beta \\log \\frac{\\pi_\\theta(y_w \\mid x)}{\\pi_{ref}(y_w \\mid x)}" +
          " - \\beta \\log \\frac{\\pi_\\theta(y_l \\mid x)}{\\pi_{ref}(y_l \\mid x)}\\right)$",
        { width: 470, height: 60, style: LOSS },
      )
      .at(770, 530, "center");
    const out = diag.shape("**Aligned policy**\n$\\pi_\\theta$\n$(B, n, |V|)$", { width: 140, height: 76, style: OUT }).at(1330, 300, "center");

    diag.connect(base, sft, LINE);
    diag.connect(sft, prefs, LINE);
    diag.connect(prefs.anchor("top", 0.5), rm.anchor("left", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(prefs.anchor("bottom", 0.5), dpo.anchor("left", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(rm, ppo, { label: "reward", ...LINE });
    diag.connect(ref.anchor("top", 0.8), ppo.anchor("bottom", 0.5), { style: "dashed", cornerRadius: 8, ...LINE });
    diag.connect(ref.anchor("bottom", 0.5), dpoLoss.anchor("top", 0.9), { style: "dashed", cornerRadius: 8, ...LINE });
    diag.connect(dpo, dpoLoss.anchor("top", 0.5), LINE);
    diag.connect(ppo.anchor("right", 0.5), out.anchor("top", 0.5), { cornerRadius: 8, ...LINE });
    diag.connect(dpoLoss.anchor("right", 0.5), out.anchor("bottom", 0.5), { cornerRadius: 8, ...LINE });
    diag.text("$\\pi_\\theta$ initialised from $\\pi_{SFT}$", { size: 12 }).at(1100, 300, "center");
    diag.caption("**Figure 6:** RLHF learns an explicit reward; DPO optimises the same KL-regularised objective in closed form", {
      smallCaps: true,
    });
  });
}

runIfMain(import.meta.url, diagram);
