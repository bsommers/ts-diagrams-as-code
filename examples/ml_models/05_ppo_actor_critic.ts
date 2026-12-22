/**
 * The reinforcement-learning loop with a PPO actor-critic agent.
 *
 * Acting: the agent encodes the state, samples an action from its policy and the
 * environment answers with the next state and a reward. Learning: transitions
 * fill a rollout buffer, generalised advantage estimation turns them into
 * advantages, and PPO maximises a clipped surrogate objective for several epochs.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const NET = new Style({ fontSize: 13, fill: "#DCE6F2", stroke: "#1F2F57" });
const ACT = new Style({ fontSize: 13, fill: "#D9EAD3", stroke: "#2E6B2E" });
const ENV = new Style({ fontSize: 13, fill: "#EFE3CF", stroke: "#5A4520" });
const STEP = new Style({ fontSize: 12, fill: "#F2F2F2" });
const LINE = { width: 1.3 };

export function diagram(): Diagram {
  return Diagram.run("PPO actor-critic agent-environment loop", { theme: "paper" }, (diag) => {
    diag
      .shape("", { width: 590, height: 270, z: -1, obstacle: false, style: new Style({ fill: "#F8F8F8", radius: 10, dash: "6,4" }) })
      .at(330, 210, "center");
    diag.text("**Agent** (acting)", { size: 14 }).at(60, 95, "left_center");
    const enc = diag
      .shape("**Shared encoder**\n$s_t \\to h_t$\n$(B, d_{obs}) \\to (B, d_h)$", { width: 170, height: 70, style: NET })
      .at(160, 210, "center");
    const actor = diag.shape("**Actor** $\\pi_\\theta(a \\mid s)$\nlogits $(B, |A|)$", { width: 170, height: 60, style: NET }).at(400, 150, "center");
    const critic = diag.shape("**Critic** $V_\\phi(s)$\nvalue $(B, 1)$", { width: 170, height: 60, style: NET }).at(400, 290, "center");
    const sample = diag.shape("**Sample**\n$a_t \\sim \\pi_\\theta$", { width: 110, height: 56, style: ACT }).at(600, 150, "center");
    const env = diag
      .shape("**Environment**\n$s_{t+1}, r_t = \\mathrm{step}(s_t, a_t)$", { width: 210, height: 90, style: ENV })
      .at(960, 210, "center");

    diag.connect(enc.anchor("right", 0.25), actor.anchor("left", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(enc.anchor("right", 0.75), critic.anchor("left", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(actor, sample, LINE);
    diag.connect(sample.anchor("right", 0.5), env.anchor("left", 0.2), { label: "action $a_t$", cornerRadius: 8, ...LINE });
    diag.connect(env.anchor("top", 0.5), enc.anchor("top", 0.5), {
      label: "state $s_{t+1}$, reward $r_t$",
      cornerRadius: 8,
      via: [[960, 45], [160, 45]],
      ...LINE,
    });

    // Learning: transitions flow right to left along the bottom row.
    const Y = 470;
    const buffer = diag
      .shape("**Rollout buffer**\n$(s_t, a_t, r_t, \\log\\pi_{old}, V_t)$\n$T$ steps $\\times$ $N$ envs", { width: 210, height: 70, style: STEP })
      .at(960, Y, "center");
    const gae = diag.shape("**GAE**\n$A_t = \\sum_l (\\gamma\\lambda)^l \\delta_{t+l}$", { width: 210, height: 70, style: STEP }).at(690, Y, "center");
    const loss = diag
      .shape("**PPO loss**\n$L = -L^{CLIP} + c_1 L^{V} - c_2 H[\\pi]$", { width: 250, height: 70, style: STEP })
      .at(410, Y, "center");
    const update = diag.shape("**Update**\nAdam, $K$ epochs\nminibatches", { width: 140, height: 70, style: ACT }).at(160, Y, "center");
    diag.connect(env.anchor("bottom", 0.5), buffer, { label: "transitions", ...LINE });
    diag.connect(buffer, gae, LINE);
    diag.connect(gae, loss, LINE);
    diag.connect(loss, update, LINE);
    diag.connect(update.anchor("top", 0.5), enc.anchor("bottom", 0.5), { label: "new $\\theta, \\phi$", ...LINE });

    diag.text("$\\delta_t = r_t + \\gamma V(s_{t+1}) - V(s_t)$", { size: 12 }).at(690, Y + 50, "top_center");
    diag
      .text("$L^{CLIP} = \\mathrm{E}_t\\,[\\min(\\rho_t A_t,\\ \\mathrm{clip}(\\rho_t, 1 - \\epsilon, 1 + \\epsilon)\\,A_t)]$", { size: 12 })
      .at(410, Y + 50, "top_center");
    diag.text("$\\rho_t = \\pi_\\theta(a_t \\mid s_t) / \\pi_{old}(a_t \\mid s_t)$", { size: 12 }).at(410, Y + 80, "top_center");
    diag.text("$L^{V} = (V_\\phi(s_t) - R_t)^2$", { size: 12 }).at(160, Y + 50, "top_center");
    diag.caption("**Figure 5:** PPO actor-critic; acting fills the buffer, learning updates the same network", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
