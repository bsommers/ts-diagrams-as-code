/**
 * A variational autoencoder: encoder, sampled latent, decoder and the two loss terms.
 *
 * The encoder maps $x$ to the mean and log-variance of a Gaussian over the latent
 * $z$. Sampling is rewritten as $z = \mu + \sigma \odot \epsilon$ so gradients flow
 * through $\mu$ and $\sigma$. Training maximises the evidence lower bound: a
 * reconstruction term plus a KL term that pulls $q_\phi(z \mid x)$ towards the prior.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DATA = new Style({ fontSize: 13, fill: "#EFE3CF", stroke: "#5A4520" });
const NET = new Style({ fontSize: 13, fill: "#DCE6F2", stroke: "#1F2F57" });
const DEC = new Style({ fontSize: 13, fill: "#D9EAD3", stroke: "#2E6B2E" });
const LAT = new Style({ fontSize: 13, fill: "#F6E3E3", stroke: "#8A2F2F" });
const LOSS = new Style({ fontSize: 13, fill: "#FFFFFF", stroke: "#555555", strokeWidth: 1.4 });
const LINE = { width: 1.3 };

export function diagram(): Diagram {
  return Diagram.run("Variational autoencoder", { theme: "paper" }, (diag) => {
    const Y = 220.0;
    const x = diag.shape("**Input** $x$\n$(B, 3, 64, 64)$", { width: 130, height: 64, style: DATA }).at(80, Y, "center");
    const enc = diag
      .polygon([[0, 0], [170, 40], [170, 120], [0, 160]], "**Encoder** $q_\\phi$\nconv $\\times 4$, stride 2\n$64 \\to 4$ px", { style: NET })
      .at(250, Y, "center");
    const mu = diag.shape("$\\mu$\n$(B, d_z)$", { width: 100, height: 52, style: LAT }).at(480, Y - 60, "center");
    const logvar = diag.shape("$\\log \\sigma^2$\n$(B, d_z)$", { width: 100, height: 52, style: LAT }).at(480, Y + 60, "center");
    const z = diag.shape("**$z$**\n$(B, d_z)$", { width: 100, height: 64, style: LAT }).at(680, Y, "center");
    const eps = diag
      .shape("$\\epsilon \\sim \\mathrm{N}(0, I)$", { width: 130, height: 40, style: new Style({ fontSize: 13, dash: "5,4" }) })
      .at(680, Y + 130, "center");
    const dec = diag
      .polygon([[0, 40], [170, 0], [170, 160], [0, 120]], "**Decoder** $p_\\theta$\ntransposed conv $\\times 4$\n$4 \\to 64$ px", { style: DEC })
      .at(900, Y, "center");
    const xhat = diag.shape("**Output** $x'$\n$(B, 3, 64, 64)$", { width: 130, height: 64, style: DATA }).at(1120, Y, "center");

    diag.connect(x, enc, LINE);
    diag.connect(enc.anchor("right", 0.3), mu.anchor("left", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(enc.anchor("right", 0.7), logvar.anchor("left", 0.5), { cornerRadius: 6, ...LINE });
    diag.connect(mu.anchor("right", 0.5), z.anchor("left", 0.3), { cornerRadius: 6, ...LINE });
    diag.connect(logvar.anchor("right", 0.5), z.anchor("left", 0.7), { label: "$\\sigma = e^{\\log\\sigma^2 / 2}$", cornerRadius: 6, ...LINE });
    diag.connect(eps, z, { style: "dashed", ...LINE });
    diag.connect(z, dec, LINE);
    diag.connect(dec, xhat, LINE);
    diag.text("$z = \\mu + \\sigma \\odot \\epsilon$  (reparameterisation)", { size: 13 }).at(680, Y - 70, "bottom_center");

    // Losses.
    const rec = diag
      .shape("**Reconstruction**\n$-\\log p_\\theta(x \\mid z) \\approx \\|x - x'\\|^2$", { width: 330, height: 56, style: LOSS })
      .at(820, 460, "center");
    const kl = diag
      .shape(
        "**KL to prior**\n$D_{KL}(q_\\phi(z \\mid x) \\,\\|\\, \\mathrm{N}(0, I)) = " +
          "-\\frac{1}{2} \\sum_j (1 + \\log\\sigma_j^2 - \\mu_j^2 - \\sigma_j^2)$",
        { width: 470, height: 70, style: LOSS },
      )
      .at(330, 460, "center");
    diag.connect(xhat.anchor("bottom", 0.5), rec.anchor("right", 0.5), { style: "dashed", cornerRadius: 8, ...LINE });
    diag.connect(logvar.anchor("bottom", 0.5), kl.anchor("top", 0.8), {
      label: "$\\mu$, $\\log\\sigma^2$",
      style: "dashed",
      cornerRadius: 8,
      ...LINE,
    });
    diag
      .text(
        "$\\mathrm{ELBO} = \\mathrm{E}_{q_\\phi}[\\log p_\\theta(x \\mid z)] - D_{KL}(q_\\phi(z \\mid x) \\| p(z))$" + ",  loss $= -\\mathrm{ELBO}$",
        { size: 13 },
      )
      .at(580, 530, "top_center");
    diag.caption("**Figure 8:** VAE; the KL term keeps the latent space smooth enough to sample from", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
