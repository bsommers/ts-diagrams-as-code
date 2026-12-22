/** Example architecture: Automated Secrets Vault & Credential Rotation (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Automated Secrets Vault & Credential Rotation", { theme: "dracula" }, (diag) => {
    let k8s_app!: Shape;
    const g_1 = diag.group("Workload Layer", () => {
      k8s_app = diag.add(new Shape("k8s_app", "Kubernetes Workload", { icon: "container", identity: "SPIFFE / JWT" })) as Shape;

    });
    let vault_srv!: Shape, hsm!: Shape;
    const g_2 = diag.group("Secrets Management Enclave", () => {
      vault_srv = diag.add(new Shape("vault_srv", "HashiCorp Vault", { icon: "vault", storage: "Integrated Raft" })) as Shape;
      hsm = diag.add(new Shape("hsm", "FIPS 140-2 Level 3 HSM", { icon: "chip", function: "Root Key Auto-Unwrap" })) as Shape;
      hsm.below(vault_srv, { margin: 30 });

    });
    let rotator!: Shape;
    const g_3 = diag.group("Credential Lifecycle", () => {
      rotator = diag.add(new Shape("rotator", "Rotation Controller", { icon: "key", cron: "Every 24 Hours" })) as Shape;

    });
    let prod_db!: Shape;
    const g_4 = diag.group("Protected Datastores", () => {
      prod_db = diag.add(new Shape("prod_db", "Production Postgres", { icon: "database", ssl: "Enforced TLS 1.3" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Authenticate Pod", { style: "solid" }).connect(k8s_app, vault_srv);
    diag.edge("Master Key Unwrap", { style: "solid" }).connect(vault_srv, hsm);
    diag.edge("Dynamic Lease Token", { style: "solid" }).connect(vault_srv, k8s_app);
    diag.edge("Rotate Password", { style: "solid" }).connect(rotator, prod_db);
    diag.edge("Commit New Secret", { style: "solid" }).connect(rotator, vault_srv);
  });
}

runIfMain(import.meta.url, diagram);
