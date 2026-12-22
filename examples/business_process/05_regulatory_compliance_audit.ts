/** Example architecture: Continuous SOC2 & ISO 27001 Audit Process (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Continuous SOC2 & ISO 27001 Audit Process", { theme: "pastel_light" }, (diag) => {
    let cloud_env!: Shape;
    let evidence_bot!: Shape;
    let sec_controls!: Shape;
    let auditor!: Shape;
    let remediation!: Shape;
    let attestation!: Shape;
    const g_1 = diag.group("Audit Boundary", () => {
      cloud_env = diag.add(new Shape("cloud_env", "AWS / Azure Infrastructure", { icon: "cloud", accounts: "12 Production Accounts" })) as Shape;
    });

    const g_2 = diag.group("Evidence Engine", () => {
      evidence_bot = diag.add(new Shape("evidence_bot", "Automated Evidence Collector", { icon: "agent", engine: "Vanta / Drata" })) as Shape;
    });

    const g_3 = diag.group("Compliance Matrix", () => {
      sec_controls = diag.add(new Shape("sec_controls", "Access & Encryption Controls", { icon: "shield", framework: "SOC 2 Type II" })) as Shape;
    });

    const g_4 = diag.group("Audit Team", () => {
      auditor = diag.add(new Shape("auditor", "Independent External Auditor", { icon: "user", firm: "Big 4 Accounting Firm" })) as Shape;
      remediation = diag.add(new Shape("remediation", "Engineering Remediation Task", { icon: "workflow", ticket: "Jira Security Task" })) as Shape;
      remediation.below(auditor, { margin: 30 });
    });

    const g_5 = diag.group("Final Deliverable", () => {
      attestation = diag.add(new Shape("attestation", "Formal Attestation Report", { icon: "document", validity: "12 Months" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Read API Configs", { style: "solid" }).connect(cloud_env, evidence_bot);
    diag.edge("Evaluate Pass/Fail", { style: "solid" }).connect(evidence_bot, sec_controls);
    diag.edge("Present Evidence Log", { style: "solid" }).connect(sec_controls, auditor);
    diag.edge("Flag Deviation", { style: "dashed" }).connect(sec_controls, remediation);
    diag.edge("Issue Clean Opinion", { style: "solid" }).connect(auditor, attestation);
  });
}

runIfMain(import.meta.url, diagram);
