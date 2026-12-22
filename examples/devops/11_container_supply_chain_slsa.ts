/**
 * A container image software supply chain with SBOM, signing, provenance and admission control (DEVOPS domain).
 *
 * Source -> hermetic build -> image digest. The build also emits an SBOM and an in-toto
 * SLSA provenance statement. The signer (cosign, keyless: an OIDC identity gets a
 * short-lived Fulcio certificate and the signature is logged in the Rekor transparency
 * log) signs the image digest and attaches both attestations. Everything is pushed to
 * the registry. At deploy time an admission policy in the cluster refuses any image whose
 * signature, provenance level or SBOM does not meet policy; only a verified digest runs.
 * The strip at the bottom says what each SLSA build level adds and which stage supplies it.
 * Tool names are examples; the pattern is the same with other signers and policy engines.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const BUILD = new Style({ fill: "#DCEBFA", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const ATTEST = new Style({ fill: "#FBEFCB", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const TRUST = new Style({ fill: "#E2F0E0", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const POLICY = new Style({ fill: "#E9DDF3", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const BAD = new Style({ fill: "#F5C2C2", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const PLAIN = new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const ARROW = { routing: "orthogonal", width: 1.5 };

export function diagram(): Diagram {
  return Diagram.run("Container image supply chain: source to admission, with SLSA build levels", { theme: "paper" }, (diag) => {
    // ---- the pipeline, left to right
    const src = diag.shape("**1 Source**\ngit commit (signed)", { width: 150, height: 64, style: BUILD }).at(40, 140);
    const build = diag.shape("**2 Build**\nhermetic, ephemeral builder", { width: 150, height: 64, style: BUILD }).at(250, 140);
    const image = diag.shape("**Image**\nsha256 digest", { width: 150, height: 64, style: PLAIN }).at(460, 140);
    const sign = diag.shape("**4 Sign + attest**\ncosign keyless", { width: 150, height: 64, style: ATTEST }).at(670, 140);
    const reg = diag.shape("**5 Registry**\nimage + signature\n+ attestations", { width: 150, height: 64, style: TRUST }).at(950, 140);

    const sbom = diag.shape("**3a SBOM**\nSPDX / CycloneDX", { width: 150, height: 56, style: ATTEST }).at(460, 240);
    const prov = diag.shape("**3b Provenance**\nin-toto, SLSA predicate", { width: 150, height: 56, style: ATTEST }).at(460, 330);
    const oidc = diag.shape("Identity\nOIDC -> Fulcio cert", { width: 150, height: 50, style: PLAIN }).at(460, 30);
    const rekor = diag.shape("Transparency log\nRekor", { width: 150, height: 50, style: TRUST }).at(950, 30);

    const adm = diag
      .shape("**6 Admission policy**\nverify signature, provenance\n>= L3, SBOM present,\nno critical CVE", { width: 190, height: 96, style: POLICY })
      .at(930, 270);
    const deploy = diag.shape("**7 Deploy**\nrun by digest only", { width: 150, height: 56, style: TRUST }).at(950, 430);
    const deny = diag.shape("Rejected\nPod not created", { width: 130, height: 56, style: BAD }).at(1190, 290);

    diag.edge("commit sha", ARROW).connect(src, build);
    diag.edge("push", ARROW).connect(build, image);
    diag.edge("digest", ARROW).connect(image, sign);
    diag.edge("signature +\nattestations", ARROW).connect(sign, reg);
    diag.edge(ARROW).connect(build.anchor("bottom", 0.3), sbom.anchor("left", 0.5));
    diag.edge(ARROW).connect(build.anchor("bottom", 0.7), prov.anchor("left", 0.5));
    diag.edge(ARROW).connect(sbom.anchor("right", 0.5), sign.anchor("bottom", 0.3));
    diag.edge(ARROW).connect(prov.anchor("right", 0.5), sign.anchor("bottom", 0.7));
    diag.edge("short-lived cert", { style: "dashed", ...ARROW }).connect(oidc.anchor("right", 0.5), sign.anchor("top", 0.3));
    diag.edge("log entry", { style: "dashed", ...ARROW }).connect(sign.anchor("top", 0.8), rekor.anchor("left", 0.5));
    diag.edge("pull + verify", ARROW).connect(reg, adm.anchor("top", 0.5));
    diag.edge("pass", { color: "#2E7D4F", routing: "orthogonal", width: 2.0 }).connect(adm, deploy);
    diag.edge("fail", { style: "dashed", color: "#B03060", ...ARROW }).connect(adm.anchor("right", 0.5), deny);

    // ---- SLSA build levels
    diag.text("SLSA build levels: what each adds, and the stage that supplies it", { size: 13 }).at(40, 520, "left_center");
    const levels: [string, string, string][] = [
      ["**L1  provenance exists**", "Provenance says who built what from which\nsource (stage 3b). Unsigned, so it helps\nvisibility, not trust.", "#EAF2FB"],
      ["**L2  signed, hosted build**", "A hosted platform signs the provenance\n(stage 4) and the signature is logged. Edits\nafter the build are detectable.", "#D2E3F7"],
      ["**L3  hardened build**", "Isolated, ephemeral builder; signing keys not\nreachable by build steps (stage 2). Provenance\ncannot be forged. Admission requires L3 (6).", "#B9D3F1"],
    ];
    levels.forEach(([head, body, fill], i) => {
      diag
        .shape(`${head}\n${body}`, { width: 290, height: 100, style: new Style({ fill, stroke: INK, strokeWidth: 1.3, fontSize: 12 }) })
        .at(40 + i * 310, 550);
    });
    diag.caption(
      "**Figure 11:** A container image supply chain. Each stage adds evidence (SBOM, provenance, " +
        "signature) that the admission policy checks before the image may run. Tool names are examples.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
