/** Example architecture: Zero Trust Network Access (ZTNA) Architecture (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Zero Trust Network Access (ZTNA) Architecture", { theme: "high_contrast" }, (diag) => {
    let employee!: Shape, device!: Shape;
    const g_1 = diag.group("Endpoint Tier", () => {
      employee = diag.add(new Shape("employee", "Remote Employee", { icon: "user", auth: "MFA Challenge" })) as Shape;
      device = diag.add(new Shape("device", "Managed Laptop", { icon: "laptop", posture: "EDR Healthy" })) as Shape;
      device.below(employee, { margin: 30 });

    });
    let idp!: Shape, ztna_broker!: Shape;
    const g_2 = diag.group("Control Plane", () => {
      idp = diag.add(new Shape("idp", "Enterprise IdP", { icon: "key", protocol: "OIDC / FIDO2" })) as Shape;
      ztna_broker = diag.add(new Shape("ztna_broker", "ZTNA Policy Broker", { icon: "shield_check", eval: "Continuous Trust" })) as Shape;
      ztna_broker.below(idp, { margin: 30 });

    });
    let app_gw!: Shape, corp_crm!: Shape;
    const g_3 = diag.group("Application Enclave", () => {
      app_gw = diag.add(new Shape("app_gw", "Private App Gateway", { icon: "gateway", tunnel: "WireGuard" })) as Shape;
      corp_crm = diag.add(new Shape("corp_crm", "Corporate CRM", { icon: "server", access: "Microsegmented" })) as Shape;
      corp_crm.below(app_gw, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Sign-In Request", { style: "solid" }).connect(employee, idp);
    diag.edge("Posture State", { style: "solid" }).connect(device, ztna_broker);
    diag.edge("Identity Assertion", { style: "solid" }).connect(idp, ztna_broker);
    diag.edge("Session Grant", { style: "solid" }).connect(ztna_broker, app_gw);
    diag.edge("Local Proxy", { style: "solid" }).connect(app_gw, corp_crm);
  });
}

runIfMain(import.meta.url, diagram);
