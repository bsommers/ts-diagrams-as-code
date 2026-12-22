/** Example architecture: Zero-Trust Perimeter & DMZ Security Ingress (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Zero-Trust Perimeter & DMZ Security Ingress", { theme: "cyber_slate" }, (diag) => {
    let internet!: Shape;
    const g_1 = diag.group("Untrusted Zone", () => {
      internet = diag.add(new Shape("internet", "External Traffic", { icon: "user", origin: "Public Internet" })) as Shape;

    });
    let waf!: Shape;
    const g_2 = diag.group("Perimeter Zone", () => {
      waf = diag.add(new Shape("waf", "Edge Cloud WAF", { icon: "firewall", ddos: "L3-L7 Defense" })) as Shape;

    });
    let fw_app!: Shape;
    const g_3 = diag.group("DMZ Boundary", () => {
      fw_app = diag.add(new Shape("fw_app", "Stateful NGFW Appliance", { icon: "firewall", ips: "Snort Engine" })) as Shape;

    });
    let dmz_proxy!: Shape;
    const g_4 = diag.group("DMZ Zone", () => {
      dmz_proxy = diag.add(new Shape("dmz_proxy", "DMZ Reverse Proxy", { icon: "api_gateway", tls: "Terminate mTLS" })) as Shape;

    });
    let auth_idp!: Shape;
    const g_5 = diag.group("Identity Provider", () => {
      auth_idp = diag.add(new Shape("auth_idp", "Enterprise IdP Okta", { icon: "shield", mfa: "FIDO2" })) as Shape;

    });
    let backend!: Shape, vault!: Shape;
    const g_6 = diag.group("Internal Trust Zone", () => {
      backend = diag.add(new Shape("backend", "Private App Cluster", { icon: "server", subnet: "10.0.10.0/24" })) as Shape;
      vault = diag.add(new Shape("vault", "HashiCorp Vault", { icon: "storage", keys: "Hardware HSM" })) as Shape;
      vault.below(backend, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });
    g_6.rightOf(g_5, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("HTTPS Ingress", { style: "solid" }).connect(internet, waf);
    diag.edge("Sanitized Packets", { style: "solid" }).connect(waf, fw_app);
    diag.edge("Forward to DMZ", { style: "solid" }).connect(fw_app, dmz_proxy);
    diag.edge("Verify JWT", { style: "dashed" }).connect(dmz_proxy, auth_idp);
    diag.edge("Internal mTLS", { style: "solid" }).connect(dmz_proxy, backend);
    diag.edge("Fetch Secret", { style: "dashed" }).connect(backend, vault);
  });
}

runIfMain(import.meta.url, diagram);
