/** Example architecture: Enterprise DMZ Perimeter Defense (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Enterprise DMZ Perimeter Defense", { theme: "crimson" }, (diag) => {
    let client!: Shape;
    const g_1 = diag.group("Untrusted External", () => {
      client = diag.add(new Shape("client", "Web Client", { icon: "laptop", origin: "Internet" })) as Shape;

    });
    let ext_fw!: Shape, proxy!: Shape, waf!: Shape;
    const g_2 = diag.group("DMZ Perimeter", () => {
      ext_fw = diag.add(new Shape("ext_fw", "External Firewall", { icon: "firewall", policy: "Drop Default" })) as Shape;
      proxy = diag.add(new Shape("proxy", "Reverse Proxy", { icon: "server", port: "443/TLS" })) as Shape;
      proxy.below(ext_fw, { margin: 30 });
      waf = diag.add(new Shape("waf", "WAF Inspector", { icon: "shield_check", rules: "OWASP Core" })) as Shape;
      waf.below(proxy, { margin: 30 });

    });
    let int_fw!: Shape, app!: Shape;
    const g_3 = diag.group("Trusted Corporate Core", () => {
      int_fw = diag.add(new Shape("int_fw", "Internal Firewall", { icon: "lock", policy: "Strict mTLS" })) as Shape;
      app = diag.add(new Shape("app", "Application Cluster", { icon: "server", env: "Production" })) as Shape;
      app.below(int_fw, { margin: 30 });

    });
    let db!: Shape;
    const g_4 = diag.group("Protected Datastore", () => {
      db = diag.add(new Shape("db", "Encrypted Database", { icon: "database", data: "AES-256 at Rest" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("HTTPS :443", { style: "solid" }).connect(client, ext_fw);
    diag.edge("Clean Traffic", { style: "solid" }).connect(ext_fw, proxy);
    diag.edge("Deep Inspect", { style: "solid" }).connect(proxy, waf);
    diag.edge("Sanitized Forward", { style: "solid" }).connect(waf, int_fw);
    diag.edge("mTLS :8443", { style: "solid" }).connect(int_fw, app);
    diag.edge("TCP TLS :5432", { style: "solid" }).connect(app, db);
  });
}

runIfMain(import.meta.url, diagram);
