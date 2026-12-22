/** Example architecture: Public Key Infrastructure (PKI) Certificate Hierarchy (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Public Key Infrastructure (PKI) Certificate Hierarchy", { theme: "high_contrast" }, (diag) => {
    let root_ca!: Shape;
    const g_1 = diag.group("Tier 0 Root Trust", () => {
      root_ca = diag.add(new Shape("root_ca", "Offline Root CA", { icon: "vault", key: "RSA 4096 / HSM", state: "Air-Gapped" })) as Shape;

    });
    let tls_ca!: Shape, code_ca!: Shape;
    const g_2 = diag.group("Tier 1 Issuing Sub-CAs", () => {
      tls_ca = diag.add(new Shape("tls_ca", "TLS Issuing CA", { icon: "key", validity: "3 Years" })) as Shape;
      code_ca = diag.add(new Shape("code_ca", "Code Signing CA", { icon: "key", validity: "2 Years" })) as Shape;
      code_ca.below(tls_ca, { margin: 30 });

    });
    let ocsp!: Shape;
    const g_3 = diag.group("Revocation Services", () => {
      ocsp = diag.add(new Shape("ocsp", "OCSP Responder", { icon: "server", protocol: "OCSP / RFC 6960" })) as Shape;

    });
    let web_svr!: Shape, dev_ws!: Shape;
    const g_4 = diag.group("Tier 2 End Entities", () => {
      web_svr = diag.add(new Shape("web_svr", "Production Web Host", { icon: "server", cert: "Leaf TLS" })) as Shape;
      dev_ws = diag.add(new Shape("dev_ws", "Developer Workstation", { icon: "laptop", cert: "Developer Identity" })) as Shape;
      dev_ws.below(web_svr, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Signs Sub-CA", { style: "solid" }).connect(root_ca, tls_ca);
    diag.edge("Signs Sub-CA", { style: "solid" }).connect(root_ca, code_ca);
    diag.edge("Publishes CRL", { style: "solid" }).connect(tls_ca, ocsp);
    diag.edge("Issues TLS Cert", { style: "solid" }).connect(tls_ca, web_svr);
    diag.edge("Issues Signing Cert", { style: "solid" }).connect(code_ca, dev_ws);
  });
}

runIfMain(import.meta.url, diagram);
